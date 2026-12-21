/* BTB-Empfang – läuft auf dem Claude-PC.
   Nimmt Bau-Tagesberichte der BTB-App an und legt sie im (per OneDrive synchronisierten) Ordner „BTB-Eingang“ ab.
   Nur Node.js-Bordmittel, keine weiteren Pakete. Start: node server.js  (dauerhaft: pm2 start server.js --name btb-empfang)
   Einstellungen in config.json (Vorlage: config.beispiel.json).
   Außerdem: Plantafel fürs Büro unter /buero/ (Passwort = bueroPasswort) und Tagesplan je Monteur für die App. */
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'config.json'),'utf8'));
const PORT=cfg.port||8787, MAX=(cfg.maxMB||40)*1024*1024, ORIGINS=cfg.origins||['https://lauterbach-gmbh.github.io'];
const LOG=path.join(__dirname,'empfang.log');
fs.mkdirSync(cfg.eingang,{recursive:true});
const PLAN=cfg.plan||path.join(__dirname,'plan.json');
const SICHERUNG=cfg.sicherung||path.join(path.dirname(PLAN),'Sicherung');
const BUERO=path.join(__dirname,'..','buero'), WURZEL=path.join(__dirname,'..');
const {monteureDaten}=require('../buero/monteure.js');
const LEER={rev:0,ressourcen:[],projekte:[],einsaetze:[],wartungen:[],service:[],buero:[]};

const log=(...a)=>{const l=`${new Date().toISOString()} ${a.join(' ')}\n`;fs.appendFile(LOG,l,()=>{});process.stdout.write(l);};
const keyOk=k=>{const a=Buffer.from(String(k||'')),b=Buffer.from(cfg.key);return a.length===b.length&&crypto.timingSafeEqual(a,b);};
const safe=s=>String(s||'').replace(/[\\/:*?"<>|\x00-\x1f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,180);

// einfache Bremse: höchstens 30 Anfragen pro Minute und Adresse
const hits=new Map();
setInterval(()=>hits.clear(),60000);
const tooMany=ip=>{const n=(hits.get(ip)||0)+1;hits.set(ip,n);return n>30;};
const fails=new Map();setInterval(()=>fails.clear(),10*60000);   // falsche Büro-Passwörter: max. 10 je 10 Min.

/* ---------- Plan-Daten ---------- */
const lesePlan=()=>{try{return Object.assign({},LEER,JSON.parse(fs.readFileSync(PLAN,'utf8')));}catch(e){return {...LEER};}};
function schreibePlan(d){
  const tmp=PLAN+'.tmp';fs.writeFileSync(tmp,JSON.stringify(d,null,1));fs.renameSync(tmp,PLAN);
  try{fs.mkdirSync(SICHERUNG,{recursive:true});const f=path.join(SICHERUNG,`plan_${new Date().toISOString().slice(0,10)}.json`);if(!fs.existsSync(f))fs.copyFileSync(PLAN,f);}catch(e){log('FEHLER Sicherung',e.message);}
}
const isoTag=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const plusTage=n=>{const d=new Date();d.setDate(d.getDate()+n);return isoTag(d);};
function planFuer(wer){   // was der Monteur in der App sieht: gestern bis +13 Tage
  const d=lesePlan(),von=plusTage(-1),bis=plusTage(13);
  const titel=e=>{
    if(e.art==='bau'){const p=d.projekte.find(x=>x.nr===e.ref);return{titel:p?`${p.nr} ${p.name}`:e.ref,nr:p?p.nr:'',name:p?p.name:'',adresse:p?p.ort:''};}
    if(e.art==='wartung'){const w=d.wartungen.find(x=>x.id===e.ref);return{titel:w?`Wartung ${w.kunde} – ${w.objekt}`:'Wartung',adresse:w?w.ort:''};}
    if(e.art==='service'){const s=d.service.find(x=>x.id===e.ref);return{titel:s?`Service ${s.kunde}`:'Service',adresse:s?s.ort:'',problem:s?s.problem:'',kontakt:s?[s.kontakt,s.tel].filter(Boolean).join(' '):''};}
    return{titel:e.ref};
  };
  return d.einsaetze.filter(e=>e.res===wer&&e.datum>=von&&e.datum<=bis).sort((a,b)=>a.datum.localeCompare(b.datum))
    .map(e=>({datum:e.datum,art:e.art,mann:e.mann,notiz:e.notiz||'',...titel(e)}));
}
const TYPEN={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'};
function bueroOk(req,ip){
  const m=String(req.headers.authorization||'').match(/^Basic (.+)$/);
  if(m&&cfg.bueroPasswort){const pw=Buffer.from(m[1],'base64').toString().split(':').slice(1).join(':');
    const a=Buffer.from(pw),b=Buffer.from(cfg.bueroPasswort);if(a.length===b.length&&crypto.timingSafeEqual(a,b))return true;}
  if(m){fails.set(ip,(fails.get(ip)||0)+1);log('ABGELEHNT Büro-Passwort',ip);}
  return false;
}
function buero(req,res,url,ip){
  if((fails.get(ip)||0)>=10)return send(res,429,{fehler:'zu viele Versuche, bitte 10 Minuten warten'});
  if(!bueroOk(req,ip)){res.writeHead(401,{'WWW-Authenticate':'Basic realm="Baustellenplanung Lauterbach", charset="UTF-8"','Content-Type':'text/plain; charset=utf-8'});return res.end('Passwort nötig');}
  if(url.pathname==='/buero'){res.writeHead(302,{Location:'/buero/'});return res.end();}
  if(url.pathname==='/buero/daten'){
    if(req.method==='GET')return send(res,200,lesePlan());
    if(req.method!=='PUT')return send(res,405,{fehler:'nur GET/PUT'});
    let size=0;const parts=[];
    req.on('data',c=>{size+=c.length;if(size>20*1024*1024){send(res,413,{fehler:'zu groß'});req.destroy();}else parts.push(c);});
    return req.on('end',()=>{
      if(res.writableEnded)return;
      let d;try{d=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch(e){return send(res,400,{fehler:'kein JSON'});}
      if(!Array.isArray(d.einsaetze)||!Array.isArray(d.ressourcen))return send(res,400,{fehler:'unvollständig'});
      const alt=lesePlan();
      if((d.rev||0)!==(alt.rev||0))return send(res,409,{fehler:'inzwischen geändert',rev:alt.rev});
      d.rev=(alt.rev||0)+1;d.geaendert=new Date().toISOString();
      try{schreibePlan(d);}catch(e){log('FEHLER Plan speichern',e.message);return send(res,500,{fehler:'speichern fehlgeschlagen'});}
      send(res,200,{ok:true,rev:d.rev});
    });
  }
  // Dateien der Plantafel (buero/…)
  let rel;try{rel=decodeURIComponent(url.pathname.slice('/buero/'.length));}catch(e){return send(res,400,{fehler:'Adresse'});}
  datei(res,BUERO,rel||'index.html');
}
function datei(res,base,rel){
  const f=path.join(base,rel);
  if(!f.startsWith(base+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return send(res,404,{fehler:'unbekannt'});
  res.writeHead(200,{'Content-Type':TYPEN[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache'});
  fs.createReadStream(f).pipe(res);
}

function cors(req,res){
  const o=req.headers.origin;
  if(o&&ORIGINS.includes(o)){res.setHeader('Access-Control-Allow-Origin',o);res.setHeader('Vary','Origin');}
  res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  res.setHeader('Access-Control-Max-Age','86400');
}
const send=(res,code,obj)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj));};

http.createServer((req,res)=>{
  cors(req,res);
  const url=new URL(req.url,'http://x'), ip=req.headers['x-forwarded-for']||req.socket.remoteAddress;
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
  if(url.pathname==='/gesund')return send(res,200,{ok:true});
  if(url.pathname==='/logo.png'||url.pathname==='/icon-192.png')return datei(res,WURZEL,url.pathname.slice(1));
  if(url.pathname==='/buero'||url.pathname.startsWith('/buero/'))return buero(req,res,url,ip);
  if(url.pathname!=='/btb')return send(res,404,{fehler:'unbekannt'});
  if(tooMany(ip))return send(res,429,{fehler:'zu viele Anfragen'});
  if(!keyOk(url.searchParams.get('key'))){log('ABGELEHNT falscher Schlüssel',ip);return send(res,403,{fehler:'kein Zugriff'});}

  if(req.method==='GET'&&url.searchParams.get('aktion')==='projekte'){
    try{return send(res,200,JSON.parse(fs.readFileSync(path.join(__dirname,cfg.projekte||'projekte.json'),'utf8')));}
    catch(e){return send(res,200,[]);}
  }
  if(req.method==='GET'&&url.searchParams.get('aktion')==='monteure')   // Trupps + Plan je Trupp (gleiches Format wie monteure.json in SharePoint)
    return send(res,200,monteureDaten(lesePlan()));
  if(req.method==='GET'&&url.searchParams.get('aktion')==='ressourcen')
    return send(res,200,lesePlan().ressourcen.map(r=>({id:r.id,name:r.name,typ:r.typ})));
  if(req.method==='GET'&&url.searchParams.get('aktion')==='plan')
    return send(res,200,planFuer(String(url.searchParams.get('wer')||'')));
  if(req.method!=='POST')return send(res,405,{fehler:'nur POST'});

  let size=0;const parts=[];
  req.on('data',c=>{size+=c.length;if(size>MAX){send(res,413,{fehler:'zu groß'});req.destroy();}else parts.push(c);});
  req.on('end',()=>{
    if(res.writableEnded)return;
    let d;try{d=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch(e){return send(res,400,{fehler:'kein JSON'});}
    const pdf=Buffer.from(String(d.pdf||''),'base64');
    if(pdf.subarray(0,5).toString()!=='%PDF-')return send(res,400,{fehler:'kein PDF'});
    const id=safe(d.id).replace(/[^a-z0-9]/gi,'').slice(0,40)||crypto.randomBytes(6).toString('hex');
    let name=safe(d.dateiname).replace(/\.pdf$/i,'')||'BTB';
    // gleicher Bericht nochmal (z. B. Wiederholung nach Funkloch) → nicht doppelt ablegen
    const done=fs.readdirSync(cfg.eingang).find(f=>f.endsWith(`__${id}.json`));
    if(done){log('DOPPELT',id);return send(res,200,{ok:true,doppelt:true});}
    let file=`${name}.pdf`,i=2;while(fs.existsSync(path.join(cfg.eingang,file)))file=`${name} (${i++}).pdf`;
    const meta={...d};delete meta.pdf;delete meta.rep;meta.datei=file;meta.empfangen=new Date().toISOString();
    try{
      fs.writeFileSync(path.join(cfg.eingang,file),pdf);
      fs.writeFileSync(path.join(cfg.eingang,`${file.replace(/\.pdf$/,'')}__${id}.json`),JSON.stringify(meta,null,1));
    }catch(e){log('FEHLER Speichern',e.message);return send(res,500,{fehler:'speichern fehlgeschlagen'});}
    log('OK',file,d.sonderarbeiten?'SONDERARBEITEN':'',`${(pdf.length/1024).toFixed(0)} KB`);
    send(res,200,{ok:true});
  });
}).listen(PORT,'127.0.0.1',()=>log(`BTB-Empfang läuft auf http://127.0.0.1:${PORT} → ${cfg.eingang}`));
