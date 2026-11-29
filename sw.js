const CACHE_NAME = 'saree-taxi-v6';
const urlsToCache = [
  './',
  './index.html',
  './manifest.json',
  './taxi-fast-icon-192.png',
  './taxi-fast-icon-512.png'
];
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
  );
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => response || fetch(event.request))
  );
});
