const VERSION = 'fg-v5';
const SHELL = [
  './',
  'index.html', 'auth.html', 'onboarding.html', 'record.html', 'transactions.html', 'goals.html', 'guard.html', 'result.html',
  'css/style.css', 'css/responsive.css', 'css/auth.css',
  'js/config.js', 'js/api.js', 'js/common.js', 'js/cashflow.js', 'js/engine.js', 'js/store.js', 'js/charts.js',
  'js/auth.js', 'js/onboarding.js', 'js/dashboard.js', 'js/record.js', 'js/transactions.js', 'js/goals.js', 'js/guard.js', 'js/result.js',
  'img/icon.svg', 'img/icon-192.png', 'img/icon-512.png', 'img/sample-cart.svg', 'img/og.jpg',
  'manifest.webmanifest',
];
const FONTS = 'fg-fonts';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== FONTS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
      const open = all.find((c) => c.url.startsWith(self.registration.scope));
      return open ? open.focus().then((c) => c.navigate(url)) : self.clients.openWindow(url);
    })
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.open(FONTS).then(async (c) => {
        const hit = await c.match(req);
        const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match('index.html');
        return Response.error();
      })
  );
});
