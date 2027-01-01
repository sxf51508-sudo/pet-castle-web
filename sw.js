// PetCastle PWA Service Worker v11
// Strategy:
// - Network-First (4s timeout) for HTML/JS/CSS -> guarantees all updated files stay in sync on iPhone Safari,
//   never mixing old index.html with new app.js; instant offline fallback when signal is poor or offline.
// - Per-asset resilient caching (never fails whole install if 1 asset hiccups on mobile 4G).
const CACHE_NAME = 'pet-castle-v15';
const VER = '1.6.5';
const ASSETS = [
  './',
  './index.html',
  `./styles.css?v=${VER}`,
  `./xlsx.mini.min.js?v=${VER}`,
  `./media_db.js?v=${VER}`,
  `./petboss_import.js?v=${VER}`,
  `./door_slip.js?v=${VER}`,
  `./exporters.js?v=${VER}`,
  `./app.js?v=${VER}`,
  './manifest.webmanifest',
  './pet_castle_logo.png',
  './apple-touch-icon.png',
  './icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        ASSETS.map((url) =>
          fetch(url, { cache: 'reload' })
            .then((res) => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fetchWithTimeout(req, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    fetch(req)
      .then((res) => { clearTimeout(timer); resolve(res); })
      .catch((err) => { clearTimeout(timer); reject(err); });
  });
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  const isDocOrCode = e.request.mode === 'navigate' ||
    /\.(html|js|css)(\?.*)?$/i.test(url.pathname);

  if (isDocOrCode) {
    // Network-first with 4s timeout so updates never mix old/new files, with instant offline fallback
    e.respondWith(
      fetchWithTimeout(e.request, 4000)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(e.request)
            .then((hit) => hit || caches.match(e.request, { ignoreSearch: true }))
            .then((hit) => hit || (e.request.mode === 'navigate' ? caches.match('./index.html') : undefined))
        )
    );
    return;
  }

  // Static images/icons: cache-first with background refresh
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(e.request).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, copy));
        }
        return res;
      });
    })
  );
});
