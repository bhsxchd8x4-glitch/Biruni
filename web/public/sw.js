// Biruni PWA Service Worker — Fresh-Online + Offline-Capable Cache Strategy
const CACHE_NAME = "biruni-pwa-v10";
const SCOPE_URL = new URL(self.registration.scope);
const BASE_PATH = SCOPE_URL.pathname.endsWith("/")
  ? SCOPE_URL.pathname
  : `${SCOPE_URL.pathname}/`;
const PRECACHE_URLS = [
  BASE_PATH,
  `${BASE_PATH}index.html`,
  `${BASE_PATH}manifest.webmanifest`,
  `${BASE_PATH}favicon.svg`,
  `${BASE_PATH}data/manifest.json`,
  `${BASE_PATH}data/countries.geojson`,
  `${BASE_PATH}data/world_data.json`,
  `${BASE_PATH}data/attesters.json`,
  `${BASE_PATH}data/attestations.json`,
  `${BASE_PATH}data/policy_context.json`,
  `${BASE_PATH}data/media_context.json`,
  `${BASE_PATH}data/bridging_claims.json`,
  `${BASE_PATH}data/zk_attestations.json`,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Cache-first ONLY for Vite content-hashed immutable bundles under <base>/assets/
  if (url.pathname.startsWith(`${BASE_PATH}assets/`)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
    return;
  }

  // Network-first with offline cache fallback for HTML navigation, manifest, and /data/*
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === "navigate") {
            return caches.match(`${BASE_PATH}index.html`);
          }
          return new Response("Offline", { status: 503, statusText: "Offline" });
        }),
      ),
  );
});
