/* Rungaroo Offline-First Service Worker (Zero deps, Zero PII, COPPA-safe) */
const CACHE_NAME = "rungaroo-static-v1";
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/viral.js",
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/og-image.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("rungaroo-static-") && k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isNavigation = req.mode === "navigate" || url.pathname === "/" || url.pathname === "/index.html";
  const isCodeAsset = url.pathname === "/viral.js";

  if (isNavigation || isCodeAsset) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === "basic") {
            const copy = res.clone();
            const cacheKey = isNavigation ? "/" : url.pathname;
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.open(CACHE_NAME).then((cache) =>
            isNavigation
              ? cache.match("/").then((hit) => hit || cache.match("/index.html"))
              : cache.match(url.pathname),
          ),
        ),
    );
    return;
  }

  if (PRECACHE_URLS.includes(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(url.pathname).then((cached) => {
          const networkFetch = fetch(req)
            .then((res) => {
              if (res && res.ok && res.type === "basic") {
                cache.put(url.pathname, res.clone()).catch(() => {});
              }
              return res;
            })
            .catch(() => cached);
          return cached || networkFetch;
        }),
      ),
    );
  }
});
