// Primero la red (así las actualizaciones llegan solas) y, sin conexión, la caché.
// El prefijo evita tocar las cachés de otras apps del mismo dominio.
const PREFIX='mi-promedio-';
const CACHE=PREFIX+'v10';
const FILES=['./','./index.html','./styles.css','./calculo.js','./app.js','./manifest.json',
  './icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/apple-touch-icon.png'];
const URLS=new Set(FILES.map(f=>new URL(f,self.location).href));

self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));
  await self.skipWaiting();
})()));

self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));

self.addEventListener('fetch',e=>{
  const {request}=e;
  const url=request.url.split(/[?#]/)[0];
  if(request.method!=='GET'||!url.startsWith(self.registration.scope)||!URLS.has(url))return;
  const network=fetch(url,{cache:'no-cache'}).then(async res=>{
    if(res.ok)await (await caches.open(CACHE)).put(url,res.clone());
    return res;
  });
  e.waitUntil(network.catch(()=>{}));
  e.respondWith((async()=>{
    const cached=await (await caches.open(CACHE)).match(url);
    if(!cached)return network;
    // Con señal mala no se espera más de 3 s.
    const slow=new Promise(r=>setTimeout(r,3000,cached));
    return Promise.race([network.then(res=>res.ok?res:cached,()=>cached),slow]);
  })());
});
