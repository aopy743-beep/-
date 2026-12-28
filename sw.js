const CACHE_NAME = 'saree-taxi-v44';
const PRECACHE = ['./', './index.html', './manifest.json', './taxi-fast-icon-192.png', './taxi-fast-icon-512.png'];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(PRECACHE)));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('saree-taxi-') && k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates arrive), cache as offline fallback. Firestore/API calls are not cached.
// الخارطة والمكتبات من ذاكرة الهاتف أولاً، ليعمل التطبيق على الإنترنت الضعيف
const MAP_CACHE = 'saree-map-v1', LIB_CACHE = 'saree-lib-v1';
const MAP_HOSTS = ['maps.geoapify.com', 'tiles.openfreemap.org'];
const LIB_HOSTS = ['unpkg.com', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'www.gstatic.com', 'fonts.gstatic.com', 'fonts.googleapis.com'];
let mapPuts = 0;
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  const isMap = MAP_HOSTS.includes(u.hostname), isLib = LIB_HOSTS.includes(u.hostname);
  if (r.method !== 'GET' || (!isMap && !isLib)) return;
  e.stopImmediatePropagation();
  // بلاطات OpenFreeMap تتغير عناوينها أسبوعياً، فنحفظها برقمها دون تاريخ الإصدار
  const key = u.hostname === 'tiles.openfreemap.org' ? r.url.replace(/\/planet\/[^/]+\/(\d+\/\d+\/\d+\.pbf)/, '/planet/_/$1') : r.url;
  const fixed = isLib ? u.hostname !== 'fonts.googleapis.com' : /\.(png|pbf)$/.test(u.pathname);
  e.respondWith(caches.open(isMap ? MAP_CACHE : LIB_CACHE).then(c => c.match(key).then(hit => {
    const update = () => fetch(r).then(res => {
      if (res.ok || (isLib && res.type === 'opaque')) {
        c.put(key, res.clone()).catch(() => {});
        if (isMap && ++mapPuts % 100 === 0) c.keys().then(k => k.slice(0, Math.max(0, k.length - 2500)).forEach(x => c.delete(x)));
      }
      return res;
    });
    if (!hit) return update();
    if (!fixed || (hit.url && hit.url !== r.url && /\.pbf$/.test(u.pathname))) e.waitUntil(update().catch(() => {}));
    return hit;
  })));
});

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  // 'no-cache': نتأكد من السيرفر في كل مرة حتى لا تبقى نسخة قديمة بعد التحديث
  const net = fetch(r.url, { cache: 'no-cache' }).then(res => {
    // نحفظ الملفات السليمة فقط (لا نحفظ صفحات الخطأ 404)
    if (res.ok && !res.redirected) { const c = res.clone(); caches.open(CACHE_NAME).then(x => x.put(r, c)); }
    return res;
  });
  const saved = () => caches.match(r).then(m => m || caches.match(r, { ignoreSearch: true }));
  e.waitUntil(net.catch(() => {}));
  // إنترنت ضعيف: بعد ثانيتين ونصف نعرض النسخة المحفوظة ونكمل التحديث بالخلفية
  const slow = new Promise(ok => setTimeout(ok, 2500)).then(() => caches.match(r)).then(m => m || net);
  e.respondWith(Promise.race([net, slow]).catch(saved));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./');
  }));
});
