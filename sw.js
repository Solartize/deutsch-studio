/**
 * Deutsch Studio - Das Leben A1-A2
 * Service Worker (PWA Offline Support)
 * - Static assets: Stale-While-Revalidate
 * - OpenRouter API & GitHub Gist API: Network-First
 */

const CACHE_NAME = 'deutsch-studio-static-v4';
const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css',
  './data.js',
  './manifest.json',
  './icon.svg',
  './js/storage.js',
  './js/ai.js',
  './js/vocab.js',
  './js/review.js',
  './js/tables.js',
  './js/grammar.js',
  './js/practice_ai.js',
  './js/main.js'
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

  // Always Network-First (or direct network) for Gemini API, OpenRouter API, GitHub Gist API, and non-GET requests
  const isApiHost =
    url.hostname.includes('generativelanguage.googleapis.com') ||
    url.hostname.includes('openrouter.ai') ||
    url.hostname.includes('api.github.com');

  if (req.method !== 'GET' || isApiHost) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req))
    );
    return;
  }

  // Same-origin HTML navigations: Network-First with cache fallback so updates appear immediately
  if (url.origin === self.location.origin && (req.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html'))) {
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
