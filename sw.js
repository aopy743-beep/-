const CACHE_NAME = 'saree-taxi-v11';
const PRECACHE = ['./', './index.html', './manifest.json', './taxi-fast-icon-192.png', './taxi-fast-icon-512.png'];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(PRECACHE)));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates arrive), cache as offline fallback. Firestore/API calls are not cached.
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(CACHE_NAME).then(x => x.put(r, c)); return res; }).catch(() => caches.match(r)));
});
