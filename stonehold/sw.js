/* Stonehold offline cache.
   Bump CACHE when shipping new files so activate drops the old cache.
   Network-first: a live server always wins, and the cache is only a fallback. */
const CACHE = "stonehold-v4";
const ASSETS = [
  "./",
  "./index.html",
  "./css/game.css",
  "./js/main.js",
  "./js/ui.js",
  "./js/sim.js",
  "./js/data.js",
  "./js/util.js",
  "./js/economy.js",
  "./js/battle.js",
  "./js/battleSim.js",
  "./js/battleView.js",
  "./js/heroes.js",
  "./js/crafting.js",
  "./js/dragon.js",
  "./js/world.js",
  "./js/campaign.js",
  "./js/save.js",
  "./manifest.json",
  "./favicon.ico",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(ASSETS.map(async (url) => {
      try {
        const response = await fetch(url);
        if (response.ok) await cache.put(url, response);
      } catch {
        /* missing optional file should not break install */
      }
    }));
    await self.skipWaiting();
  })());
});

function inStoneholdScope(url) {
  const scopePath = new URL(self.registration.scope).pathname;
  return url.origin === self.location.origin && url.pathname.startsWith(scopePath);
}

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith("stonehold-") && key !== CACHE)
        .map((key) => caches.delete(key)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Never touch pages outside this folder, including a sibling or parent app.
  if (!inStoneholdScope(url)) return;
  event.respondWith((async () => {
    try {
      const fresh = await fetch(request);
      if (fresh.ok) {
        const cache = await caches.open(CACHE);
        cache.put(request, fresh.clone());
      }
      return fresh;
    } catch {
      const cached = await caches.match(request);
      if (cached) return cached;
      return caches.match("./index.html");
    }
  })());
});
