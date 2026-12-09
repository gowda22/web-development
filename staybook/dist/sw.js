const CACHE="staybook-assets-v3";
const assets=["./","./index.html","./style.css","./app.mjs","./ledger.mjs","./rent.mjs","./icons.mjs","./property.svg","./manifest.webmanifest","./icon-192.png","./icon-512.png"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("staybook-assets-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
 event.respondWith(fetch(event.request).catch(async()=>{const c=await caches.open(CACHE);return (await c.match(event.request))||(event.request.mode==="navigate"&&await c.match("./index.html"))||Response.error()}));
});
