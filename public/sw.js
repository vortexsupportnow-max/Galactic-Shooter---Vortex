// Service worker: makes the game installable and loads it faster.
// - /api/* is never touched (live data, per user).
// - Pages, scripts and styles: network first, so a new deploy shows up at
//   once; the cached copy is used only when the network is down (never mixed
//   with fresh files on a slow connection).
// - Fonts and icons never change: cache first.
// Bump VERSION to drop old caches.
const VERSION = 'v1';
const CACHE = `lunar-mission-${VERSION}`;
const SHELL = ['/', '/css/style.css', '/css/fonts.css', '/manifest.webmanifest', '/icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('lunar-mission-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function networkFirst(req) {
  return fetch(req).then(res => {
    if (res.ok && res.type === 'basic') {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req.mode === 'navigate' ? '/' : req, copy));
    }
    return res;
  }).catch(() => caches.match(req.mode === 'navigate' ? '/' : req)
    .then(r => r || Response.error()));
}

function cacheFirst(req) {
  return caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/icons/')) { e.respondWith(cacheFirst(req)); return; }
  if (req.mode === 'navigate' || /\.(js|css|webmanifest|html)$/.test(url.pathname)) e.respondWith(networkFirst(req));
});
