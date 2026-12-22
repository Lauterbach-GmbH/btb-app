/* Baustellenplanung Lauterbach – Plantafel fürs Büro.
   Drei Ebenen: Bauablaufplan je Projekt → Wochenplan (Vorschlag + Handarbeit) ← Wartung + Service.
   Daten: in SharePoint über Microsoft 365 (Anmeldung mit dem Firmenkonto), vom Claude-PC (GET/PUT ./daten)
   oder – ohne beides – Musterdaten im Browser. */
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12);};
const add=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return iso(d);};
const diff=(a,b)=>Math.round((parse(b)-parse(a))/864e5);
const monday=s=>add(s,-((parse(s).getDay()+6)%7));
const kw=s=>{const d=parse(s);d.setDate(d.getDate()+3-(d.getDay()+6)%7);const j=new Date(d.getFullYear(),0,4,12);return 1+Math.round((diff(iso(j),iso(d))-3+(j.getDay()+6)%7)/7);};
const TAGE=['So','Mo','Di','Mi','Do','Fr','Sa'];
const de=s=>s?`${s.slice(8,10)}.${s.slice(5,7)}.`:'';
const deY=s=>s?`${s.slice(8,10)}.${s.slice(5,7)}.${s.slice(0,4)}`:'';
const tag=s=>`${TAGE[parse(s).getDay()]} ${de(s)}`;
const monat=s=>s?`${s.slice(5,7)}/${s.slice(0,4)}`:'–';
const HEUTE=iso(new Date());
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);

/* Feiertage Rheinland-Pfalz */
const ftC={};
function ostern(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  return iso(new Date(y,Math.floor((h+l-7*m+114)/31)-1,((h+l-7*m+114)%31)+1,12));}
function feiertage(y){if(ftC[y])return ftC[y];const o=ostern(y);
  return ftC[y]={[`${y}-01-01`]:'Neujahr',[add(o,-2)]:'Karfreitag',[add(o,1)]:'Ostermontag',[`${y}-05-01`]:'1. Mai',[add(o,39)]:'Christi Himmelfahrt',
    [add(o,50)]:'Pfingstmontag',[add(o,60)]:'Fronleichnam',[`${y}-10-03`]:'Tag der Deutschen Einheit',[`${y}-11-01`]:'Allerheiligen',[`${y}-12-25`]:'1. Weihnachtstag',[`${y}-12-26`]:'2. Weihnachtstag'};}
const feiertag=s=>feiertage(+s.slice(0,4))[s];
const arbeitstag=s=>{const w=parse(s).getDay();return w>0&&w<6&&!feiertag(s);};

/* ---------- Daten ---------- */
let D,state={view:'woche',wk:monday(HEUTE),sa:false,proj:null,wtFilter:'offen',wtSuche:'',svAlle:false};
const LEER={rev:0,ressourcen:[],projekte:[],einsaetze:[],wartungen:[],service:[],buero:[]};
/* Microsoft 365: plan.json + monteure.json in einem SharePoint-Ordner, Zugriff über Microsoft Graph.
   Einrichtung einmal je Browser über den Link …/buero/#m365=<Base64-JSON> mit {tenant, client, site, bibliothek, ordner}.
   Im Code stehen keine Firmendaten – die Werte kommen nur über diesen Link in den Browser. */
const SCOPES=['Files.ReadWrite.All'];
const M365={cfg:null,app:null,konto:null,drive:null,etag:null,
  bereit(){
    const m=location.hash.match(/m365=([^&]+)/);
    if(m){try{const c=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));if(c.client&&c.site)localStorage.setItem('plan-m365',JSON.stringify(c));}catch(e){}
      history.replaceState(null,'',location.pathname+location.search);}
    try{this.cfg=JSON.parse(localStorage.getItem('plan-m365')||'null');}catch(e){this.cfg=null;}
    return !!(this.cfg&&this.cfg.client&&this.cfg.site&&window.msal);
  },
  async anmelden(){
    if(this.konto)return;
    this.app=new msal.PublicClientApplication({auth:{clientId:this.cfg.client,authority:'https://login.microsoftonline.com/'+(this.cfg.tenant||'organizations'),redirectUri:location.origin+location.pathname},
      cache:{cacheLocation:'localStorage'}});
    await this.app.initialize();
    const r=await this.app.handleRedirectPromise();
    this.konto=(r&&r.account)||this.app.getAllAccounts()[0]||null;
    if(!this.konto){await this.app.loginRedirect({scopes:SCOPES});await new Promise(()=>{});}   // Seite wechselt zur Anmeldung
  },
  async token(){
    try{return (await this.app.acquireTokenSilent({scopes:SCOPES,account:this.konto})).accessToken;}
    catch(e){await this.app.acquireTokenRedirect({scopes:SCOPES,account:this.konto});await new Promise(()=>{});}
  },
  async g(pfad,opt={}){return fetch('https://graph.microsoft.com/v1.0'+pfad,{...opt,cache:'no-store',headers:{Authorization:'Bearer '+await this.token(),...(opt.headers||{})}});},
  pfad(datei){return [...String(this.cfg.ordner||'Planung').split('/'),datei].filter(Boolean).map(encodeURIComponent).join('/');},
  async laufwerk(){
    if(this.drive)return this.drive;
    const site=encodeURI(this.cfg.site);   // z. B. firma.sharepoint.com:/sites/Buero
    if(this.cfg.bibliothek){const r=await this.g(`/sites/${site}:/drives?$select=id,name`);if(!r.ok)throw new Error('SharePoint-Seite nicht gefunden ('+r.status+')');
      const d=(await r.json()).value.find(x=>x.name===this.cfg.bibliothek);if(!d)throw new Error('Bibliothek „'+this.cfg.bibliothek+'“ nicht gefunden');return this.drive=d.id;}
    const r=await this.g(`/sites/${site}:/drive?$select=id`);if(!r.ok)throw new Error('SharePoint-Seite nicht gefunden ('+r.status+')');
    return this.drive=(await r.json()).id;
  },
  async meta(datei){const r=await this.g(`/drives/${await this.laufwerk()}/root:/${this.pfad(datei)}?$select=eTag,lastModifiedBy`);
    if(r.status===404)return null;if(!r.ok)throw new Error('Lesen fehlgeschlagen ('+r.status+')');return r.json();},
  async lesen(){
    const r=await this.g(`/drives/${await this.laufwerk()}/root:/${this.pfad('plan.json')}`);
    if(r.status===404){this.etag=null;return {...LEER};}
    if(!r.ok)throw new Error('Lesen fehlgeschlagen ('+r.status+')');
    const it=await r.json();this.etag=it.eTag;
    const c=await fetch(it['@microsoft.graph.downloadUrl'],{cache:'no-store'});return Object.assign({},LEER,await c.json());
  },
  async schreiben(daten){   // true = ok, 'konflikt' = jemand anderes war schneller
    const drv=await this.laufwerk(),h={'Content-Type':'application/json'};if(this.etag)h['If-Match']=this.etag;
    const r=await this.g(`/drives/${drv}/root:/${this.pfad('plan.json')}:/content`+(this.etag?'':'?@microsoft.graph.conflictBehavior=fail'),{method:'PUT',headers:h,body:JSON.stringify(daten)});
    if(r.status===412||r.status===409)return 'konflikt';
    if(!r.ok)throw new Error('Speichern fehlgeschlagen ('+r.status+')');
    this.etag=(await r.json()).eTag;
    await this.monteure(daten);
    return true;
  },
  async monteure(daten){   // Datei, die der Flow an die Monteur-App ausliefert (6 Wochen im Voraus)
    try{await this.g(`/drives/${await this.laufwerk()}/root:/${this.pfad('monteure.json')}:/content`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(monteureDaten(daten,{tage:41,liste:LISTE}))});}
    catch(e){console.warn('monteure.json',e);}
  },
  async liste(){   // projekte.json im selben Ordner: Baustellen für die Auswahl
    try{const r=await this.g(`/drives/${await this.laufwerk()}/root:/${this.pfad('projekte.json')}`);if(!r.ok)return [];
      const it=await r.json(),c=await fetch(it['@microsoft.graph.downloadUrl'],{cache:'no-store'});
      const t=(await c.text()).replace(/^\uFEFF/,''),j=JSON.parse(t);
      return (Array.isArray(j)?j:j.projekte||[]).filter(p=>p&&p.nr).map(p=>({nr:String(p.nr),name:p.name||'',ort:p.ort||''}));}
    catch(e){console.warn('projekte.json',e);return [];}
  },
  async pds(){   // wartungen-pds.json: Wartungen aus PDS, legt der Claude-PC ab
    try{const r=await this.g(`/drives/${await this.laufwerk()}/root:/${this.pfad('wartungen-pds.json')}`);if(!r.ok)return null;
      const it=await r.json(),t=(await (await fetch(it['@microsoft.graph.downloadUrl'],{cache:'no-store'})).text()).replace(/^\uFEFF/,'');
      const j=JSON.parse(t);return j&&Array.isArray(j.wartungen)?j:null;}catch(e){console.warn('wartungen-pds.json',e);return null;}
  },
  async appAdresse(){   // app-adresse.txt im selben Ordner: nur die Flow-Adresse, sonst nichts
    try{const r=await this.g(`/drives/${await this.laufwerk()}/root:/${this.pfad('app-adresse.txt')}`);if(!r.ok)return '';
      const it=await r.json(),t=(await (await fetch(it['@microsoft.graph.downloadUrl'],{cache:'no-store'})).text()).replace(/^\uFEFF/,'').trim();
      return /^https:\/\/\S+$/.test(t)?t:'';}catch(e){return '';}
  },
  async appAdresseSpeichern(v){
    const r=await this.g(`/drives/${await this.laufwerk()}/root:/${this.pfad('app-adresse.txt')}:/content`,{method:'PUT',headers:{'Content-Type':'text/plain'},body:v});
    if(!r.ok)throw new Error(String(r.status));
  },
  abmelden(){localStorage.removeItem('plan-m365');if(this.app&&this.konto)this.app.logoutRedirect({account:this.konto});else location.reload();}
};

const Store={mode:'muster',fehler:'',
  async load(){
    if(this.mode==='m365'||M365.bereit()){
      this.mode='m365';
      try{await M365.anmelden();const d=await M365.lesen();this.fehler='';return d;}
      catch(e){this.fehler=e.message;console.error(e);await meldung('Die Planung in SharePoint ist gerade nicht erreichbar: '+e.message+'. Ich zeige die Musterdaten – Änderungen werden nicht gespeichert.');
        this.mode='aus';return demoDaten();}
    }
    try{const r=await fetch('daten',{cache:'no-store'});
      if(r.ok&&(r.headers.get('content-type')||'').includes('json')){this.mode='server';return Object.assign({},LEER,await r.json());}}catch(e){}
    this.mode='muster';const s=localStorage.getItem('plan-muster');return s?JSON.parse(s):demoDaten();
  },
  async konflikt(){await meldung('Jemand anderes hat den Plan gerade geändert. Ich lade den neuen Stand – bitte die letzte Änderung noch einmal machen.');D=await this.load();render();return false;},
  async save(){
    if(this.mode==='aus')return false;
    if(this.mode==='muster'){localStorage.setItem('plan-muster',JSON.stringify(D));return true;}
    try{
      if(this.mode==='m365'){
        D.rev=(D.rev||0)+1;D.geaendert={wann:new Date().toISOString(),wer:M365.konto&&M365.konto.name||''};
        const ok=await M365.schreiben(D);if(ok==='konflikt')return this.konflikt();return true;
      }
      const r=await fetch('daten',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(D)});
      if(r.status===409)return this.konflikt();
      if(!r.ok)throw new Error(r.status);
      D.rev=(await r.json()).rev;return true;
    }catch(e){toast('Speichern hat nicht geklappt – bitte noch einmal versuchen','err');return false;}
  },
  async neuerStand(){   // für die Abfrage alle 30 s: gibt neue Daten zurück, wenn sich etwas geändert hat
    if(this.mode==='m365'){const m=await M365.meta('plan.json');if(m&&m.eTag!==M365.etag)return M365.lesen();return null;}
    if(this.mode==='server'){const r=await fetch('daten',{cache:'no-store'});const n=await r.json();return n.rev!==D.rev?Object.assign({},LEER,n):null;}
    return null;
  }
};
function commit(){render();Store.save();}
const res=id=>D.ressourcen.find(r=>r.id===id);
let LISTE=[],APP_ADR='';   // LISTE: alle Baustellen aus projekte.json · APP_ADR: Flow-Adresse aus app-adresse.txt
const proj=nr=>D.projekte.find(p=>p.nr===nr)||LISTE.find(p=>p.nr===nr);
const wart=id=>D.wartungen.find(w=>w.id===id);
/* Abgleich mit PDS: neue Wartungen dazu, Stammdaten aktualisieren, Fälligkeit nur nach vorne (in der Plantafel „erledigt“ bleibt erledigt).
   Nichts wird gelöscht; was in PDS fehlt, bekommt einen Hinweis. Status und Bemerkung aus der Plantafel bleiben. */
function pdsAbgleich(j){
  if(!j||!j.stand||(D.pdsStand&&D.pdsStand>=j.stand))return null;
  const mon=v=>{const m=String(v||'').match(/^(\d{4})-(\d{2})/);return m?`${m[1]}-${m[2]}`:'';};
  const da=new Set();let neu=0,akt=0;
  // Schlüssel: echte PDS-Nummer, sonst (leer oder nur laufende Nr. „W001“) aus Kunde|Objekt|Ort|Leistung (Bemerkung bis zum ersten „;“); gleiche Zeilen nach Fälligkeit durchnummeriert
  const norm=v=>String(v||'').split(';')[0].toLowerCase().replace(/[^a-z0-9äöüß]+/g,' ').trim();   // Leistung = Text vor dem ersten „;“ (danach nur Hinweise)
  const zaehl={};
  const liste=[...j.wartungen].sort((a,b)=>String(a.faellig||'').localeCompare(String(b.faellig||'')));
  for(const x of liste){
    let key=String(x.pds||'').trim();
    if(!key||/^W\d+$/i.test(key)){const b=[x.kunde,x.objekt,x.ort,x.bemerkung].map(norm).join('|');zaehl[b]=(zaehl[b]||0)+1;key='k:'+b+(zaehl[b]>1?'#'+zaehl[b]:'');}
    da.add(key);
    const f=mon(x.faellig),iv=[3,4,6,12,24].includes(+x.intervall)?+x.intervall:12;
    let w=D.wartungen.find(v=>v.pds===key);
    if(!w){D.wartungen.push({id:uid(),pds:key,kunde:x.kunde||'',objekt:x.objekt||'',ort:x.ort||'',adresse:x.adresse||'',faellig:f,intervall:iv,
      status:(x.status&&ST[x.status])?x.status:(f?'offen':'neu'),bemerkung:x.bemerkung||'',letzte:x.letzte||''});neu++;continue;}
    const vorher=JSON.stringify(w);
    for(const k of ['kunde','objekt','ort','adresse'])if(x[k])w[k]=x[k];
    if(x.intervall)w.intervall=iv;if(x.letzte&&(!w.letzte||x.letzte>w.letzte))w.letzte=x.letzte;
    if(f&&(!w.faellig||f>w.faellig))w.faellig=f;
    if(w.pdsFehlt)delete w.pdsFehlt;
    if(JSON.stringify(w)!==vorher)akt++;
  }
  let weg=0;for(const w of D.wartungen)if(w.pds&&!da.has(w.pds)&&!w.pdsFehlt&&w.status!=='gekuendigt'){w.pdsFehlt=true;weg++;}
  D.pdsStand=j.stand;return{neu,akt,weg};
}
const serv=id=>D.service.find(s=>s.id===id);
const ABW=['Urlaub','Krank','Berufsschule','Überstundenabbau','Sonstiges'];

function info(e){
  if(e.art==='bau'){const p=proj(e.ref);return{t:p?`${p.nr} ${p.name}`:e.ref,k:p?p.nr:e.ref,o:p?p.ort:''};}
  if(e.art==='wartung'){const w=wart(e.ref);return{t:w?`Wartung ${w.kunde}`:'Wartung',k:'W',o:w?`${w.objekt}, ${w.ort}`:''};}
  if(e.art==='service'){const s=serv(e.ref);return{t:s?`Service ${s.kunde}`:'Service',k:'S',o:s?s.ort:''};}
  return{t:e.ref,k:'',o:''};
}

/* ---------- Kleinkram ---------- */
function toast(t,cls){const el=$('toast');el.textContent=t;el.className=cls||'';el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>el.hidden=true,3500);}
function meldung(text,btns=[['OK',true]]){return new Promise(ok=>{$('msgText').textContent=text;const b=$('msgBtns');b.innerHTML='';
  btns.forEach(([l,v],i)=>{const x=document.createElement('button');x.type='button';x.textContent=l;if(i===btns.length-1)x.className='primary';x.onclick=()=>{$('dlgMsg').close();ok(v);};b.append(x);});
  $('dlgMsg').showModal();});}
document.addEventListener('click',e=>{if(e.target.matches('[data-close]'))e.target.closest('dialog').close();});

/* ---------- Rechnen: Soll aus Bauablaufplan, Ist aus Wochenplan ---------- */
function tageIn(ph,tage){return tage.filter(d=>d>=ph.von&&d<=ph.bis&&arbeitstag(d));}
function soll(p,tage){return p.phasen.reduce((a,ph)=>a+tageIn(ph,tage).length*(+ph.mann||0),0);}
function ist(nr,tage){return D.einsaetze.filter(e=>e.art==='bau'&&e.ref===nr&&tage.includes(e.datum)).reduce((a,e)=>a+(+e.mann||1),0);}
function istPhase(p,ph){const tage=new Set();for(let d=ph.von;d<=ph.bis;d=add(d,1))tage.add(d);
  return D.einsaetze.filter(e=>e.art==='bau'&&e.ref===p.nr&&tage.has(e.datum)&&(()=>{const r=res(e.res);return !r||r.gewerk==='alle'||ph.gewerk==='alle'||r.gewerk===ph.gewerk;})()).reduce((a,e)=>a+(+e.mann||1),0);}
function sollPhase(ph){let n=0;for(let d=ph.von;d<=ph.bis;d=add(d,1))if(arbeitstag(d))n++;return n*(+ph.mann||0);}
function eingeplant(art,ref){return D.einsaetze.filter(e=>e.art===art&&e.ref===ref&&e.datum>=add(HEUTE,-1)).map(e=>e.datum).sort()[0];}

/* ---------- Wochenplan ---------- */
function wochenTage(){return[0,1,2,3,4,...(state.sa?[5]:[])].map(i=>add(state.wk,i));}
function renderWoche(){
  const tage=wochenTage(),bis=add(state.wk,state.sa?5:4);
  $('wTitel').textContent=`KW ${kw(state.wk)} · ${deY(state.wk)} – ${deY(bis)}`;
  let h=`<thead><tr><th class="res">Wer</th>${tage.map(d=>`<th class="${feiertag(d)?'ft':''} ${d===HEUTE?'heute':''}">${tag(d)}${feiertag(d)?`<small>${esc(feiertag(d))}</small>`:''}</th>`).join('')}</tr></thead><tbody>`;
  const grp=[['eigen','Eigene Monteure'],['kolonne','Kolonnen']];
  for(const[typ,titel]of grp){
    const rs=D.ressourcen.filter(r=>r.typ===typ);if(!rs.length)continue;
    h+=`<tr class="grp"><td colspan="${tage.length+1}">${titel}</td></tr>`;
    for(const r of rs){
      h+=`<tr><td class="res"><b>${esc(r.name)}</b><span>${{L:'Lüftung',HS:'Heizung/Sanitär',alle:'alle Gewerke'}[r.gewerk]||''}${r.typ==='kolonne'?` · ${r.mann} Mann`:''}${r.notiz?` · ${esc(r.notiz)}`:''}</span></td>`;
      for(const d of tage){
        const es=D.einsaetze.filter(e=>e.res===r.id&&e.datum===d);
        h+=`<td class="cell ${feiertag(d)?'ft':''}" data-res="${r.id}" data-d="${d}">${es.map(chip).join('')}</td>`;
      }
      h+='</tr>';
    }
  }
  if(!D.ressourcen.length)h+=`<tr><td colspan="${tage.length+1}" class="muted" style="padding:20px">Noch keine Monteure/Kolonnen angelegt – unter „Trupps“ eintragen.</td></tr>`;
  $('wGrid').innerHTML=h+'</tbody>';
  renderHinweise(tage);renderStapel(tage);
}
function chip(e){
  const i=info(e),r=res(e.res),s=e.art==='service'?serv(e.ref):null;
  const mann=r&&r.typ==='kolonne'&&e.art==='bau'?` · ${e.mann} M`:'';
  const titel=`${i.t}${i.o?' – '+i.o:''}${e.notiz?'\nNotiz: '+e.notiz:''}${e.auto?'\n(aus Bauablaufplan vorgeschlagen)':''}`;
  return `<div class="chip art-${e.art} ${s&&s.prio==1?'p1':''} ${e.auto?'auto':''}" draggable="true" data-e="${e.id}" title="${esc(titel)}">${esc(e.art==='bau'&&proj(e.ref)?i.k+' '+proj(e.ref).name:i.t)}<small>${mann}${e.notiz?' · '+esc(e.notiz):''}</small></div>`;
}
function renderHinweise(tage){
  const w=[],ms=[];
  for(const r of D.ressourcen)for(const d of tage){
    const es=D.einsaetze.filter(e=>e.res===r.id&&e.datum===d);if(!es.length)continue;
    const bau=[...new Set(es.filter(e=>e.art==='bau').map(e=>e.ref))];
    if(bau.length>1)w.push(`${r.name} am ${tag(d)} auf ${bau.length} Baustellen`);
    if(es.some(e=>e.art==='abw')&&es.some(e=>e.art!=='abw'))w.push(`${r.name} am ${tag(d)} abwesend, aber eingeplant`);
    if(feiertag(d)&&es.some(e=>e.art!=='abw'))w.push(`${r.name} am ${tag(d)} eingeplant – ${feiertag(d)}`);
  }
  for(const p of D.projekte){const s=soll(p,tage);if(!s)continue;const i=ist(p.nr,tage);if(i<s)w.push(`${p.nr} ${p.name}: ${i} von ${s} Manntagen laut Bauablaufplan eingeplant`);}
  for(const p of D.projekte)for(const m of p.meilensteine||[])if(tage.includes(m.datum))ms.push(`${tag(m.datum)}: ${p.nr} ${p.name} – ${m.text}`);
  $('wHinweise').innerHTML=(w.length?`<div class="hin warn"><b>Bitte prüfen</b><ul>${w.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'')
    +(ms.length?`<div class="hin info"><b>Termine aus den Bauablaufplänen</b><ul>${ms.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'');
}
function renderStapel(tage){
  let h='<h3>Bedarf laut Bauablaufplan</h3>';
  const bed=D.projekte.map(p=>({p,s:soll(p,tage),i:ist(p.nr,tage)})).filter(x=>x.s);
  h+=bed.length?bed.map(({p,s,i})=>`<div class="chip neu" draggable="true" data-neu='${esc(JSON.stringify({art:'bau',ref:p.nr}))}'>${esc(p.nr+' '+p.name)}</div>
    <div class="bedarf"><span>${esc(p.phasen.filter(ph=>tageIn(ph,tage).length).map(ph=>ph.name).join(', '))}</span><b class="${i<s?'rot':'gruen'}">${i}/${s} MT</b></div>`).join('')
    :'<p class="leer">Diese Woche läuft laut Plänen nichts.</p>';
  const ende=add(state.wk,6),grenze=ende.slice(0,7);
  const wt=D.wartungen.filter(w=>!['gekuendigt'].includes(w.status)&&(!w.faellig||w.faellig<=grenze)&&!eingeplant('wartung',w.id))
    .sort((a,b)=>(a.faellig||'9').localeCompare(b.faellig||'9'));
  h+=`<h3>Wartung fällig (${wt.length})</h3>`+(wt.length?wt.map(w=>`<div class="chip neu art-wartung" draggable="true" data-neu='${esc(JSON.stringify({art:'wartung',ref:w.id}))}'
    title="${esc(w.bemerkung||'')}">${esc(w.kunde)} <small>· ${esc(w.ort)} · ${w.faellig?(w.faellig<HEUTE.slice(0,7)?'überfällig '+monat(w.faellig):'fällig '+monat(w.faellig)):'NEU, ohne Termin'} · ${esc(ST[w.status]||w.status)}</small></div>`).join(''):'<p class="leer">Nichts offen.</p>');
  const sv=D.service.filter(s=>s.status==='offen').sort((a,b)=>a.prio-b.prio||a.am.localeCompare(b.am));
  h+=`<h3>Service offen (${sv.length})</h3>`+(sv.length?sv.map(s=>`<div class="chip neu art-service ${s.prio==1?'p1':''}" draggable="true" data-neu='${esc(JSON.stringify({art:'service',ref:s.id}))}'
    title="${esc(s.problem)}">${s.prio==1?'NOTFALL · ':''}${esc(s.kunde)} <small>· ${esc(s.problem.slice(0,60))}</small></div>`).join(''):'<p class="leer">Nichts offen.</p>');
  h+=`<p style="margin-top:12px"><button type="button" id="stSv" class="ghost">+ Service aufnehmen</button></p>`;
  $('stapel').innerHTML=h;$('stSv').onclick=()=>zeige('service');
}

/* Vorschlag: Trupps laut Bauablaufplan in freie Tage eintragen */
function vorschlag(){
  const tage=wochenTage();let n=0;const fehlt=[];
  for(const p of D.projekte)for(const ph of p.phasen){
    const td=tageIn(ph,tage);if(!td.length)continue;
    if(!ph.trupp||!res(ph.trupp)){fehlt.push(`${p.nr} ${ph.name}`);continue;}
    for(const d of td){if(D.einsaetze.some(e=>e.res===ph.trupp&&e.datum===d))continue;
      D.einsaetze.push({id:uid(),datum:d,res:ph.trupp,art:'bau',ref:p.nr,mann:+ph.mann||1,notiz:ph.name,auto:true});n++;}
  }
  commit();
  meldung((n?`${n} Einsätze aus den Bauablaufplänen eingetragen (gestrichelt markiert).`:'Nichts Neues eingetragen – die Trupps sind an den Tagen schon belegt.')
    +(fehlt.length?`\n\nOhne festen Trupp, bitte von Hand einplanen:\n• ${fehlt.join('\n• ')}`:''));
}

/* Ziehen & Ablegen */
let drag=null;
document.addEventListener('dragstart',e=>{const c=e.target.closest('.chip');if(!c)return;
  drag=c.dataset.e?{id:c.dataset.e}:{neu:JSON.parse(c.dataset.neu)};e.dataTransfer.effectAllowed='copyMove';e.dataTransfer.setData('text/plain','x');});
document.addEventListener('dragover',e=>{const td=e.target.closest('td.cell');if(td&&drag){e.preventDefault();document.querySelectorAll('td.over').forEach(x=>x!==td&&x.classList.remove('over'));td.classList.add('over');}});
document.addEventListener('dragleave',e=>{const td=e.target.closest('td.cell');if(td&&!td.contains(e.relatedTarget))td.classList.remove('over');});
document.addEventListener('drop',e=>{const td=e.target.closest('td.cell');if(!td||!drag)return;e.preventDefault();td.classList.remove('over');
  const r=res(td.dataset.res),d=td.dataset.d;
  if(drag.id){const o=D.einsaetze.find(x=>x.id===drag.id);if(!o)return;
    if(e.ctrlKey||e.altKey)D.einsaetze.push({...o,id:uid(),res:r.id,datum:d,auto:false});else Object.assign(o,{res:r.id,datum:d,auto:false});}
  else einplanen(drag.neu.art,drag.neu.ref,r,d);
  drag=null;commit();});
document.addEventListener('dragend',()=>{drag=null;document.querySelectorAll('td.over').forEach(x=>x.classList.remove('over'));});
function einplanen(art,ref,r,d,mann,notiz){
  D.einsaetze.push({id:uid(),datum:d,res:r.id,art,ref,mann:mann||(art==='bau'?r.mann:1),notiz:notiz||''});
  if(art==='service'){const s=serv(ref);if(s)s.status='eingeplant';}
  if(art==='wartung'){const w=wart(ref);if(w&&['offen','neu','lager','bestellt','angefragt'].includes(w.status))w.status='termin';}
}

/* Einsatz-Dialog */
let edit=null;
$('wGrid').addEventListener('click',e=>{
  const c=e.target.closest('.chip');if(c){oeffne(D.einsaetze.find(x=>x.id===c.dataset.e));return;}
  const td=e.target.closest('td.cell');if(td)oeffne(null,td.dataset.res,td.dataset.d);
});
const TXT=a=>a==='bau'||a==='abw';   // diese Arten: ein Textfeld mit Vorschlägen statt Auswahlliste
function vorschlaege(art){
  if(art==='abw')return ABW.map(a=>[a,a]);
  const nrs=new Set(D.projekte.map(p=>p.nr));
  return [...D.projekte,...LISTE.filter(p=>!nrs.has(p.nr))].map(p=>[p.nr,`${p.nr} ${p.name}`]);
}
function refOptionen(art,cur){
  const f=$('eForm'),txt=TXT(art);
  $('eRefL').hidden=txt;$('eTxtL').hidden=!txt;f.was.required=txt;$('eMannL').hidden=art!=='bau';
  if(txt){const v=vorschlaege(art);
    $('eWasListe').innerHTML=v.map(([,t])=>`<option value="${esc(t)}"></option>`).join('');
    f.was.value=cur?((v.find(([k])=>k===cur)||[,cur])[1]):'';return;}
  let o=[];
  if(art==='wartung')o=D.wartungen.filter(w=>w.status!=='gekuendigt'||w.id===cur).map(w=>[w.id,`${w.kunde} – ${w.objekt}, ${w.ort} (${w.faellig?'fällig '+monat(w.faellig):'neu'})`]);
  if(art==='service')o=D.service.filter(s=>s.status!=='erledigt'||s.id===cur).map(s=>[s.id,`${s.prio==1?'NOTFALL · ':''}${s.kunde}: ${s.problem.slice(0,50)}`]);
  f.ref.innerHTML=o.length?o.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join(''):'<option value="">– nichts vorhanden –</option>';
  if(cur)f.ref.value=cur;
}
function refAusFeld(art){   // getippter Text → Projektnummer, wenn er zu einer Baustelle passt, sonst der Text selbst
  const t=$('eForm').was.value.trim();if(!t)return '';
  const v=vorschlaege(art),l=t.toLowerCase();
  const genau=v.find(([k,x])=>x.toLowerCase()===l||k.toLowerCase()===l);if(genau)return genau[0];
  if(art==='bau'){const m=t.match(/^(\d{4})\b/);if(m&&v.some(([k])=>k===m[1]))return m[1];}
  return t;
}
function oeffne(e,resId,d){
  const f=$('eForm');edit=e||null;
  f.res.innerHTML=D.ressourcen.map(r=>`<option value="${r.id}">${esc(r.name)}</option>`).join('');
  f.res.value=e?e.res:resId;f.art.value=e?e.art:'bau';refOptionen(f.art.value,e&&e.ref);
  f.datum.value=e?e.datum:d;f.bis.value=e?e.datum:d;f.mann.value=e?e.mann:(res(f.res.value)||{}).mann||1;f.notiz.value=e?e.notiz:'';
  $('eBisL').hidden=!!e;$('eDel').hidden=!e;$('eTitel').textContent=e?'Einsatz ändern':'Einsatz anlegen';
  $('dlgE').showModal();
}
$('eForm').art.onchange=()=>refOptionen($('eForm').art.value);
$('eForm').res.onchange=()=>{const f=$('eForm');if(!edit)f.mann.value=(res(f.res.value)||{}).mann||1;};
$('eForm').onsubmit=e=>{
  const f=$('eForm'),ref=TXT(f.art.value)?refAusFeld(f.art.value):f.ref.value;
  if(!ref){e.preventDefault();toast(TXT(f.art.value)?'Bitte eintragen, was gemacht wird':'Bitte auswählen, was gemacht wird','err');return;}
  const r=res(f.res.value);
  if(edit){Object.assign(edit,{res:r.id,art:f.art.value,ref,datum:f.datum.value,mann:+f.mann.value||1,notiz:f.notiz.value.trim(),auto:false});
    if(f.art.value==='service'){const s=serv(f.ref.value);if(s&&s.status==='offen')s.status='eingeplant';}}
  else{const bis=f.bis.value&&f.bis.value>f.datum.value?f.bis.value:f.datum.value;let n=0;
    for(let d=f.datum.value;d<=bis;d=add(d,1)){if(d!==f.datum.value&&!arbeitstag(d))continue;einplanen(f.art.value,ref,r,d,+f.mann.value||1,f.notiz.value.trim());n++;if(n>60)break;}}
  commit();
};
$('eDel').onclick=()=>{if(!edit)return;D.einsaetze=D.einsaetze.filter(x=>x!==edit);
  if(edit.art==='service'&&!D.einsaetze.some(x=>x.art==='service'&&x.ref===edit.ref)){const s=serv(edit.ref);if(s&&s.status==='eingeplant')s.status='offen';}
  $('dlgE').close();commit();};

$('wPrev').onclick=()=>{state.wk=add(state.wk,-7);renderWoche();};
$('wNext').onclick=()=>{state.wk=add(state.wk,7);renderWoche();};
$('wHeute').onclick=()=>{state.wk=monday(HEUTE);renderWoche();};
$('wSa').onchange=e=>{state.sa=e.target.checked;renderWoche();};
$('wVorschlag').onclick=vorschlag;
$('wDruck').onclick=()=>print();

/* ---------- Bauablaufpläne ---------- */
function renderProjekte(){
  if(!state.proj&&D.projekte.length)state.proj=D.projekte[0].nr;
  $('pListe').innerHTML=D.projekte.map(p=>{const ent=p.phasen.some(ph=>ph.entwurf);
    const von=p.phasen.map(x=>x.von).sort()[0],bis=p.phasen.map(x=>x.bis).sort().pop();
    return `<div class="pi ${p.nr===state.proj?'on':''}" data-nr="${esc(p.nr)}"><b>${esc(p.nr)} ${esc(p.name)}</b>${ent?'<span class="badge entwurf">Entwurf</span>':''}
      <small>${von?`KW ${kw(von)} – KW ${kw(bis)}`:'noch keine Phasen'} · ${p.phasen.length} Phasen</small></div>`;}).join('')||'<p class="muted">Noch keine Projekte.</p>';
  const p=proj(state.proj);
  if(!p){$('pDetail').innerHTML='<p class="muted">Links ein Projekt wählen oder anlegen.</p>';return;}
  const ent=p.phasen.some(ph=>ph.entwurf);
  let h=`<div class="bar"><h2>${esc(p.nr)} ${esc(p.name)}</h2><span class="spacer"></span><button type="button" id="pDel" class="danger">Projekt entfernen</button></div>
    <div class="row2"><label>Projektnummer<input data-pk="nr" value="${esc(p.nr)}"></label><label>Name<input data-pk="name" value="${esc(p.name)}"></label></div>
    <div class="row2"><label>Adresse (sieht der Monteur)<input data-pk="ort" value="${esc(p.ort||'')}"></label><label>Grundlage<input data-pk="quelle" value="${esc(p.quelle||'')}" placeholder="z. B. GU-Bauzeitenplan vom …"></label></div>`;
  if(ent)h+=`<div class="banner">⚠ <span><b>Entwurf von Claude</b> aus „${esc(p.quelle||'GU-Plan')}“ – bitte Zeiten, Stärke und Trupps prüfen. Gestreifte Balken sind noch nicht geprüft.</span><span class="spacer"></span><button type="button" id="pOk" class="primary">Alles geprüft</button></div>`;
  h+=gantt(p);
  h+=`<h3 style="margin-top:16px;color:var(--blau)">Phasen</h3><table class="list"><tr><th>Phase</th><th>Gewerk</th><th>von</th><th>bis</th><th>Mann</th><th>fester Trupp</th><th>Manntage<br>Soll / geplant</th><th></th></tr>`;
  for(const ph of p.phasen){
    const s=sollPhase(ph),i=istPhase(p,ph);
    h+=`<tr data-ph="${ph.id}"><td><input data-k="name" value="${esc(ph.name)}"></td>
      <td><select data-k="gewerk">${[['L','Lüftung'],['HS','Heizung/Sanitär'],['alle','alle']].map(([v,t])=>`<option value="${v}" ${ph.gewerk===v?'selected':''}>${t}</option>`).join('')}</select></td>
      <td><input type="date" data-k="von" value="${ph.von}"></td><td><input type="date" data-k="bis" value="${ph.bis}"></td>
      <td class="num"><input type="number" min="1" max="40" data-k="mann" value="${ph.mann}"></td>
      <td><select data-k="trupp"><option value="">– von Hand –</option>${D.ressourcen.map(r=>`<option value="${r.id}" ${ph.trupp===r.id?'selected':''}>${esc(r.name)}</option>`).join('')}</select></td>
      <td>${s} / <b style="color:${i<s&&ph.von<=HEUTE?'var(--rot)':'inherit'}">${i}</b>${ph.entwurf?' <span class="badge entwurf">Entwurf</span>':''}</td>
      <td><button type="button" class="danger" data-delph="${ph.id}" title="Phase löschen">✕</button></td></tr>`;
  }
  h+=`</table><p><button type="button" id="phNeu">+ Phase</button></p>
    <h3 style="margin-top:16px;color:var(--blau)">Feste Termine (aus dem GU-Plan)</h3><table class="list"><tr><th style="width:170px">Datum</th><th>Was</th><th></th></tr>
    ${(p.meilensteine||[]).map((m,i)=>`<tr data-ms="${i}"><td><input type="date" data-m="datum" value="${m.datum}"></td><td><input data-m="text" value="${esc(m.text)}"></td><td><button type="button" class="danger" data-delms="${i}">✕</button></td></tr>`).join('')}
    </table><p><button type="button" id="msNeu">+ Termin</button></p>
    <p class="muted small">Die gelbe Linie unter einem Balken zeigt, wie viel davon schon im Wochenplan eingeplant ist. Später kommen die Stunden aus den Bau-Tagesberichten dazu (Soll/Ist).</p>`;
  $('pDetail').innerHTML=h;
}
function gantt(p){
  if(!p.phasen.length)return '<p class="muted">Noch keine Phasen – unten „+ Phase“.</p>';
  const all=[...p.phasen.flatMap(ph=>[ph.von,ph.bis]),...(p.meilensteine||[]).map(m=>m.datum)].filter(Boolean).sort();
  const start=monday(all[0]),ende=add(monday(all[all.length-1]),6),n=diff(start,ende)+1,wochen=n/7;
  const pos=d=>(diff(start,d)/n*100).toFixed(2)+'%';
  let h=`<div class="gantt"><div class="g-row g-head"><div class="g-name"><b>Phase</b></div><div class="g-track">${Array.from({length:wochen},(_,i)=>`<span>KW ${kw(add(start,i*7))}</span>`).join('')}</div></div>`;
  const heute=HEUTE>=start&&HEUTE<=ende?`<div class="g-heute" style="left:${pos(HEUTE)}"></div>`:'';
  const grid=Array.from({length:wochen},(_,i)=>`<div class="g-wk" style="left:${(i/wochen*100).toFixed(2)}%"></div>`).join('');
  for(const ph of p.phasen){
    const r=res(ph.trupp),s=sollPhase(ph),i=istPhase(p,ph);
    const w=((diff(ph.von,ph.bis)+1)/n*100).toFixed(2);
    h+=`<div class="g-row"><div class="g-name">${esc(ph.name)}<small>${ph.mann} Mann · ${r?esc(r.name):'Trupp offen'}</small></div><div class="g-track">${grid}${heute}
      <div class="g-bar ${ph.gewerk} ${ph.entwurf?'entwurf':''}" style="left:${pos(ph.von)};width:${w}%" title="${esc(`${ph.name}: ${deY(ph.von)} – ${deY(ph.bis)}`)}">${de(ph.von)} – ${de(ph.bis)}</div>
      ${s?`<div class="g-ist" style="left:${pos(ph.von)};width:${(w*Math.min(1,i/s)).toFixed(2)}%"></div>`:''}</div></div>`;
  }
  if((p.meilensteine||[]).length)h+=`<div class="g-row"><div class="g-name"><b>Feste Termine</b></div><div class="g-track">${grid}${heute}${p.meilensteine.map(m=>`<div class="g-ms" style="left:${pos(m.datum)}" title="${esc(deY(m.datum)+': '+m.text)}"></div>`).join('')}</div></div>`;
  return h+'</div>';
}
$('pListe').addEventListener('click',e=>{const x=e.target.closest('.pi');if(x){state.proj=x.dataset.nr;renderProjekte();}});
$('pDetail').addEventListener('change',e=>{
  const p=proj(state.proj),t=e.target;if(!p)return;
  if(t.dataset.pk){const v=t.value.trim();if(t.dataset.pk==='nr'){if(!v||proj(v)&&v!==p.nr){toast('Diese Nummer gibt es schon','err');t.value=p.nr;return;}
      D.einsaetze.forEach(x=>{if(x.art==='bau'&&x.ref===p.nr)x.ref=v;});state.proj=v;}p[t.dataset.pk]=v;}
  const tr=t.closest('tr');
  if(t.dataset.k&&tr){const ph=p.phasen.find(x=>x.id===tr.dataset.ph);ph[t.dataset.k]=t.type==='number'?+t.value:t.value;
    if(ph.bis<ph.von)ph.bis=ph.von;}
  if(t.dataset.m&&tr){p.meilensteine[+tr.dataset.ms][t.dataset.m]=t.value;p.meilensteine.sort((a,b)=>a.datum.localeCompare(b.datum));}
  commit();
});
$('pDetail').addEventListener('click',async e=>{
  const p=proj(state.proj),t=e.target;if(!p)return;
  if(t.id==='pOk'){p.phasen.forEach(ph=>delete ph.entwurf);commit();toast('Bauablaufplan als geprüft markiert');}
  if(t.id==='phNeu'){const last=p.phasen[p.phasen.length-1],von=last?add(last.bis,1):monday(HEUTE);p.phasen.push({id:uid(),name:'Neue Phase',gewerk:'L',von,bis:add(von,11),mann:2,trupp:''});commit();}
  if(t.id==='msNeu'){(p.meilensteine=p.meilensteine||[]).push({datum:HEUTE,text:''});commit();}
  if(t.dataset.delph){p.phasen=p.phasen.filter(x=>x.id!==t.dataset.delph);commit();}
  if(t.dataset.delms!=null){p.meilensteine.splice(+t.dataset.delms,1);commit();}
  if(t.id==='pDel'){const n=D.einsaetze.filter(x=>x.art==='bau'&&x.ref===p.nr&&x.datum>=HEUTE).length;
    if(await meldung(`Projekt ${p.nr} aus der Planung entfernen?${n?`\n${n} künftige Einsätze werden mit entfernt.`:''}\n(Der Projektordner bleibt unberührt.)`,[['Abbrechen',false],['Entfernen',true]])){
      D.projekte=D.projekte.filter(x=>x!==p);D.einsaetze=D.einsaetze.filter(x=>!(x.art==='bau'&&x.ref===p.nr&&x.datum>=HEUTE));state.proj=null;commit();}}
});
$('pNeu').onclick=async()=>{
  let nr=prompt('Projektnummer (z. B. 2701):');if(!nr)return;nr=nr.trim();
  if(proj(nr)){state.proj=nr;renderProjekte();return;}
  const name=(prompt('Projektname:')||'').trim();
  D.projekte.push({nr,name,ort:'',quelle:'',phasen:[],meilensteine:[]});state.proj=nr;commit();
};

/* ---------- Wartung ---------- */
const ST={offen:'fällig, noch nichts',neu:'NEU – Termin machen',angefragt:'Filter angefragt / Angebot',bestellt:'Filter bestellt',lager:'Filter am Lager',termin:'Termin steht',unklar:'unklar',gekuendigt:'keine Wartung mehr'};
function wtGruppe(w){const m=HEUTE.slice(0,7);
  if(w.status==='gekuendigt')return 'gekuendigt';
  if(!w.faellig||w.status==='neu')return 'neu';
  if(w.faellig<m)return 'ueber';if(w.faellig===m)return 'monat';
  return w.faellig<=add(HEUTE,62).slice(0,7)?'bald':'spaeter';}
function renderWartung(){
  const F=[['offen','Alle offenen'],['ueber','Überfällig'],['monat','Diesen Monat'],['neu','NEU ohne Termin'],['alle','Alle'],['gekuendigt','Gekündigt']];
  const cnt=k=>D.wartungen.filter(w=>k==='alle'||(k==='offen'?wtGruppe(w)!=='gekuendigt':wtGruppe(w)===k)).length;
  $('wtFilter').innerHTML=F.map(([k,t])=>`<button type="button" data-f="${k}" class="${state.wtFilter===k?'on':''}">${t}<b>${cnt(k)}</b></button>`).join('');
  const q=state.wtSuche.toLowerCase();
  const list=D.wartungen.filter(w=>(state.wtFilter==='alle'||(state.wtFilter==='offen'?wtGruppe(w)!=='gekuendigt':wtGruppe(w)===state.wtFilter))
    &&(!q||`${w.kunde} ${w.objekt} ${w.ort} ${w.bemerkung}`.toLowerCase().includes(q))).sort((a,b)=>(a.faellig||'0').localeCompare(b.faellig||'0'));
  $('wtTab').innerHTML=`<tr><th>Kunde</th><th>Anlage</th><th>Ort</th><th>fällig</th><th>alle</th><th>Status</th><th>eingeplant</th><th>Bemerkung</th><th></th></tr>`+
    list.map(w=>{const e=eingeplant('wartung',w.id);return `<tr data-w="${w.id}" class="${wtGruppe(w)==='ueber'?'ueber':''}">
      <td><input data-k="kunde" value="${esc(w.kunde)}"></td><td><input data-k="objekt" value="${esc(w.objekt)}"></td><td><input data-k="ort" value="${esc(w.ort)}"></td>
      <td><input type="month" data-k="faellig" value="${w.faellig||''}" style="width:140px"></td>
      <td><select data-k="intervall">${[3,4,6,12,24].map(m=>`<option value="${m}" ${+w.intervall===m?'selected':''}>${m===12?'jährlich':m===24?'2 Jahre':m+' Mon.'}</option>`).join('')}</select></td>
      <td><select data-k="status" class="st st-${w.status}">${Object.entries(ST).map(([k,t])=>`<option value="${k}" ${w.status===k?'selected':''}>${t}</option>`).join('')}</select></td>
      <td>${e?`<a href="#" data-gehe="${e}">${tag(e)}</a>`:'–'}</td>
      <td><input data-k="bemerkung" value="${esc(w.bemerkung||'')}">${w.pdsFehlt?'<small class="muted" title="Steht in der letzten PDS-Liste nicht mehr – gekündigt?">⚠ nicht mehr in PDS</small>':''}</td>
      <td style="white-space:nowrap"><button type="button" data-done="${w.id}" title="Wartung gemacht: nächste Fälligkeit setzen">✓ erledigt</button> <button type="button" class="danger" data-delw="${w.id}" title="Zeile löschen">✕</button></td></tr>`;}).join('')
    +(list.length?'':'<tr><td colspan="9" class="muted" style="padding:16px">Keine Einträge.</td></tr>');
}
$('wtFilter').addEventListener('click',e=>{const b=e.target.closest('button');if(b){state.wtFilter=b.dataset.f;renderWartung();}});
$('wtSuche').oninput=e=>{state.wtSuche=e.target.value;renderWartung();};
$('wtTab').addEventListener('change',e=>{const t=e.target,tr=t.closest('tr');if(!tr||!t.dataset.k)return;const w=wart(tr.dataset.w);
  w[t.dataset.k]=t.dataset.k==='intervall'?+t.value:t.value;commit();});
$('wtTab').addEventListener('click',async e=>{const t=e.target;
  if(t.dataset.gehe){e.preventDefault();state.wk=monday(t.dataset.gehe);zeige('woche');}
  if(t.dataset.done){const w=wart(t.dataset.done);const basis=(w.faellig||HEUTE.slice(0,7))+'-15';const n=parse(basis);n.setMonth(n.getMonth()+(+w.intervall||12));
    w.letzte=HEUTE;w.faellig=iso(n).slice(0,7);w.status='offen';commit();toast(`Erledigt – nächste Wartung ${monat(w.faellig)}`);}
  if(t.dataset.delw){const w=wart(t.dataset.delw);if(await meldung(`Wartung „${w.kunde}“ löschen?\n(Wenn der Vertrag nur gekündigt ist: besser Status „keine Wartung mehr“.)`,[['Abbrechen',false],['Löschen',true]])){
    D.wartungen=D.wartungen.filter(x=>x!==w);D.einsaetze=D.einsaetze.filter(x=>!(x.art==='wartung'&&x.ref===w.id&&x.datum>=HEUTE));commit();}}
});
$('wtNeu').onclick=()=>{D.wartungen.unshift({id:uid(),kunde:'',objekt:'',ort:'',faellig:'',intervall:12,status:'neu',bemerkung:''});state.wtFilter='neu';state.wtSuche='';$('wtSuche').value='';commit();
  setTimeout(()=>{const i=document.querySelector('#wtTab input[data-k=kunde]');if(i)i.focus();},50);};

/* ---------- Service ---------- */
function renderService(){
  $('buerolist').innerHTML=(D.buero||[]).map(n=>`<option value="${esc(n)}">`).join('');
  const f=$('svForm');if(!f.von.value)f.von.value=localStorage.getItem('plan-ich')||'';
  const list=D.service.filter(s=>state.svAlle||s.status!=='erledigt').sort((a,b)=>(a.status==='erledigt')-(b.status==='erledigt')||a.prio-b.prio||b.am.localeCompare(a.am));
  $('svListe').innerHTML=list.map(s=>{const e=eingeplant('service',s.id)||D.einsaetze.filter(x=>x.art==='service'&&x.ref===s.id).map(x=>x.datum).sort().pop();
    const wer=e?D.einsaetze.filter(x=>x.art==='service'&&x.ref===s.id&&x.datum===e).map(x=>(res(x.res)||{}).name).join(', '):'';
    return `<div class="sv p${s.prio} ${s.status==='erledigt'?'erledigt':''}"><div class="k"><b>${s.prio==1?'🔴 NOTFALL · ':''}${esc(s.kunde)}</b><span class="badge">${{offen:'offen',eingeplant:'eingeplant',erledigt:'erledigt'}[s.status]}</span></div>
      <p>${esc(s.problem)}</p><p class="muted small">${esc(s.ort)}${s.kontakt?' · '+esc(s.kontakt):''}${s.tel?' · '+esc(s.tel):''}${s.bezug?' · '+esc(s.bezug):''} · aufgenommen ${deY(s.am)} von ${esc(s.von)}</p>
      ${e?`<p class="small">Eingeplant: <a href="#" data-gehe="${e}">${tag(e)}</a> – ${esc(wer)}</p>`:''}
      <div class="btns">${s.status==='offen'?`<button type="button" data-plan="${s.id}">Einplanen …</button>`:''}${s.status!=='erledigt'?`<button type="button" data-svok="${s.id}">✓ erledigt</button>`:`<button type="button" data-svauf="${s.id}">wieder öffnen</button>`}<span class="spacer"></span><button type="button" class="danger" data-svdel="${s.id}">✕</button></div></div>`;}).join('')
    ||'<p class="muted">Keine offenen Service-Einsätze.</p>';
}
$('svForm').onsubmit=e=>{e.preventDefault();const f=e.target,v=k=>f[k].value.trim();
  const s={id:uid(),kunde:v('kunde'),ort:v('ort'),kontakt:v('kontakt'),tel:v('tel'),problem:v('problem'),prio:+f.prio.value,von:v('von'),bezug:v('bezug'),am:HEUTE,status:'offen'};
  D.service.push(s);localStorage.setItem('plan-ich',s.von);if(s.von&&!(D.buero||[]).includes(s.von))(D.buero=D.buero||[]).push(s.von);
  f.reset();f.von.value=s.von;commit();toast(s.prio==1?'Notfall aufgenommen – steht oben im Wochenplan unter „Service offen“':'Service-Einsatz aufgenommen');};
$('svAlle').onchange=e=>{state.svAlle=e.target.checked;renderService();};
$('svListe').addEventListener('click',async e=>{const t=e.target;
  if(t.dataset.gehe){e.preventDefault();state.wk=monday(t.dataset.gehe);zeige('woche');}
  if(t.dataset.plan){const s=serv(t.dataset.plan);const kd=D.ressourcen.find(r=>r.typ==='eigen')||D.ressourcen[0];if(!kd)return toast('Erst unter „Trupps“ Monteure anlegen','err');
    zeige('woche');oeffne(null,kd.id,arbeitstag(HEUTE)?HEUTE:add(HEUTE,1));const f=$('eForm');f.art.value='service';refOptionen('service',s.id);}
  if(t.dataset.svok){serv(t.dataset.svok).status='erledigt';commit();}
  if(t.dataset.svauf){serv(t.dataset.svauf).status='offen';commit();}
  if(t.dataset.svdel){const s=serv(t.dataset.svdel);if(await meldung(`Service „${s.kunde}“ löschen?`,[['Abbrechen',false],['Löschen',true]])){D.service=D.service.filter(x=>x!==s);D.einsaetze=D.einsaetze.filter(x=>!(x.art==='service'&&x.ref===s.id));commit();}}
});

/* ---------- Trupps ---------- */
function renderTrupps(){
  $('rTab').innerHTML=`<tr><th>Name (so sieht ihn der Monteur in der App)</th><th>Art</th><th>Gewerk</th><th>Mann</th><th>Notiz</th><th>Kürzel</th><th>Handy</th><th></th></tr>`+
    D.ressourcen.map(r=>`<tr data-r="${r.id}"><td><input data-k="name" value="${esc(r.name)}"></td>
      <td><select data-k="typ"><option value="eigen" ${r.typ==='eigen'?'selected':''}>eigener Monteur</option><option value="kolonne" ${r.typ==='kolonne'?'selected':''}>Kolonne / Sub</option></select></td>
      <td><select data-k="gewerk">${[['L','Lüftung'],['HS','Heizung/Sanitär'],['alle','alle']].map(([v,t])=>`<option value="${v}" ${r.gewerk===v?'selected':''}>${t}</option>`).join('')}</select></td>
      <td class="num"><input type="number" min="1" max="40" data-k="mann" value="${r.mann}"></td><td><input data-k="notiz" value="${esc(r.notiz||'')}"></td>
      <td class="muted small">${esc(r.id)}</td>
      <td>${r.typ==='eigen'&&Store.mode==='m365'?`<button type="button" data-qr="${r.id}" title="QR-Code zum Einrichten der App">📱 einrichten</button>`:''}</td>
      <td><button type="button" data-up="${r.id}" title="nach oben">▲</button> <button type="button" class="danger" data-delr="${r.id}">✕</button></td></tr>`).join('');
  const ge=D.geaendert&&D.geaendert.wann?` · zuletzt ${new Date(D.geaendert.wann).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'})}${D.geaendert.wer?' von '+esc(D.geaendert.wer):''}`:'';
  $('datenInfo').innerHTML={m365:`Gespeichert in SharePoint (${esc((M365.cfg.ordner||'Planung')+'/plan.json')}) · Stand ${D.rev||0}${ge} <button type="button" id="abmelden" class="ghost">Abmelden</button>`,
    server:`Gespeichert auf dem Claude-PC · Stand ${D.rev||0}${ge}`,
    aus:`SharePoint nicht erreichbar (${esc(Store.fehler)}) – Seite neu laden. <button type="button" id="abmelden" class="ghost">Verbindung entfernen</button>`,
    muster:'Musterdaten nur in diesem Browser. <button type="button" id="reset" class="ghost">Musterdaten neu laden</button>'}[Store.mode];
  const a=$('abmelden');if(a)a.onclick=()=>M365.abmelden();
  const b=$('reset');if(b)b.onclick=()=>{localStorage.removeItem('plan-muster');location.reload();};
}
$('rTab').addEventListener('change',e=>{const t=e.target,tr=t.closest('tr');if(!tr||!t.dataset.k)return;const r=res(tr.dataset.r);r[t.dataset.k]=t.type==='number'?+t.value:t.value;commit();});
$('rTab').addEventListener('click',async e=>{const t=e.target;
  if(t.dataset.up){const i=D.ressourcen.findIndex(r=>r.id===t.dataset.up);if(i>0){[D.ressourcen[i-1],D.ressourcen[i]]=[D.ressourcen[i],D.ressourcen[i-1]];commit();}}
  if(t.dataset.delr){const r=res(t.dataset.delr);if(await meldung(`„${r.name}“ entfernen? Künftige Einsätze werden mit entfernt.`,[['Abbrechen',false],['Entfernen',true]])){
    D.ressourcen=D.ressourcen.filter(x=>x!==r);D.einsaetze=D.einsaetze.filter(x=>!(x.res===r.id&&x.datum>=HEUTE));commit();}}
});
/* QR-Code: Monteur scannt mit der Handy-Kamera → App ist eingerichtet und weiß, wer er ist */
function appLink(r){return new URL('../',location.href).href+'#setup='+encodeURIComponent(btoa(APP_ADR))+'&wer='+encodeURIComponent(r.id)+'&name='+encodeURIComponent(r.name);}
function zeigeQr(r){
  $('qrTitel').textContent='Handy einrichten: '+r.name;const b=$('qrBtns');b.innerHTML='';
  const knopf=(t,f,cls)=>{const x=document.createElement('button');x.type='button';x.textContent=t;if(cls)x.className=cls;x.onclick=f;b.append(x);};
  if(!APP_ADR){
    $('qrInhalt').innerHTML=`<p><b>Einmalig:</b> die Adresse des Flows hier einfügen.</p>
      <ol class="small"><li>Power Automate → Flow „BTB-App“ → <b>Bearbeiten</b></li><li>Oberster Schritt „Wenn eine HTTP-Anforderung empfangen wird“ → bei <b>HTTP-URL</b> auf das Kopier-Symbol</li><li>Hier ins Feld klicken und einfügen (Cmd+V)</li></ol>
      <input id="qrAdr" placeholder="https://…" style="width:100%" autocomplete="off">
      <p class="muted small">Wird nur in SharePoint („${esc(M365.cfg?M365.cfg.ordner:'Planung')}/app-adresse.txt“) gespeichert – danach gibt es für jeden Monteur den QR-Code.</p>`;
    knopf('Abbrechen',()=>$('dlgQr').close());
    knopf('Speichern',async()=>{const v=$('qrAdr').value.trim();
      if(!/^https:\/\/\S+sig=\S+$/.test(v))return toast('Das ist nicht die Flow-Adresse – sie beginnt mit https:// und enthält „sig=“','err');
      try{await M365.appAdresseSpeichern(v);APP_ADR=v;toast('Gespeichert');zeigeQr(r);}catch(e){toast('Speichern ging nicht: '+e.message,'err');}},'primary');
    if(!$('dlgQr').open)$('dlgQr').showModal();setTimeout(()=>$('qrAdr').focus(),50);return;}
  const link=appLink(r),q=qrcode(0,'L');q.addData(link);q.make();
  $('qrInhalt').innerHTML=`<div class="qrbild">${q.createSvgTag({cellSize:4,margin:2,scalable:true})}</div>
    <ol class="small"><li>${esc(r.name)} öffnet am Handy die <b>Kamera</b> und hält sie auf den Code.</li><li>Auf den Link tippen – die App öffnet sich und ist fertig eingerichtet.</li><li>Im Browser-Menü <b>„Zum Startbildschirm hinzufügen“</b>, dann ist sie wie eine normale App da.</li></ol>`;
  const text=`Hallo ${r.name}, hier ist deine App für die Bau-Tagesberichte. Einmal antippen, dann im Menü „Zum Startbildschirm hinzufügen“:\n${link}`;
  knopf('Per WhatsApp senden',()=>window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank'));
  knopf('Hier am PC öffnen',()=>window.open(link,'_blank'));
  knopf('Link kopieren',async()=>{try{await navigator.clipboard.writeText(link);toast('Link kopiert');}catch(e){toast('Kopieren ging nicht','err');}});
  knopf('Schließen',()=>$('dlgQr').close(),'primary');
  if(!$('dlgQr').open)$('dlgQr').showModal();
}
$('rTab').addEventListener('click',e=>{const t=e.target.closest('[data-qr]');if(t)zeigeQr(res(t.dataset.qr));});
$('rNeu').onclick=()=>{let id;do{id='r'+Math.random().toString(36).slice(2,6);}while(res(id));D.ressourcen.push({id,name:'Neu',typ:'eigen',gewerk:'alle',mann:1});commit();};

/* ---------- Rahmen ---------- */
function zeige(v){state.view=v;document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.view===v));
  document.querySelectorAll('.view').forEach(s=>s.hidden=s.id!=='v-'+v);render();}
$('tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b)zeige(b.dataset.view);});
function render(){
  const m=$('modus'),txt={m365:'SharePoint · '+(M365.konto?M365.konto.name:''),server:'Claude-PC verbunden',aus:'nicht verbunden – nur ansehen',muster:'Musterdaten – Vorführung'};
  m.textContent=txt[Store.mode];m.className='modus'+(Store.mode==='m365'||Store.mode==='server'?' ok':Store.mode==='aus'?' err':'');
  ({woche:renderWoche,projekte:renderProjekte,wartung:renderWartung,service:renderService,trupps:renderTrupps})[state.view]();
}
(async()=>{
  D=await Store.load();render();
  // andere Büro-Rechner: alle 30 s neuen Stand holen, wenn gerade nichts offen ist
  if(Store.mode==='m365'){let pds;[LISTE,APP_ADR,pds]=await Promise.all([M365.liste(),M365.appAdresse(),M365.pds()]);
    const erg=pdsAbgleich(pds);
    if(erg){commit();toast(`Wartungen aus PDS abgeglichen: ${erg.neu} neu, ${erg.akt} aktualisiert${erg.weg?`, ${erg.weg} nicht mehr in PDS`:''}`);}
    render();M365.monteure(D);}   // Monteur-Datei täglich frisch halten, auch ohne Änderung
  if(Store.mode==='server'||Store.mode==='m365')setInterval(async()=>{
    if(document.hidden||document.querySelector('dialog[open]')||document.activeElement&&document.activeElement.matches('input,select,textarea'))return;
    try{const n=await Store.neuerStand();if(n){D=n;render();}}catch(e){}
  },30000);
})();
