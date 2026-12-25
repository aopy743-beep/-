const CACHE_NAME = 'saree-taxi-v38';
const PRECACHE = ['./', './index.html', './manifest.json', './taxi-fast-icon-192.png', './taxi-fast-icon-512.png'];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(PRECACHE)));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('saree-taxi-') && k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates arrive), cache as offline fallback. Firestore/API calls are not cached.
// حفظ بلاطات الخارطة على الهاتف: تظهر فوراً عند الرجوع لنفس المنطقة
const MAP_CACHE = 'saree-map-v1', MAP_HOSTS = ['maps.geoapify.com', 'tiles.openfreemap.org'];
let mapPuts = 0;
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || !MAP_HOSTS.includes(u.hostname)) return;
  const fixed = /\.(png|pbf)$/.test(u.pathname); // البلاطات والخطوط لا تتغير، أما ملفات الإعداد فتُحدَّث بالخلفية
  e.respondWith(caches.open(MAP_CACHE).then(c => c.match(r).then(hit => {
    if (hit && fixed) return hit;
    const net = fetch(r).then(res => {
      if (res.ok) {
        c.put(r, res.clone()).catch(() => {});
        if (++mapPuts % 100 === 0) c.keys().then(k => k.slice(0, Math.max(0, k.length - 900)).forEach(x => c.delete(x)));
      }
      return res;
    });
    if (!hit) return net;
    e.waitUntil(net.catch(() => {}));
    return hit;
  })));
});

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  // 'no-cache': نتأكد من السيرفر في كل مرة حتى لا تبقى نسخة قديمة بعد التحديث
  e.respondWith(fetch(r.url, { cache: 'no-cache' }).then(res => {
    // نحفظ الملفات السليمة فقط (لا نحفظ صفحات الخطأ 404)
    if (res.ok && !res.redirected) { const c = res.clone(); caches.open(CACHE_NAME).then(x => x.put(r, c)); }
    return res;
  }).catch(() => caches.match(r).then(m => m || caches.match(r, { ignoreSearch: true }))));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./');
  }));
});
