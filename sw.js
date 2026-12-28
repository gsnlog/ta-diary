const prefix='sr-diary:'+self.registration.scope+':';
const cacheName=prefix+'v13';
const dataCache='ta-timetable:'+self.registration.scope;
const files=['./','./index.html','./app.js','./style.css','./config.js','./model.js','./reports.js','./print-layout.js',
  './accounts.js','./about.html','./privacy.html','./terms.html','./info.css',
  './vendor/Helvetica.afm','./vendor/Helvetica-Bold.afm',
  './weekly.js','./form.js','./diary-store.js','./vendor/bootstrap.min.css','./vendor/bootstrap.bundle.min.js',
  './vendor/desktop-ui.css','./vendor/weekly-diary.css',
  './backup.js','./private-trains.js','./certificate.js','./timetable-sync.js','./trains.json','./timetable.csv','./manifest.webmanifest',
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
  const url=new URL(event.request.url);
  const file=url.pathname.split('/').at(-1);
  if(['trains.json','timetable.csv','timetable-version.json'].includes(file)) {
    // A version check must reach Pages, even when the installed shell is cached.
    if(url.searchParams.has('sync')||file==='timetable-version.json') return;
    event.respondWith((async()=>{
      const saved=await (await caches.open(dataCache)).match(self.registration.scope+'active-timetable');
      if(saved) {
        const bundle=await saved.json();
        return file==='trains.json'?Response.json(bundle.data):
          new Response('\uFEFF'+bundle.csv,{headers:{'Content-Type':'text/csv;charset=utf-8'}});
      }
      return await (await caches.open(cacheName)).match(event.request,{ignoreSearch:true})||fetch(event.request);
    })());
    return;
  }
  event.respondWith(caches.open(cacheName).then(async cache=>
    (await cache.match(event.request,{ignoreSearch:true}))||fetch(event.request)));
});
