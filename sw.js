/* Cospeld service worker: caches the app shell so it opens offline. API calls always go to the network. */
const CACHE = 'cospeld-v18-web';
const SHELL = ['./', './index.html', './app.html', './driver.html', './driver.webmanifest', './css/driver.css', './css/driver-sl.css', './js/driver-app.js', './manifest.webmanifest', './assets/icon.svg',
  './css/tokens.css', './css/ui.css', './css/shell.css', './css/apps.css', './css/forma.css', './css/canvas.css', './css/landing.css', './css/primer.css', './css/flat.css', './css/landing-brand.css', './track.html', './portal.html', './css/portal.css', './js/portal.js', './css/track.css', './js/track.js',
  './js/icons.js', './js/core.js', './js/shell.js', './js/orbit.js', './js/ledger.js', './js/vault.js', './js/atlas.js', './js/kite.js', './js/postbox.js', './js/search.js', './js/forma.js', './js/forma-doc.js', './js/forma-sheet.js', './js/forma-slides.js', './js/forma-pdf.js', './js/canvas.js', './js/tempo.js', './js/muse-engine.js', './js/muse.js', './js/muse-local.js', './js/muse-ai.js', './js/keystone.js', './js/roster.js', './js/dash.js', './js/nimbus.js', './js/counter.js', './js/tables.js', './js/landing.js'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/')) return;
  if (u.origin === location.origin) {
    e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match('./app.html'))));
  } else if (/cdnjs\.cloudflare\.com|tile\.openstreetmap\.org|fonts\.(googleapis|gstatic)\.com/.test(u.host)) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); return res; })));
  }
});
