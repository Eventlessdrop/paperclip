const CACHE_NAME = "paperclip-v3";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Delete ALL caches (not just old names) to guarantee a clean slate
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests, API calls, and WebSocket upgrades
  if (request.method !== "GET" || url.pathname.startsWith("/api")) {
    return;
  }

  // Never cache Vite-hashed assets (/assets/*-HASH.js) -- they are immutable
  // and the filename changes on every build, so caching them wastes storage.
  const isHashedAsset = url.pathname.startsWith("/assets/");

  // Network-first for everything -- cache is only an offline fallback
  event.respondWith(
    fetch(request)
      .then((response) => {
        // Only cache navigations (index.html) for offline fallback.
        // Hashed assets do not need caching -- the filename IS the cache key.
        if (response.ok && url.origin === self.location.origin && !isHashedAsset) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => {
        if (request.mode === "navigate") {
          return caches.match("/") || new Response("Offline", { status: 503 });
        }
        return caches.match(request);
      })
  );
});
