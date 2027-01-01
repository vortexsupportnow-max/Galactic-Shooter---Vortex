// Service worker: makes the game installable, loads it faster and lets the
// installed app start without a connection.
// - /api/* is never touched (live data, per user).
// - The page: network first, so a new deploy shows up at once; the cached
//   copy is used only when the network is down.
// - /v/<version>/app.js|css (the joined scripts and styles, see lib/assets.js):
//   cache first. A new deploy has a new version, so they never go stale; old
//   versions are dropped once a newer one is cached.
// - Fonts and icons never change: cache first.
// On install the page and the files it needs are cached right away, so the
// app works offline from the second start even if the first visit was short.
// Bump VERSION to drop old caches.
const VERSION = 'v7';
const CACHE = `lunar-mission-${VERSION}`;
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/fonts/sofia-sans-xc-latin.woff2', '/fonts/b612-regular-latin.woff2'];
const VERSIONED = /^\/v\/([\w-]+)\//;

async function precache() {
  const c = await caches.open(CACHE);
  await c.addAll(SHELL);
  // the page names the current app.js/app.css: cache them too
  const page = await c.match('/');
  if (!page) return;
  const html = await page.clone().text();
  const files = [...new Set(html.match(/\/v\/[\w-]+\/app\.(?:js|css)/g) || [])];
  if (files.length) await c.addAll(files);
}

self.addEventListener('install', e => {
  e.waitUntil(precache().catch(() => {}).then(() => self.skipWaiting()));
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

// Keeps only the newest version of the joined files.
async function dropOtherVersions(c, keep) {
  for (const k of await c.keys()) {
    const m = new URL(k.url).pathname.match(VERSIONED);
    if (m && m[1] !== keep) await c.delete(k);
  }
}

function cacheFirst(req, version) {
  return caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then(async c => {
        await c.put(req, copy);
        if (version) await dropOtherVersions(c, version);
      });
    }
    return res;
  }));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  const v = url.pathname.match(VERSIONED);
  if (v) { e.respondWith(cacheFirst(req, v[1])); return; }
  if (url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/icons/')) { e.respondWith(cacheFirst(req)); return; }
  if (req.mode === 'navigate' || /\.(js|css|webmanifest|html)$/.test(url.pathname)) e.respondWith(networkFirst(req));
});
