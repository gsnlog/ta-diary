const prefix='sr-diary:'+self.registration.scope+':';
const cacheName=prefix+'v8';
const files=['./','./index.html','./app.js','./style.css','./config.js','./model.js','./reports.js','./print-layout.js',
  './vendor/Helvetica.afm','./vendor/Helvetica-Bold.afm',
  './weekly.js','./form.js','./diary-store.js','./vendor/bootstrap.min.css','./vendor/bootstrap.bundle.min.js',
  './vendor/desktop-ui.css','./vendor/weekly-diary.css',
  './backup.js','./certificate.js','./trains.json','./timetable.csv','./manifest.webmanifest',
  './icons/icon-192.png','./icons/icon-180.png','./icons/icon-512.png','./icons/maskable.png',
  './vendor/icons.css','./vendor/bootstrap-icons.woff2','./vendor/exceljs.min.js',
  './vendor/pdfmake.min.js','./vendor/Carlito-Regular.ttf','./vendor/Carlito-Bold.ttf',
  './vendor/NotoSansDevanagari-Regular.ttf','./vendor/NotoSansDevanagari-Bold.ttf'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files.map(f=>new Request(f,{cache:'reload'})))));
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys()) if(name.startsWith(prefix)&&name!==cacheName) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||!event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(cacheName).then(async cache=>
    (await cache.match(event.request,{ignoreSearch:true}))||fetch(event.request)));
});
