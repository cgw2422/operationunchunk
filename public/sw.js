// Operation Unchunk service worker.
// Privacy rule: never cache pages, API responses or media — those can contain private health
// and faith data. Only immutable build assets and icons are cached, plus an offline page whose quick
// check-in writes to the on-device queue (IndexedDB) that the app syncs later.
// Bump VERSION whenever icons or brand assets change so installed apps pick up the new files.
const VERSION = "ou-static-v4";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll([OFFLINE_URL, "/offline-checkin.js", "/icons/icon-192.png", "/brand/logo-primary-240.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Immutable hashed build assets and public brand artwork: cache-first.
  if (url.pathname === "/offline-checkin.js") {
    event.respondWith(fetch(req).catch(() => caches.match(req)));
    return;
  }
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/")) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }

  // Navigations: always network; show an offline notice (never cached data) when offline.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
  }
});
