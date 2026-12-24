// Only public trip definitions and the shell are cached, never admin or room data.
const CACHE='nord-trip-shell-v24';
const INSTALL_ASSETS=['/manifest.webmanifest','/icons/nord-192.png','/icons/nord-512.png','/icons/nord-maskable.png','/icons/apple-touch-icon.png','/icons/favicon.png'];
function configKey(u){if(u.pathname!=='/api/config')return null;const slug=u.searchParams.get('trip')||'';return !slug?'/api/config':/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)?'/api/config?trip='+slug:null}
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/',...INSTALL_ASSETS])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nord-trip-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{
 if(event.data?.type!=='cache-trip'||typeof event.data.path!=='string')return;
 const u=new URL(event.data.path,self.location.origin),key=u.origin===self.location.origin?configKey(u):null;
 if(key)event.waitUntil(caches.open(CACHE).then(c=>c.add(key)).catch(()=>{}));
});
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url);
 if(event.request.method!=='GET'||u.origin!==self.location.origin)return;
 const config=configKey(u),navigate=event.request.mode==='navigate'&&!u.pathname.startsWith('/api/');
 if(INSTALL_ASSETS.includes(u.pathname)){event.respondWith(caches.open(CACHE).then(async c=>await c.match(event.request)||fetch(event.request)));return;}
 if(!navigate&&!config)return;
 const key=config||'/';
 event.respondWith(fetch(event.request).then(res=>{
  if(res.ok&&(config||u.pathname==='/')){const copy=res.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(key,copy)));}
  return res;
 }).catch(async()=>await caches.match(key)||Response.error()));
});
