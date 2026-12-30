importScripts('./reminders.js','./notify-store.js');
const CV = 'mihrab-v48-adhkar-context';
// Tell the requesting tab which app cache actually serves its offline requests.
self.addEventListener('message',event=>{
  if(event.data==='mihrab:reading-cache')event.ports[0]?.postMessage(CV);
});
const STATIC = ['./backup.js','./adhkar.js','./adhkar.css','./ramadan-time.js','./ramadan-plan.js','./ramadan.js','./ramadan.css','./mihrab.css','./mushaf.js','./mushaf.css','./quran/pages.json','./quran/pages-v1/001.bin','./licenses/mushaf-pages.txt','./quran.js','./quran.css','./quran/uthmani.xml','./quran/search.xml','./quran/hafs.woff2','./quran/source.json','./licenses/quran-source.txt','./', './index.html', './manifest.json', './icon.svg','./icon-192.png','./icon-512.png','./reminders.js','./notify-store.js','./push-config.json','./fonts.css',"./fonts/font-0.ttf","./fonts/font-1.ttf","./fonts/font-2.ttf","./fonts/font-3.ttf","./fonts/font-4.ttf","./fonts/font-5.ttf"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CV).then(c => c.addAll(STATIC)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('mihrab-') && k !== CV).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});
async function cleanResponse(response) {
  if (!response.redirected) return response;
  return new Response(await response.blob(), {
    status: response.status, statusText: response.statusText, headers: response.headers
  });
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith('http')) return;
  const url = new URL(e.request.url);
  const appURL = new URL('./', self.registration.scope);
  // Original pages are cached independently, so application updates retain downloaded pages.
  if(url.origin===appURL.origin && url.pathname.startsWith(appURL.pathname+'quran/pages-v1/')) {
    e.respondWith((async()=>{
      const saved=e.request.cache==='reload'?null:await caches.match(e.request);
      if(saved)return saved;
      try{return await fetch(e.request);}catch(error){return Response.error();}
    })());return;
  }
  // Cache only this app's declared assets, not geocoding or prayer API responses.
  if(url.origin!==appURL.origin || !STATIC.some(asset=>new URL(asset,appURL).pathname===url.pathname))return;
  const isAppDocument = e.request.mode === 'navigate' && url.origin === appURL.origin &&
    (url.pathname === appURL.pathname || url.pathname === appURL.pathname + 'index.html');
  e.respondWith((async () => {
    const cache = await caches.open(CV);
    // Versioned Quran sources are immutable and must remain available offline.
    if (url.pathname.startsWith(appURL.pathname + 'quran/')) {
      const saved = await cache.match(e.request);
      if (saved) return saved;
    }
    try {
      const response = await cleanResponse(await fetch(e.request));
      // Cache failure must not discard a valid response; never cache error pages.
      if (response.ok || response.type === 'opaque') {
        try { await cache.put(e.request, response.clone()); } catch (error) {}
      }
      if (!response.ok && response.type !== 'opaque' && isAppDocument) {
        const saved = await cache.match('./index.html');
        if (saved) return saved;
      }
      return response;
    } catch (error) {
      const saved = await cache.match(e.request);
      if (saved) return saved;
      // HTML is only a fallback for app navigation, never for JSON, fonts or scripts.
      if (isAppDocument) return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      return Response.error();
    }
  })());
});

self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  const config=await MihrabNotify.get('config');
  if(!config?.notifications?.enabled)return;
  const now=Date.now();
  for(const reminder of MihrabReminders.events(config,now))if(reminder.at<=now&&reminder.at>now-120000)await MihrabNotify.display(self.registration,reminder);
 })());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});const existing=tabs.find(tab=>tab.url.startsWith(self.registration.scope));if(existing)return existing.focus();return self.clients.openWindow(self.registration.scope);})());
});
