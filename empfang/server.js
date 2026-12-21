/* BTB-Empfang – läuft auf dem Claude-PC.
   Nimmt Bau-Tagesberichte der BTB-App an und legt sie im (per OneDrive synchronisierten) Ordner „BTB-Eingang“ ab.
   Nur Node.js-Bordmittel, keine weiteren Pakete. Start: node server.js  (dauerhaft: pm2 start server.js --name btb-empfang)
   Einstellungen in config.json (Vorlage: config.beispiel.json). */
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'config.json'),'utf8'));
const PORT=cfg.port||8787, MAX=(cfg.maxMB||40)*1024*1024, ORIGINS=cfg.origins||['https://lauterbach-gmbh.github.io'];
const LOG=path.join(__dirname,'empfang.log');
fs.mkdirSync(cfg.eingang,{recursive:true});

const log=(...a)=>{const l=`${new Date().toISOString()} ${a.join(' ')}\n`;fs.appendFile(LOG,l,()=>{});process.stdout.write(l);};
const keyOk=k=>{const a=Buffer.from(String(k||'')),b=Buffer.from(cfg.key);return a.length===b.length&&crypto.timingSafeEqual(a,b);};
const safe=s=>String(s||'').replace(/[\\/:*?"<>|\x00-\x1f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,180);

// einfache Bremse: höchstens 30 Anfragen pro Minute und Adresse
const hits=new Map();
setInterval(()=>hits.clear(),60000);
const tooMany=ip=>{const n=(hits.get(ip)||0)+1;hits.set(ip,n);return n>30;};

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
  if(url.pathname!=='/btb')return send(res,404,{fehler:'unbekannt'});
  if(tooMany(ip))return send(res,429,{fehler:'zu viele Anfragen'});
  if(!keyOk(url.searchParams.get('key'))){log('ABGELEHNT falscher Schlüssel',ip);return send(res,403,{fehler:'kein Zugriff'});}

  if(req.method==='GET'&&url.searchParams.get('aktion')==='projekte'){
    try{return send(res,200,JSON.parse(fs.readFileSync(path.join(__dirname,cfg.projekte||'projekte.json'),'utf8')));}
    catch(e){return send(res,200,[]);}
  }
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
