const CACHE_NAME="dragon-squish-shell-v17";
const APP_SHELL=[
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./src/style.css",
  "./src/game.js",
  "./src/rewards.js?v=20261229-reward-refresh",
  "./src/animation.js",
  "./src/round-rules.js",
  "./src/multi-touch.js",
  "./src/score-store.js",
  "./src/best-round-store.js",
  "./src/collection-store.js",
  "./src/save-data.js",
  "./src/portrait-layer-loader.js?v=20261230-rig-fallback",
  "./src/portrait-layers.js",
  "./src/rig.js",
  "./assets/portrait-layers.json",
  "./assets/rewards/standard-1000.webp.b64?v=20261229-reward-refresh",
  "./assets/rewards/full-1500.webp.b64?v=20261229-reward-refresh",
  "./assets/银白龙姬与云灵伙伴(2).png"
];
self.addEventListener("install",event=>{
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache=>cache.addAll(APP_SHELL))
      .then(()=>self.skipWaiting())
  );
});
self.addEventListener("activate",event=>{
  event.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key))))
      .then(()=>self.clients.claim())
  );
});
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin)return;
  event.respondWith(
    caches.match(event.request).then(cached=>{
      if(cached)return cached;
      return fetch(event.request).then(response=>{
        if(response.ok&&event.request.destination!=="document"){
          const copy=response.clone();
          caches.open(CACHE_NAME).then(cache=>cache.put(event.request,copy));
        }
        return response;
      }).catch(error=>{
        // Only document navigations may fall back to the app shell.
        // Returning index.html for a failed image/script/style request
        // gives the browser the wrong content type and hides missing assets.
        if(event.request.mode==="navigate")return caches.match("./index.html");
        throw error;
      });
    })
  );
});
