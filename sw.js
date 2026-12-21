// Offline-Betrieb: App-Dateien zwischenspeichern (Baustellen ohne Netz)
const V='btb-v11';
const FILES=['./','index.html','style.css','app.js','pdf.js','jspdf.umd.min.js','logo.png','logo-pdf.png','icon-192.png','icon-512.png','manifest.webmanifest','config.js','i18n.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))));self.clients.claim();});
// Netz zuerst (damit Updates ankommen), sonst Cache
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true})));
});
