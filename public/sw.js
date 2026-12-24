/**
 * KaoYanLex Offline-First Service Worker (v2 — subpath & API safe)
 * - Supports root (`/`) AND GitHub Pages subpath (`/egeg/`)
 * - Never intercepts `/api/*` (live neural TTS & LAN sync)
 * - Stale-while-revalidate for corpus JSON (`.../data/*.json`)
 * - Cache-first for hashed Vite bundles & PNG/SVG icons
 * - Network-first with cached shell fallback for navigation requests
 */

const CACHE_VERSION = 'kaoyanlex-v2';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const DATA_CACHE = `${CACHE_VERSION}-data`;

const BASE_PATH = new URL('./', self.registration.scope).pathname;

const APP_SHELL_ASSETS = [
  BASE_PATH,
  `${BASE_PATH}index.html`,
  `${BASE_PATH}manifest.webmanifest`,
  `${BASE_PATH}icon.svg`,
  `${BASE_PATH}icon-180.png`,
  `${BASE_PATH}icon-192.png`,
  `${BASE_PATH}icon-512.png`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE && key !== DATA_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Always bypass dynamic backend APIs (neural TTS & LAN sync)
  if (url.pathname.includes('/api/')) return;

  // Corpus JSON data: stale-while-revalidate for fast offline load + silent freshness
  if (url.pathname.includes('/data/')) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response.ok) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkPromise;
      }),
    );
    return;
  }

  // Hashed static assets & icons: cache-first
  if (
    url.pathname.includes('/assets/') ||
    url.pathname.endsWith('/icon.svg') ||
    url.pathname.endsWith('/icon-180.png') ||
    url.pathname.endsWith('/icon-192.png') ||
    url.pathname.endsWith('/icon-512.png') ||
    url.pathname.endsWith('/manifest.webmanifest')
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      }),
    );
    return;
  }

  // Navigation requests: network-first with cached shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(`${BASE_PATH}index.html`, copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(STATIC_CACHE);
          return (await cache.match(`${BASE_PATH}index.html`)) || Response.error();
        }),
    );
  }
});
