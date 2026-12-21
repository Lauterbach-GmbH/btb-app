/* Was die Monteure in der App sehen: Liste der Trupps + Plan je Trupp (gestern bis +tage, Standard 13).
   Die App zeigt davon nur gestern bis +13 Tage – längerer Zeitraum, damit die Datei auch ohne neues Speichern ein paar Tage reicht.
   Wird von der Plantafel (Microsoft-365-Betrieb → Datei monteure.json) und vom Claude-PC (server.js) benutzt. */
(function(root){
  'use strict';
  const pad=n=>String(n).padStart(2,'0');
  const isoTag=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const plusTage=(n,heute)=>{const d=heute?new Date(heute+'T12:00:00'):new Date();d.setDate(d.getDate()+n);return isoTag(d);};
  function monteureDaten(d,opt){
    const heute=opt&&opt.heute,von=plusTage(-1,heute),bis=plusTage(opt&&opt.tage||13,heute);
    const projekte=[...(d.projekte||[]),...((opt&&opt.liste)||[])],wartungen=d.wartungen||[],service=d.service||[];
    const titel=e=>{
      if(e.art==='bau'){const p=projekte.find(x=>x.nr===e.ref);return{titel:p?`${p.nr} ${p.name}`:e.ref,nr:p?p.nr:'',name:p?p.name:'',adresse:p?p.ort:''};}
      if(e.art==='wartung'){const w=wartungen.find(x=>x.id===e.ref);return{titel:w?`Wartung ${w.kunde} – ${w.objekt}`:'Wartung',adresse:w?(w.adresse||w.ort):''};}
      if(e.art==='service'){const s=service.find(x=>x.id===e.ref);return{titel:s?`Service ${s.kunde}`:'Service',adresse:s?s.ort:'',problem:s?s.problem:'',kontakt:s?[s.kontakt,s.tel].filter(Boolean).join(' '):''};}
      return{titel:e.ref};
    };
    const plaene={};
    for(const r of d.ressourcen||[])plaene[r.id]=[];
    for(const e of (d.einsaetze||[]).filter(e=>e.datum>=von&&e.datum<=bis).sort((a,b)=>a.datum.localeCompare(b.datum)))
      if(plaene[e.res])plaene[e.res].push({datum:e.datum,art:e.art,mann:e.mann,notiz:e.notiz||'',...titel(e)});
    const gesehen=new Set(),bst=[];   // Baustellenliste für die Auswahl in der App (falls der Flow projekte.json nicht liefert)
    for(const p of projekte)if(p&&p.nr&&!gesehen.has(p.nr)){gesehen.add(p.nr);bst.push({nr:p.nr,name:p.name||''});}
    return{stand:new Date().toISOString(),projekte:bst,ressourcen:(d.ressourcen||[]).map(r=>({id:r.id,name:r.name,typ:r.typ})),plaene};
  }
  if(typeof module==='object'&&module.exports)module.exports={monteureDaten};else root.monteureDaten=monteureDaten;
})(this);
