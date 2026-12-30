const prefix = 'routine-os-shell-', version = prefix+'3.1.1';
const root = self.registration.scope;
const shell = ['index.html','manifest.webmanifest','icon-192.png','icon-512.png'].map(p=>new URL(p,root).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll(shell.map(url=>new Request(url,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith(prefix)&&k!==version)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);url.search='';url.hash='';
  const key=url.href===root?shell[0]:url.href;
  if(!shell.includes(key))return;
  e.respondWith((async()=>{
    const cache=await caches.open(version);
    try {
      const res=await fetch(e.request,{cache:'no-cache'});
      if(res.ok&&!res.redirected){await cache.put(key,res.clone());return res}
      return (await cache.match(key))||res;
    }catch{return (await cache.match(key))||Response.error()}
  })());
});
