/* Keeps a copy of the app on the device so it opens without internet after the first visit.
   Live weather, place search, the map and product labels still need a connection. */
const CACHE = "ipm-233cd640c5";
const FILES = ["./","index.html","data.enc","style.css","manifest.json","icon-192.png","icon-512.png","loader.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("ipm-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
