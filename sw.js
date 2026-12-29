const CACHE_NAME="dragon-squish-shell-v16";
const APP_SHELL=[
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./src/style.css",
  "./src/game.js",
  "./src/rewards.js",
  "./src/animation.js",
  "./src/round-rules.js",
  "./src/multi-touch.js",
  "./src/score-store.js",
  "./src/score-math.js",
  "./src/collection-store.js",
  "./src/storage-coordination.js",
  "./src/portrait-layer-loader.js",
  "./src/portrait-layers.js",
  "./src/rig.js",
  "./assets/银白龙姬与云灵伙伴(2).png"
];
self.addEventListener("install",event=>{
  event.waitUntil(
    caches.keys()
      .catch(()=>null)
      .then(existingKeys=>caches.open(CACHE_NAME)
        .then(cache=>cache.addAll(APP_SHELL))
        .catch(error=>{
          // Never remove a same-named cache that may still serve the active worker.
          if(!existingKeys||existingKeys.includes(CACHE_NAME))throw error;
          return caches.delete(CACHE_NAME).catch(()=>false).then(()=>{throw error;});
        })
      )
      .then(()=>self.skipWaiting())
  );
});
self.addEventListener("activate",event=>{
  event.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(key=>key.startsWith("dragon-squish-shell-")&&key!==CACHE_NAME).map(key=>caches.delete(key).catch(()=>false))))
      .catch(()=>undefined)
      .then(()=>self.clients.claim())
  );
});
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin)return;
  event.respondWith(
    caches.open(CACHE_NAME).then(cache=>cache.match(event.request).then(cached=>{
      if(cached)return cached;
      return fetch(event.request).then(response=>{
        if(!response.ok||event.request.destination==="document")return response;
        const copy=response.clone();
        return cache.put(event.request,copy).catch(()=>{}).then(()=>response);
      }).catch(error=>{
        // Only document navigations may fall back to this app's cached shell.
        if(event.request.mode==="navigate")return cache.match("./index.html");
        throw error;
      });
    },()=>fetch(event.request)),()=>fetch(event.request))
  );
});
