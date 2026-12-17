/**
 * Deutsch Studio - Das Leben A1-A2
 * Service Worker (PWA Offline Support)
 * - Static assets: Stale-While-Revalidate
 * - Cloud Run API (/api/*): Network-Only (bypass cache)
 */

const CACHE_NAME = 'deutsch-studio-static-v10';
const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css?v=10',
  './data.js?v=10',
  './manifest.json',
  './icon.svg',
  './js/storage.js?v=10',
  './js/ai.js?v=10',
  './js/vocab.js?v=10',
  './js/review.js?v=10',
  './js/tables.js?v=10',
  './js/grammar.js?v=10',
  './js/practice_ai.js?v=10',
  './js/main.js?v=10'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Bypass SW caching for Cloud Run /api/* and non-GET requests
  const isApiHost =
    url.hostname.endsWith('.run.app') ||
    url.pathname.startsWith('/api/');

  if (req.method !== 'GET' || isApiHost) {
    return;
  }

  // Same-origin HTML, CSS, JS: Network-First with cache fallback so updates always stay in sync
  if (
    url.origin === self.location.origin &&
    (req.mode === 'navigate' ||
      url.pathname === '/' ||
      url.pathname.endsWith('.html') ||
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.js'))
  ) {
    event.respondWith(
      fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Same-origin static assets: Stale-While-Revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cachedResponse) => {
          const networkFetch = fetch(req)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.status === 200) {
                cache.put(req, networkResponse.clone());
              }
              return networkResponse;
            })
            .catch(() => cachedResponse);

          return cachedResponse || networkFetch;
        })
      )
    );
    return;
  }

  // External static resources (e.g., Google Fonts): Network-First with cache fallback
  event.respondWith(
    fetch(req).catch(() => caches.match(req))
  );
});
