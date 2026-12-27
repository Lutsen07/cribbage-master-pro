/* Landlord offline cache. Scope is this folder only. Network first, cache only when offline. */
const CACHE = "landlord-v10";
const ASSETS = [
  "./",
  "./index.html",
  "./css/game.css",
  "./css/polish.css",
  "./js/main.js",
  "./js/data.js",
  "./js/engine.js",
  "./js/tokens.js",
  "./js/landing.js",
  "./js/board-label.js",
  "./js/notices.js",
  "./js/history.js",
  "./js/audio.js",
  "./js/fx.js",
  "./js/cast.js",
  "./js/pieces.js",
  "./js/dice3d.js",
  "./manifest.webmanifest",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith("landlord-") && key !== CACHE).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const scopePath = new URL(self.registration.scope).pathname;
  if (url.origin !== self.location.origin || !url.pathname.startsWith(scopePath)) return;
  event.respondWith(
    fetch(req).then((res) => {
      if (res && res.ok && res.type === "basic") {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy));
      }
      return res;
    }).catch(() =>
      caches.open(CACHE).then((cache) =>
        cache.match(req, { ignoreSearch: true }).then((cached) => cached || new Response("offline", { status: 503 })),
      ),
    ),
  );
});
