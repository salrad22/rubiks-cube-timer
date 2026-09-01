/* Cubed service worker — offline-first app shell + CDN module caching */
const VERSION = 'cubed-v1';
const SHELL = [
  './',
  './index.html',
  './style.css',
  './js/cube.js',
  './js/timer.js',
  './js/main.js',
  './js/model.js',
  './js/solver.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-192.png',
  './icons/maskable-512.png',
  // Three.js from CDN (for offline use)
  'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/geometries/RoundedBoxGeometry.js',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // best-effort: addAll fails entirely if one request fails, so add individually
    await Promise.all(SHELL.map(async url => {
      try { await cache.add(url); } catch (_) { /* ignore individual failures */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // navigations -> serve cached index.html (offline fallback)
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const net = await fetch(req);
        const cache = await caches.open(VERSION);
        cache.put('./index.html', net.clone());
        return net;
      } catch (_) {
        return (await caches.match('./index.html')) || (await caches.match('./'));
      }
    })());
    return;
  }

  // everything else (assets, modules) -> cache-first, then network + cache
  e.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) return cached;
    try {
      const net = await fetch(req);
      // only cache successful same-origin or CORS-ok responses
      if (net && (net.ok || net.type === 'opaque')) {
        const cache = await caches.open(VERSION);
        try { cache.put(req, net.clone()); } catch (_) {}
      }
      return net;
    } catch (_) {
      // last resort for module imports: nothing to serve
      return Response.error();
    }
  })());
});
