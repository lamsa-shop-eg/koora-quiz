/* هاتريك — offline cache */
const CACHE = 'hattrick-v13';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-512-maskable.png',
  './assets/css/fonts.css?v=12',
  './assets/css/style.css?v=12',
  './assets/js/questions.js?v=12',
  './assets/js/app.js?v=12',
  './assets/js/modes-data.js?v=12',
  './assets/js/modes.js?v=12',
  './assets/js/vendor/firebase-app-compat.js?v=12',
  './assets/js/vendor/firebase-database-compat.js?v=12',
  './assets/js/vendor/firebase-auth-compat.js?v=12',
  './assets/js/firebase-config.js?v=12',
  './assets/js/room.js?v=13',
  './assets/fonts/cairo-arabic.woff2',
  './assets/fonts/cairo-latin.woff2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  // صفحات HTML: من الشبكة الأول (عشان أي تحديث يبان فورًا)، ولو مفيش نت من الكاش
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // الملفات الثابتة: من الكاش الأول (أوفلاين)
  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
