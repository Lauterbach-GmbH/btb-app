/* Bau-Tagesbericht – Lauterbach GmbH */
{
const $=id=>document.getElementById(id);
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const deDate=iso=>{if(!iso)return'';const[y,m,d]=iso.split('-');return `${d}.${m}.${y}`};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));

/* ---------- Speicher ---------- */
const DB={db:null,
  open(){return new Promise(res=>{try{const q=indexedDB.open('btb',1);
    q.onupgradeneeded=()=>q.result.createObjectStore('kv');
    q.onsuccess=()=>{this.db=q.result;res()};q.onerror=()=>res();}catch(e){res()}})},
  get(k){return new Promise(res=>{if(!this.db)return res(undefined);try{const q=this.db.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(undefined)}catch(e){res(undefined)}})},
  set(k,v){return new Promise(res=>{if(!this.db)return res();try{const t=this.db.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>res();t.onerror=()=>res()}catch(e){res()}})}
};
const ls={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

/* Daten vom Büro abholen. Nimmt der Flow kein GET an (Auslöser nur auf POST gestellt → 400/405), dasselbe per POST. */
async function holen(url){
  const r=await fetch(url,{cache:'no-store'});
  if((r.status===400||r.status===405)&&/^https:/.test(url)&&!url.startsWith(location.origin))
    return fetch(url,{method:'POST',cache:'no-store',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:'{}'});
  return r;
}
/* Einrichtungs-Link: …#setup=<base64 der Ablauf-Adresse> */
/* Mit QR-Code aus der Plantafel zusätzlich: &wer=<Trupp-Kürzel>&name=<Name> – dann ist „Ich bin“ schon gewählt.
   Die Einrichtung bleibt in der Adresse stehen: Ein Symbol auf dem Home-Bildschirm (iPhone) hat einen eigenen, leeren Speicher
   und startet mit genau dieser Adresse – so ist es gleich eingerichtet. */
(function(){const h=location.hash,g=k=>{const m=h.match(new RegExp('[#&]'+k+'=([^&]+)'));return m?decodeURIComponent(m[1]):'';};const m=g('setup');
  if(m){let api='';try{api=atob(m);}catch(e){}
    const neu=!!api&&api!==ls.get('btb-api','');if(api)ls.set('btb-api',api);
    const w=g('wer');
    if(w&&(neu||!ls.get('btb-wer',''))){if(w!==ls.get('btb-wer','')){ls.set('btb-plan',[]);}ls.set('btb-wer-name-alt',ls.get('btb-wer-name',''));ls.set('btb-wer',w);ls.set('btb-wer-name',g('name')||w);}
  }
  adresseMerken();
  // iPhone: ohne Manifest nimmt „Zum Home-Bildschirm“ die aktuelle Adresse samt Einrichtung (Android teilt den Speicher, braucht das nicht)
  if(/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)){const l=document.querySelector('link[rel=manifest]');if(l)l.remove();}
})();
function adresseMerken(){   // aktuelle Einrichtung in die Adresse schreiben (für „Zum Home-Bildschirm“)
  const api=ls.get('btb-api','');if(!api)return;const w=ls.get('btb-wer','');
  const h='#setup='+encodeURIComponent(btoa(api))+(w?'&wer='+encodeURIComponent(w)+'&name='+encodeURIComponent(ls.get('btb-wer-name','')):'');
  if(location.hash!==h)history.replaceState(null,'',location.pathname+location.search+h);
}
const API=()=>ls.get('btb-api','')||(window.BTB_CONFIG&&BTB_CONFIG.api)||'';

let settings=Object.assign({mail:'info@lauterbach-im.de',projekte:''},ls.get('btb-settings',{}));

/* Name des eingerichteten Monteurs („Ich bin“) – kommt aus der Plantafel (Trupps), bei Kolonnen/Subs nicht */
function werName(){const id=ls.get('btb-wer','');if(!id)return '';const x=ls.get('btb-ressourcen',[]).find(v=>v.id===id);
  return x&&x.typ==='kolonne'?'':ls.get('btb-wer-name','');}
function nameEintragen(alt){   // leeres Feld oder alter Monteur-Name → aktuellen Namen eintragen
  const n=werName();if(!n)return;const f=$('blName');
  if(!r.blName.trim()||(alt&&r.blName===alt)){r.blName=n;f.value=n;f.classList.remove('invalid');save();}
}
function blank(){return{id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),projekt:'',projektNr:'',datum:today(),
  ma:[{name:'',std:''},{name:'',std:''}],sonder:'nein',sonderText:'',material:[{menge:'',text:''}],fragen:'',fotos:[],
  blName:werName()||ls.get('btb-bl',''),kdName:'',sigBL:'',sigKD:''}}
let r=blank();

/* ---------- Dialoge ---------- */
function msg(text,btns=[[T('OK'),true]]){return new Promise(res=>{const d=$('dlgMsg');$('msgText').textContent=text;
  const box=$('msgBtns');box.innerHTML='';box.style.gridTemplateColumns=btns.length>1?'':'1fr';
  btns.forEach(([t,v,cls])=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.className=cls||(v===true?'primary':'ghost');b.onclick=()=>{d.close();res(v)};box.appendChild(b)});
  d.showModal();})}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());

/* ---------- Formular <-> Daten ---------- */
const simple=['datum','sonderText','fragen','blName','kdName'];
function toForm(){
  simple.forEach(k=>$(k).value=r[k]||'');
  showProjekt();
  $(r.sonder==='ja'?'sonderJa':'sonderNein').checked=true; $('sonderBox').hidden=r.sonder!=='ja';
  renderMa();renderMat();renderFotos();sigs.bl.load(r.sigBL);sigs.kd.load(r.sigKD);updateInfo();
}
function showProjekt(){$('projektTxt').textContent=r.projekt||T('Baustelle auswählen …');$('projektBtn').classList.toggle('empty',!r.projekt);}
function renderMa(){
  $('maListe').innerHTML=r.ma.map((m,i)=>`<div class="line">
    <input data-ma="${i}" data-f="name" value="${esc(m.name)}" placeholder="${T('Name {0}',i+1)}" list="namenListe" aria-label="Name Mitarbeiter ${i+1}">
    <input data-ma="${i}" data-f="std" value="${esc(m.std)}" inputmode="decimal" placeholder="${T('Std.')}" aria-label="Stunden Mitarbeiter ${i+1}">
    <button type="button" class="del" data-delma="${i}" aria-label="${T('Entfernen')}">✕</button></div>`).join('')
    +`<datalist id="namenListe">${ls.get('btb-namen',[]).map(n=>`<option value="${esc(n)}">`).join('')}</datalist>`;
  updateSum();
}
function renderMat(){
  $('matListe').innerHTML=r.material.map((m,i)=>`<div class="line mat">
    <input data-mat="${i}" data-f="menge" value="${esc(m.menge)}" placeholder="${T('Menge')}" aria-label="Menge ${i+1}">
    <input data-mat="${i}" data-f="text" value="${esc(m.text)}" placeholder="${T('Material')}" aria-label="Material ${i+1}">
    <button type="button" class="del" data-delmat="${i}" aria-label="${T('Entfernen')}">✕</button></div>`).join('');
  const n=r.material.filter(m=>m.menge||m.text).length;$('matCount').textContent=n?T('{0} Pos.',n):'';
}
function renderFotos(){
  $('fotoListe').innerHTML=r.fotos.map((f,i)=>`<div class="foto"><img src="${f.data}" alt="Foto ${i+1}">
    <input data-foto="${i}" value="${esc(f.note)}" placeholder="${T('Beschreibung (optional)')}" aria-label="Beschreibung Foto ${i+1}">
    <button type="button" class="del" data-delfoto="${i}" aria-label="${T('Foto löschen')}">✕</button></div>`).join('');
  $('fotoCount').textContent=r.fotos.length?T(r.fotos.length>1?'{0} Fotos':'{0} Foto',r.fotos.length):'';
}
function updateSum(){const s=btbStunden(r);$('sumStd').textContent=s?`${s.toLocaleString('de-DE')} ${T('Std.')}`:''}
function updateInfo(){$('draftInfo').textContent=r.projekt?`${T('Entwurf')}: ${r.projekt.slice(0,40)} · ${deDate(r.datum)}`:T('Entwurf wird automatisch gespeichert')}

document.addEventListener('input',e=>{
  const t=e.target;
  if(simple.includes(t.id)){r[t.id]=t.value;}
  else if(t.dataset.ma!=null){r.ma[t.dataset.ma][t.dataset.f]=t.value;updateSum();}
  else if(t.dataset.mat!=null){r.material[t.dataset.mat][t.dataset.f]=t.value;}
  else if(t.dataset.foto!=null){r.fotos[t.dataset.foto].note=t.value;}
  else if(t.name==='sonder'){r.sonder=t.value;$('sonderBox').hidden=t.value!=='ja';}
  else return;
  t.classList.remove('invalid');save();
});
document.addEventListener('change',e=>{if(e.target.name==='sonder'){r.sonder=e.target.value;$('sonderBox').hidden=r.sonder!=='ja';save();}});
document.addEventListener('click',e=>{
  const d=e.target.dataset;
  if(d.delma!=null){r.ma.splice(+d.delma,1);if(!r.ma.length)r.ma.push({name:'',std:''});renderMa();save();}
  if(d.delmat!=null){r.material.splice(+d.delmat,1);if(!r.material.length)r.material.push({menge:'',text:''});renderMat();save();}
  if(d.delfoto!=null){msg(T('Foto wirklich löschen?'),[[T('Abbrechen'),false],[T('Löschen'),true]]).then(ok=>{if(ok){r.fotos.splice(+d.delfoto,1);renderFotos();save();}});}
});
$('addMa').onclick=()=>{r.ma.push({name:'',std:''});renderMa();$('maListe').querySelector(`[data-ma="${r.ma.length-1}"]`).focus();save();};
$('addMat').onclick=()=>{r.material.push({menge:'',text:''});renderMat();$('matListe').querySelector(`[data-mat="${r.material.length-1}"]`).focus();save();};

let saveT;
function save(){updateInfo();clearTimeout(saveT);saveT=setTimeout(()=>DB.set('draft',r),400);}

// Antwort vom Claude-PC oder vom Flow lesen. Der Flow liefert die Datei je nach Einstellung als JSON,
// als JSON-Text oder als {"$content":"<Base64>"} – alles wird hier zu einem Objekt.
async function leseJson(res){
  let d=await res.text();
  for(let i=0;i<3;i++){
    if(typeof d==='string'){const t=d.replace(/^\uFEFF/,'').trim();if(!t)return null;try{d=JSON.parse(t);continue;}catch(e){return null;}}
    if(d&&typeof d==='object'&&typeof d.$content==='string'){try{d=new TextDecoder().decode(Uint8Array.from(atob(d.$content),c=>c.charCodeAt(0)));continue;}catch(e){return null;}}
    break;
  }
  return d;
}
/* ---------- Baustellen-Auswahl ---------- */
let projekte=ls.get('btb-projekte-cache',[]);   // [{nr,name}]
async function loadProjekte(){
  const api=API();
  try{
    const url=api?api+(api.includes('?')?'&':'?')+'aktion=projekte':'projekte.json';
    const res=await holen(url);if(!res.ok)throw 0;
    const data=await leseJson(res);if(!data)throw 0;const list=(Array.isArray(data)?data:data.projekte||[]).map(p=>({nr:String(p.nr||p.Projektnummer||'').trim(),name:String(p.name||p.Projektname||p.Title||'').trim()})).filter(p=>p.nr||p.name);
    if(list.length){projekte=list;ls.set('btb-projekte-cache',list);ls.set('btb-projekte-flow',true);}else ls.set('btb-projekte-flow',false);
  }catch(e){ls.set('btb-projekte-flow',false);/* offline: letzte Liste bleibt */}
}
function allProjekte(){
  const extra=settings.projekte.split('\n').map(s=>s.trim()).filter(Boolean).map(s=>{const m=s.match(/^(\d{4})\s*[_\-–]?\s*(.*)$/);return m?{nr:m[1],name:m[2]}:{nr:'',name:s}});
  const seen=new Set(),out=[];[...projekte,...extra].forEach(p=>{const k=p.nr+'|'+p.name;if(!seen.has(k)){seen.add(k);out.push(p)}});
  return out.sort((a,b)=>b.nr.localeCompare(a.nr));
}
function renderPicker(){
  const q=$('pSuche').value.trim().toLowerCase();
  const letzte=ls.get('btb-letzte',[]);
  const list=allProjekte().filter(p=>!q||(p.nr+' '+p.name).toLowerCase().includes(q));
  const recent=q?[]:letzte.map(l=>list.find(p=>label(p)===l)||{nr:'',name:l,frei:1}).slice(0,4);
  const row=p=>`<button type="button" data-p="${esc(label(p))}" data-nr="${esc(p.nr)}">${p.nr?`<b>${esc(p.nr)}</b>`:''}<span>${esc(p.name)}</span></button>`;
  $('pListe').innerHTML=(recent.length?`<div class="grp">${T('Zuletzt')}</div>${recent.map(row).join('')}<div class="grp">${T('Alle Baustellen')}</div>`:'')
    +(list.length?list.map(row).join(''):`<p class="muted" style="padding:10px">${T('Keine Baustelle gefunden. Unten eintippen.')}</p>`);
}
const label=p=>p.nr?`${p.nr} ${p.name}`.trim():p.name;
$('projektBtn').onclick=()=>{$('pSuche').value='';$('pFrei').value='';renderPicker();$('dlgProjekt').showModal();};
$('pSuche').addEventListener('input',renderPicker);
$('pListe').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(!b)return;setProjekt(b.dataset.p,b.dataset.nr);});
$('pFreiOk').onclick=()=>{const v=$('pFrei').value.trim();if(v){const m=v.match(/^(\d{4})\b/);setProjekt(v,m?m[1]:'');}};
function setProjekt(p,nr){r.projekt=p;r.projektNr=nr||'';r.ausPlan=false;showProjekt();$('projektBtn').classList.remove('invalid');$('dlgProjekt').close();save();}

/* ---------- Fotos: max. 1400 px, JPEG ---------- */
async function addFiles(files){
  for(const file of files){
    try{
      const url=URL.createObjectURL(file);
      const img=await new Promise((ok,err)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=err;i.src=url;});
      const s=Math.min(1,1400/Math.max(img.naturalWidth,img.naturalHeight));
      const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*s);c.height=Math.round(img.naturalHeight*s);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
      r.fotos.push({data:c.toDataURL('image/jpeg',0.68),w:c.width,h:c.height,note:''});
    }catch(e){await msg(T('Ein Bild konnte nicht gelesen werden.'));}
  }
  renderFotos();save();
}
['fotoKamera','fotoGalerie'].forEach(id=>$(id).addEventListener('change',e=>{addFiles([...e.target.files]);e.target.value='';}));

/* ---------- Diktieren ---------- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
let rec=null,micTarget=null,micText='';
const UNITS={meter:'m',metern:'m',m:'m','stück':'Stk',stk:'Stk',st:'Stk',stueck:'Stk',mal:'Stk',x:'Stk',kilo:'kg',kilogramm:'kg',kg:'kg',liter:'l',l:'l',rolle:'Rolle',rollen:'Rollen',paket:'Paket',pakete:'Pakete',karton:'Karton',kartons:'Kartons',sack:'Sack','säcke':'Säcke',dose:'Dose',dosen:'Dosen',kartusche:'Kartusche',kartuschen:'Kartuschen',quadratmeter:'m²',metr:'m','metrów':'m',metry:'m',metra:'m',sztuk:'Stk',sztuki:'Stk',sztuka:'Stk',szt:'Stk',kilogram:'kg',kilogramów:'kg',litr:'l',litrów:'l',rolka:'Rolle',rolki:'Rollen',worek:'Sack',worki:'Säcke',opakowanie:'Paket'};
const WORDS={ein:1,eine:1,einen:1,eins:1,zwei:2,drei:3,vier:4,'fünf':5,sechs:6,sieben:7,acht:8,neun:9,zehn:10,elf:11,'zwölf':12,zwanzig:20,'dreißig':30,fünfzig:50,hundert:100,jeden:1,jedna:1,dwa:2,dwie:2,trzy:3,cztery:4,'pięć':5,'sześć':6,siedem:7,osiem:8,'dziewięć':9,'dziesięć':10,'dwanaście':12,'dwadzieścia':20};
function parseMat(t){
  t=t.trim().replace(/\s+/g,' ');
  const m=t.match(/^(\d+(?:[.,]\d+)?|\p{L}+)\s+([\p{L}²]+)?\.?\s*(.*)$/iu);
  if(m){let n=m[1].toLowerCase();if(WORDS[n])n=String(WORDS[n]);
    if(/^\d/.test(n)){const u=m[2]&&UNITS[m[2].toLowerCase()];
      if(u)return{menge:`${n} ${u}`,text:cap(m[3])};
      return{menge:n,text:cap(((m[2]||'')+' '+m[3]).trim())};}}
  return{menge:'',text:cap(t)};
}
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
function startMic(target,btn){
  if(!SR){msg(T('Diktieren geht in diesem Browser nicht.\n\nTipp: Auf der Tastatur ist ein Mikrofon-Symbol – damit kann man in jedes Feld sprechen.'));return;}
  micTarget=target;micText='';$('micLive').textContent='';
  rec=new SR();rec.lang={pl:'pl-PL',sk:'sk-SK'}[btbLang()]||'de-DE';rec.interimResults=true;rec.continuous=true;
  let finals=[];
  rec.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal)finals.push(t.trim());else interim+=t;}
    $('micLive').textContent=[...finals,interim].join(target==='material'?'\n':' ');};
  rec.onerror=ev=>{if(ev.error==='not-allowed')msg(T('Bitte das Mikrofon für diese App erlauben.'));};
  rec.onend=()=>{$('dlgMic').close();apply(finals);rec=null;};
  try{rec.start();$('dlgMic').showModal();}catch(e){msg(T('Diktieren konnte nicht starten.'));}
  function apply(list){
    if(!list.length)return;
    if(target==='material'){
      r.material=r.material.filter(m=>m.menge||m.text);
      list.flatMap(s=>s.split(/\s+(?:und dann|nächste position|neue zeile|następna pozycja|nowy wiersz)\s+/i)).forEach(s=>s.trim()&&r.material.push(parseMat(s)));
      if(!r.material.length)r.material.push({menge:'',text:''});renderMat();
    }else{const el=$(target);const add=cap(list.join(' '));el.value=(el.value?el.value.replace(/\s*$/,' '):'')+add;r[target]=el.value;}
    save();
  }
}
$('micStop').onclick=()=>{try{rec&&rec.stop();}catch(e){$('dlgMic').close();}};
document.querySelectorAll('[data-mic]').forEach(b=>b.addEventListener('click',()=>startMic(b.dataset.mic,b)));

/* ---------- Unterschriftenfelder ---------- */
function Pad(el){
  const c=el.querySelector('canvas'),ctx=c.getContext('2d');let drawing=false,dirty=false,last=null,key=el.dataset.sig;
  function size(){const img=dirty?c.toDataURL():null;const dpr=window.devicePixelRatio||1;const b=c.getBoundingClientRect();
    c.width=Math.max(1,b.width*dpr);c.height=Math.max(1,b.height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.lineWidth=2.4;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#14244a';ctx.fillStyle='#14244a';if(img)paint(img);}
  function paint(src){const i=new Image();i.onload=()=>{const b=c.getBoundingClientRect();ctx.drawImage(i,0,0,b.width,b.height)};i.src=src;}
  const pos=e=>{const b=c.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top]};
  c.addEventListener('pointerdown',e=>{e.preventDefault();c.setPointerCapture(e.pointerId);drawing=true;last=pos(e);ctx.beginPath();ctx.arc(last[0],last[1],1.1,0,7);ctx.fill();});
  c.addEventListener('pointermove',e=>{if(!drawing)return;const p=pos(e);ctx.beginPath();ctx.moveTo(...last);ctx.lineTo(...p);ctx.stroke();last=p;dirty=true;el.classList.add('has');});
  const end=()=>{if(!drawing)return;drawing=false;dirty=true;el.classList.add('has');
    const o=document.createElement('canvas');o.width=c.width;o.height=c.height;const x=o.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,o.width,o.height);x.drawImage(c,0,0);
    r[key==='bl'?'sigBL':'sigKD']=o.toDataURL('image/png');save();};
  c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);c.addEventListener('pointerleave',end);
  el.querySelector('.sig-clr').onclick=()=>{clear();r[key==='bl'?'sigBL':'sigKD']='';save();};
  function clear(){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,c.width,c.height);ctx.restore();dirty=false;el.classList.remove('has');}
  new ResizeObserver(size).observe(c);
  return{load(src){clear();if(src){dirty=true;el.classList.add('has');paint(src);}}};
}
const sigs={};document.querySelectorAll('.sig').forEach(el=>sigs[el.dataset.sig]=Pad(el));

/* ---------- Prüfen, PDF ---------- */
function check(){
  const miss=[];
  if(!r.projekt.trim()){miss.push(T('Baustelle'));$('projektBtn').classList.add('invalid');}
  if(!r.datum){miss.push(T('Datum'));$('datum').classList.add('invalid');}
  if(!r.ma.some(m=>m.name.trim()&&String(m.std).trim())){miss.push(T('mindestens ein Mitarbeiter mit Stunden'));}
  r.ma.forEach((m,i)=>{if(m.name.trim()&&!String(m.std).trim())$('maListe').querySelector(`[data-ma="${i}"][data-f="std"]`).classList.add('invalid')});
  if(r.sonder==='ja'&&!r.sonderText.trim()){miss.push(T('Beschreibung der Sonderarbeiten'));$('sonderText').classList.add('invalid');}
  if(!r.blName.trim()){miss.push(T('Name Bauleiter/Obermonteur'));$('blName').classList.add('invalid');}
  if(!r.sigBL){miss.push(T('Unterschrift Bauleiter/Obermonteur'));}
  return miss;
}
const safe=s=>String(s).replace(/[\\/:*?"<>|#%&{}~]+/g,' ').replace(/\s+/g,' ').trim();
function names(rep){
  const m=rep.projekt.trim().match(/^(\d{4})[\s_\-–]*(.*)$/);const nr=rep.projektNr||(m?m[1]:''),name=m?m[2]:rep.projekt.trim();
  const sonder=rep.sonder==='ja';
  const file=safe(`${nr?nr+'_':''}${rep.datum}_BTB_${name||'Baustelle'}_${rep.blName}${sonder?'_SONDERARBEITEN':''}`)+'.pdf';
  const subject=`${sonder?'SONDERARBEITEN – ':''}${nr?nr+' ':''}${name} – Bau-Tagesbericht ${deDate(rep.datum)} – ${rep.blName}`.trim();
  return{file,subject,nr,name};
}
let logoData='';
fetch('logo-pdf.png').then(x=>x.blob()).then(b=>new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result);f.readAsDataURL(b);})).then(d=>logoData=d).catch(()=>{});
function build(rep){
  if(!rep.erstellt){const d=new Date();rep.erstellt=`${d.toLocaleDateString('de-DE')} ${d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}`;}
  return makeBtbPdf(rep,logoData);
}
const b64=blob=>new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(String(f.result).split(',')[1]);f.readAsDataURL(blob);});

/* ---------- Automatisch senden (mit Warteschlange bei fehlendem Netz) ---------- */
async function upload(item){
  const api=API();if(!api)throw new Error('keine Adresse');
  // text/plain: der Browser fragt dann nicht vorab nach (CORS) – so klappt es mit dem Claude-PC und mit dem Power-Automate-Flow
  const res=await fetch(api,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(item)});
  if(!res.ok)throw new Error('HTTP '+res.status);
}
async function makeItem(rep){
  const blob=build(rep),n=names(rep);
  return{id:rep.id,dateiname:n.file,betreff:n.subject,projektNr:n.nr,projekt:rep.projekt,datum:rep.datum,
    obermonteur:rep.blName,stunden:btbStunden(rep),mitarbeiter:rep.ma.filter(m=>m.name).map(m=>`${m.name} (${m.std})`).join(', '),
    sonderarbeiten:rep.sonder==='ja',sonderText:rep.sonder==='ja'?rep.sonderText:'',fragen:rep.fragen,fotos:rep.fotos.length,
    wer:WER(),erstellt:new Date().toISOString(),pdf:await b64(blob)};
}
async function outbox(){return (await DB.get('outbox'))||[]}
let flushing=false;
async function flush(){
  if(flushing)return;flushing=true;
  try{
    const box=await outbox();if(!box.length||!API()){showOutbox(box.length);return;}
    const done=new Set();
    for(const it of box){try{await upload(it);await addHistory(it.rep);done.add(it.id);}catch(e){}}
    const left=(await outbox()).filter(it=>!done.has(it.id));   // inzwischen Neues nicht verlieren
    await DB.set('outbox',left);showOutbox(left.length);
  }finally{flushing=false;}
}
function showOutbox(n){const el=$('outboxInfo');el.hidden=!n;el.textContent=n?T(n>1?'{0} Berichte warten auf Netz – geht automatisch raus':'{0} Bericht wartet auf Netz – geht automatisch raus',n):'';}
addEventListener('online',flush);setInterval(flush,60000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')flush();});

async function addHistory(rep){
  const h=(await DB.get('history'))||[];const x=clone(rep);x.gesendet=new Date().toISOString();
  const i=h.findIndex(y=>y.id===x.id);if(i>=0)h.splice(i,1);h.unshift(x);await DB.set('history',h.slice(0,30));
}
function remember(rep){
  const nm=new Set(ls.get('btb-namen',[]));rep.ma.forEach(m=>m.name.trim()&&nm.add(m.name.trim()));ls.set('btb-namen',[...nm].slice(-60));
  ls.set('btb-bl',rep.blName);
  const pr=ls.get('btb-letzte',[]).filter(p=>p!==rep.projekt);pr.unshift(rep.projekt);ls.set('btb-letzte',pr.slice(0,10));
}
function status(text,cls){const s=$('sendStatus');s.hidden=!text;s.textContent=text;s.className='status '+(cls||'');}

let current=null;
async function sendReport(rep,again){
  const n=names(rep);
  $('sendTitle').textContent=again?T('Bericht erneut senden'):T('Bericht senden');
  $('sendFile').textContent=n.file;$('manualBox').hidden=true;$('dDone').hidden=true;
  status(T('Wird gesendet …'),'wait');$('dlgSend').showModal();
  remember(rep);
  if(API()){
    const item=await makeItem(rep);item.rep=rep;
    try{await upload(item);await addHistory(rep);
      status(T(rep.sonder==='ja'?'Im Büro angekommen ✓ – als Sonderarbeit gemeldet.':'Im Büro angekommen ✓'),'ok');$('sendTitle').textContent=T('Bericht gesendet');
    }catch(e){
      const box=await outbox();box.push(item);await DB.set('outbox',box);showOutbox(box.length);
      status(T('Gerade kein Netz. Der Bericht ist gespeichert und geht automatisch raus, sobald wieder Netz da ist.'),'wait');
      $('sendTitle').textContent=T('Bericht gespeichert');
    }
    $('dDone').hidden=false;$('dDone').textContent=T('Neuen Bericht anfangen');
    return;
  }
  // Ohne Ablauf-Adresse: von Hand teilen
  status('','');manual(rep);
}
function manual(rep){
  const blob=build(rep),{file,subject}=names(rep);
  if(current)URL.revokeObjectURL(current.url);
  current={blob,file,subject,url:URL.createObjectURL(blob),rep};
  $('sendFile').textContent=`${file} · ${(blob.size/1024/1024).toLocaleString('de-DE',{maximumFractionDigits:1})} MB`;
  const dl=$('dDownload');dl.href=current.url;dl.download=file;
  const body=`Hallo,\n\nanbei der Bau-Tagesbericht vom ${deDate(rep.datum)} (${rep.projekt}).\nBitte PDF „${file}“ anhängen.\n\n${rep.blName}`;
  $('dMail').href=`mailto:${encodeURIComponent(settings.mail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const canShare=!!(navigator.canShare&&navigator.canShare({files:[new File([blob],file,{type:'application/pdf'})]}));
  $('dShare').hidden=!canShare;
  $('sendHint').textContent=T('Automatisches Senden ist auf diesem Gerät noch nicht eingerichtet. Bitte {0} und in die WhatsApp-Projektgruppe oder per Mail an {1} schicken.',T(canShare?'„Teilen“':'„PDF speichern“'),settings.mail);
  $('manualBox').hidden=false;$('dDone').hidden=false;$('dDone').textContent=T('Gesendet – neuen Bericht anfangen');
}
$('dShare').onclick=async()=>{
  try{await navigator.share({files:[new File([current.blob],current.file,{type:'application/pdf'})],title:current.subject,text:current.subject});
    await addHistory(current.rep);}catch(e){if(e.name!=='AbortError')msg(T('Teilen hat nicht geklappt. Bitte „PDF speichern“ nehmen.'));}
};
$('dDownload').addEventListener('click',()=>setTimeout(()=>addHistory(current.rep),300));
$('dDone').onclick=()=>{$('dlgSend').close();newReport(true);};

$('btnSend').onclick=async()=>{
  const miss=check();
  if(miss.length){await msg(T('Bitte noch ausfüllen:')+'\n• '+miss.join('\n• '));return;}
  if(r.datum!==today()){const ok=await msg(T('Das Datum ist der {0}, nicht heute. Trotzdem so senden?',deDate(r.datum)),[[T('Datum ändern'),false],[T('So senden'),true]]);if(!ok){$('datum').focus();return;}}
  const rep=clone(r);rep.erstellt='';
  await sendReport(rep,false);
};
$('btnPreview').onclick=()=>{
  const blob=build(clone(r));const url=URL.createObjectURL(blob);
  const w=window.open(url,'_blank');if(!w){const a=document.createElement('a');a.href=url;a.download=names(r).file;a.click();}
};

/* ---------- Tagesplan vom Büro ---------- */
let plan=ls.get('btb-plan',[]);          // [{datum,art,titel,nr,name,adresse,notiz,mann,problem,kontakt}]
const WER=()=>ls.get('btb-wer','');
const apiUrl=q=>{const a=API();return a?a+(a.includes('?')?'&':'?')+q:'';};
// Büro-Daten für die Monteure: {stand, ressourcen:[{id,name,typ}], plaene:{id:[…]}} – vom Claude-PC oder aus SharePoint (Flow)
let planFehler='';
async function loadMonteure(){
  if(!API())return null;
  try{const res=await holen(apiUrl('aktion=monteure'));if(!res.ok)throw new Error('HTTP '+res.status);
    const d=await leseJson(res);if(!d||!Array.isArray(d.ressourcen))throw new Error('Antwort ohne Plan');ls.set('btb-ressourcen',d.ressourcen);planFehler='';
    if(Array.isArray(d.projekte)&&d.projekte.length&&!ls.get('btb-projekte-flow',false)){   // Baustellen aus der Plan-Datei, wenn die eigene Abfrage nichts bringt
      projekte=d.projekte.map(p=>({nr:String(p.nr||''),name:String(p.name||'')}));ls.set('btb-projekte-cache',projekte);}
    {const ich=d.ressourcen.find(v=>v.id===WER()),alt=ls.get('btb-wer-name','');   // Name in der Plantafel geändert (z. B. Nachname ergänzt) → übernehmen
      if(ich&&ich.name&&ich.name!==alt){ls.set('btb-wer-name-alt',alt);ls.set('btb-wer-name',ich.name);adresseMerken();}}ls.set('btb-plan-stand',new Date().toISOString());return d;}
  catch(e){planFehler=navigator.onLine===false?'offline':(e&&e.message)||'keine Verbindung';return null;}   /* offline: letzter Stand bleibt */
}
const tagPlus=n=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
async function loadPlan(){
  if(!API()||!WER()){renderPlan();return;}
  const d=await loadMonteure();
  if(d){const von=tagPlus(-1),bis=tagPlus(13);plan=((d.plaene||{})[WER()]||[]).filter(e=>e.datum>=von&&e.datum<=bis);ls.set('btb-plan',plan);}
  renderPlan();applyPlan();nameEintragen(ls.get('btb-wer-name-alt',''));
}
const PART={bau:'Baustelle',wartung:'Wartung',service:'Service',abw:'frei'};
function planTitel(e){return e.art==='abw'?T(e.titel):e.titel;}
function renderPlan(){
  const card=$('planCard');if(!WER()||!API()){card.hidden=true;return;}
  card.hidden=false;$('planWer').textContent=ls.get('btb-wer-name','');
  const heute=plan.filter(e=>e.datum===r.datum);
  const maps=a=>a?` <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}" target="_blank" rel="noopener">${T('Karte')}</a>`:'';
  $('planHeute').innerHTML=heute.length?heute.map(e=>`<div class="ph ${e.art==='abw'?'abw':''}"><span class="pt ${e.art}">${T(PART[e.art]||'')}</span>${esc(planTitel(e))}</div>
    ${e.adresse?`<div class="pa">${esc(e.adresse)}${maps(e.adresse)}</div>`:''}
    ${e.problem?`<div class="pa">${esc(e.problem)}</div>`:''}${e.kontakt?`<div class="pa">☎ ${esc(e.kontakt)}</div>`:''}
    ${e.notiz?`<div class="pn">${esc(e.notiz)}</div>`:''}`).join('')
    :`<p class="muted">${T('Für {0} ist nichts geplant – bitte Baustelle selbst wählen.',deDate(r.datum))}</p>`;
  const rest=plan.filter(e=>e.datum>r.datum);
  $('planMehr').hidden=!rest.length;if(!heute.length&&rest.length)$('planMehr').open=true;   // heute nichts → nächste Tage gleich zeigen
  const st=ls.get('btb-plan-stand','');
  $('planStand').textContent=planFehler?T('Plan konnte nicht abgerufen werden ({0}).',planFehler)+(st?' '+T('Letzter Stand: {0}',new Date(st).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})):''):'';
  $('planWoche').innerHTML=rest.map(e=>`<div class="pw"><b>${wtag(e.datum)}</b><span>${esc(planTitel(e))}${e.notiz?` · <i>${esc(e.notiz)}</i>`:''}</span></div>`).join('');
}
function wtag(d){const x=new Date(d+'T12:00');return `${T(['So','Mo','Di','Mi','Do','Fr','Sa'][x.getDay()])} ${deDate(d).slice(0,6)}`;}
function applyPlan(){   // leere Baustelle mit dem Plan des Tages füllen
  if(r.projekt&&!r.ausPlan)return;                 // selbst gewählte Baustelle bleibt
  const e=plan.find(x=>x.datum===r.datum&&x.art!=='abw');
  if(!e){if(r.ausPlan){r.projekt='';r.projektNr='';r.ausPlan=false;showProjekt();save();}return;}
  if(e.art==='bau'&&e.nr){r.projekt=e.name;r.projektNr=e.nr;}else{r.projekt=e.titel;r.projektNr='';}
  r.projekt=r.projektNr?`${r.projektNr} ${r.projekt}`:r.projekt;r.ausPlan=true;
  showProjekt();save();
}
async function loadWer(){
  const sel=$('sWer');let list=ls.get('btb-ressourcen',[]);
  const d=await loadMonteure();if(d)list=d.ressourcen;
  sel.innerHTML=`<option value="">${T('– bitte wählen –')}</option>`+list.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  sel.value=WER();sel.disabled=!list.length;
}
$('datum').addEventListener('change',()=>{renderPlan();applyPlan();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')loadPlan();});

/* ---------- Neuer Bericht / Kopie ---------- */
async function newReport(copy){
  if(!copy){const ok=await msg(T('Neuen, leeren Bericht anfangen? Der aktuelle Entwurf wird verworfen.'),[[T('Abbrechen'),false],[T('Neu anfangen'),true]]);if(!ok)return;}
  const old=r;r=blank();
  if(copy){r.projekt=old.projekt;r.projektNr=old.projektNr;r.blName=old.blName;r.ma=old.ma.map(m=>({name:m.name,std:m.std}));}
  toForm();save();renderPlan();applyPlan();window.scrollTo(0,0);
}
$('mNeu').onclick=()=>{$('dlgMenu').close();newReport(false);};
$('mKopie').onclick=async()=>{$('dlgMenu').close();const ok=await msg(T('Neuen Bericht mit gleicher Baustelle und gleichem Team anfangen (Datum heute, ohne Fotos und Unterschriften)?'),[[T('Abbrechen'),false],[T('Ja'),true]]);if(ok)newReport(true);};
$('btnMenu').onclick=()=>$('dlgMenu').showModal();

/* ---------- Verlauf ---------- */
$('mVerlauf').onclick=async()=>{
  $('dlgMenu').close();const h=(await DB.get('history'))||[];
  $('verlaufListe').innerHTML=h.length?h.map((x,i)=>`<div class="vl"><b>${esc(x.projekt)}${x.sonder==='ja'?' · '+T('Sonderarbeit'):''}</b>
    <span class="muted">${deDate(x.datum)} · ${esc(x.blName)} · ${btbStunden(x).toLocaleString('de-DE')} ${T('Std.')} · ${T('{0} Fotos',x.fotos.length)}</span>
    <div class="row2"><button type="button" data-vsend="${i}">${T('Erneut senden')}</button><button type="button" class="ghost" data-vcopy="${i}">${T('Als Vorlage')}</button></div></div>`).join('')
    :`<p class="muted">${T('Noch nichts gesendet.')}</p>`;
  $('dlgVerlauf').showModal();
};
$('verlaufListe').addEventListener('click',async e=>{
  const h=(await DB.get('history'))||[];const d=e.target.dataset;
  if(d.vsend!=null){$('dlgVerlauf').close();sendReport(h[+d.vsend],true);}
  if(d.vcopy!=null){$('dlgVerlauf').close();const o=h[+d.vcopy];r=blank();r.projekt=o.projekt;r.projektNr=o.projektNr||'';r.blName=o.blName;r.ma=o.ma.map(m=>({...m}));toForm();save();}
});

/* ---------- Einstellungen ---------- */
$('mSettings').onclick=()=>{$('dlgMenu').close();$('sMail').value=settings.mail;$('sProjekte').value=settings.projekte;
  $('sApiInfo').textContent=T(API()?'✓ Automatisches Senden ans Büro ist eingerichtet.':'Automatisches Senden ist noch nicht eingerichtet (Einrichtungs-Link vom Büro öffnen).');loadWer();$('dlgSettings').showModal();};
$('sSave').onclick=()=>{settings={mail:$('sMail').value.trim()||'info@lauterbach-im.de',projekte:$('sProjekte').value};ls.set('btb-settings',settings);
  const w=$('sWer');if(w.value!==WER()){ls.set('btb-wer-name-alt',ls.get('btb-wer-name',''));ls.set('btb-wer',w.value);ls.set('btb-wer-name',w.value?w.options[w.selectedIndex].text:'');adresseMerken();plan=[];ls.set('btb-plan',[]);loadPlan();}
  $('dlgSettings').close();};

/* ---------- Start ---------- */
(async()=>{
  await DB.open();
  const d=await DB.get('draft');if(d&&d.id)r=Object.assign(blank(),d);
  if(r.datum!==today()&&!r.ma.some(m=>m.name||m.std)&&!r.fotos.length)r.datum=today();
  btbApplyLang();toForm();loadProjekte();flush();renderPlan();loadPlan();
  $('langBar').onclick=e=>{const b=e.target.closest('[data-lang]');if(b)btbSetLang(b.dataset.lang);};
  addEventListener('btb-lang',()=>{renderPlan();renderMa();renderMat();renderFotos();showProjekt();updateInfo();updateSum();});
  if('serviceWorker' in navigator&&location.protocol==='https:'){
    // neue Version: beim Öffnen prüfen und dann einmal neu laden (Entwurf ist gespeichert)
    const hatte=!!navigator.serviceWorker.controller;let neu=false;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(hatte&&!neu){neu=true;clearTimeout(saveT);Promise.resolve(DB.set('draft',r)).catch(()=>{}).then(()=>location.reload());}});
    navigator.serviceWorker.register('sw.js').then(reg=>{
      document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{});});
    }).catch(()=>{});
  }
})();

/* ---------- Auf den Startbildschirm ---------- */
{
  const eigen=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const zeig=t=>{if(eigen||ls.get('btb-install-zu',0)>Date.now())return;$('installText').textContent=t;$('installCard').hidden=false;};
  let ev=null;
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();ev=e;$('installBtn').hidden=false;zeig(T('Dann öffnet sie sich wie jede andere App mit einem Tipp aufs Symbol.'));});
  $('installBtn').onclick=async()=>{if(!ev)return;ev.prompt();const x=await ev.userChoice;ev=null;if(x.outcome==='accepted')$('installCard').hidden=true;};
  $('installZu').onclick=()=>{ls.set('btb-install-zu',Date.now()+7*864e5);$('installCard').hidden=true;};
  addEventListener('appinstalled',()=>$('installCard').hidden=true);
  if(ios)zeig(T('Unten auf das Teilen-Symbol (Viereck mit Pfeil nach oben) tippen, dann „Zum Home-Bildschirm“.'));
  else setTimeout(()=>{if(!ev)zeig(T('Oben rechts auf ⋮ tippen, dann „Zum Startbildschirm hinzufügen“ oder „App installieren“.'));},2500);
}
}
