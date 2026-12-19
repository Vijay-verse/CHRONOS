const nameOfCache="chronos-shell-offline-6";
const assets=/^\/(?:_next\/static\/|aura\/|album\/|icon(?:-\d+\.png|\.svg)|manifest\.webmanifest|roots\.webp|devanagari\.woff2)/;
async function rememberShell(response,cache) {
  if(!response.ok||!response.headers.get("Content-Type")?.includes("text/html"))return;
  const html=await response.clone().text();
  const urls=new Set();
  for(const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)){
    const url=new URL(match[1].replaceAll("&amp;","&"),location.origin);
    if(url.origin===location.origin&&assets.test(url.pathname))urls.add(url.href);
  }
  if(!urls.size)return;
  await Promise.all([...urls].map(async url=>{if(!await cache.match(url))await cache.add(url)}));
  await cache.put("/",response);
}
self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(nameOfCache);
  await rememberShell(await fetch("/",{cache:"no-store",credentials:"omit"}),cache);
  await Promise.allSettled(["/icon.svg","/manifest.webmanifest","/icon-192.png","/icon-512.png"].map(url=>cache.add(url)));
  await self.skipWaiting();
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith("chronos-shell-")&&key!==nameOfCache)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
  const req=event.request;
  const url=new URL(req.url);
  if(req.method!=="GET"||url.origin!==location.origin||req.headers.has("Authorization")||req.headers.has("rsc"))return;
  if(req.mode==="navigate"&&url.pathname==="/"){
    const fresh=fetch(req);
    event.waitUntil(fresh.then(async r=>{
      if(!url.search&&r.ok)await rememberShell(r.clone(),await caches.open(nameOfCache));
    }).catch(()=>{}));
    event.respondWith(fresh.then(async r=>r.status>=500?(await caches.match("/"))||r:r).catch(async()=>await caches.match("/")||Response.error()));
  }else if(assets.test(url.pathname)){
    event.respondWith((async()=>{
      const cache=await caches.open(nameOfCache);
      const hit=await cache.match(req);
      if(hit)return hit;
      const response=await fetch(req);
      if(response.ok)await cache.put(req,response.clone()).catch(()=>{});
      return response;
    })());
  }
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||"/",location.origin).href;
  event.waitUntil((async()=>{
    const list=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    for(const client of list){
      if(new URL(client.url).origin===location.origin&&"focus" in client){
        await client.focus();
        if("navigate" in client&&client.url!==target)await client.navigate(target).catch(()=>{});
        return;
      }
    }
    if(self.clients.openWindow)await self.clients.openWindow(target);
  })());
});