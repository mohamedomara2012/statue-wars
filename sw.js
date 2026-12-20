// Statue Wars service worker: keeps the game openable offline and never lets a
// failed fetch break a launch.
const CACHE = 'statue-wars-v3';
const SHELL = [
  './',
  './index.html',
  './manifest-v2.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE);
        await cache.addAll(SHELL);
      } catch (err) {
        // A missing shell entry must not block installation.
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      } catch (err) {
        // Cache cleanup is best effort.
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (err) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res && res.ok) {
            const cache = await caches.open(CACHE);
            cache.put('./index.html', res.clone()).catch(() => {});
          }
          return res;
        } catch (err) {
          const cache = await caches.open(CACHE);
          const hit = (await cache.match('./index.html')) || (await cache.match('./'));
          return hit || new Response('', { status: 504, statusText: 'offline' });
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      try {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      } catch (err) {
        return new Response('', { status: 504, statusText: 'offline' });
      }
    })()
  );
});
