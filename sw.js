/* نَمَا — offline support for the installed app.
   The app shell is cached on install. The page (navigation) is network-first with an
   offline fallback; other own files are served from cache and refreshed in the
   background; fonts are cached as they load. Bump VERSION when files change. */
const VERSION = 'nama-v13';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/util.js', 'js/store.js', 'js/moon.js', 'js/data/who-growth.js', 'js/demo.js', 'js/growth.js', 'js/log.js',
  'js/data/norms.js', 'js/insights.js', 'js/data/expect.js', 'js/expect.js', 'js/data/vaccines-bh.js',
  'js/health.js', 'js/journal.js', 'js/extras.js', 'js/home.js', 'js/app.js',
  'fonts/alexandria-arabic-wght-normal.woff2', 'fonts/alexandria-latin-wght-normal.woff2', 'fonts/digits.woff2',
  'icons/icon-192.png', 'icons/favicon-64.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!own && !font) return;
  // The page itself: always try the network first so updates (and install-time settings
  // such as the iPhone status bar) are never stuck behind an old cached copy.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put('index.html', copy)); }
      return res;
    }).catch(() => caches.open(VERSION).then((c) => c.match('index.html'))));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const hit = await cache.match(req, { ignoreSearch: own });
    const net = fetch(req).then((res) => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net;
    if (res) return res;
    if (req.mode === 'navigate') return cache.match('index.html');
    return new Response('', { status: 504 });
  }));
});
