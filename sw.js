// Offline support for the installed game. The whole game is one HTML file, so the cache is tiny.
// BUILD is replaced with a hash of the built game by scripts/copy-build.mjs, so every new build updates players.
const BUILD = 'd823518af0e5';
const CACHE = `shape-wars-${BUILD}`;
const FILES = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable-512.png', './icons/apple-touch-icon-180.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting(); // a game has no half-filled forms: take over at once; the page reloads on the next launch
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('shape-wars-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Pages: ask the server for the latest game (a cheap check when nothing changed), but never wait more than 2.5 s;
// otherwise play the saved copy. A slow response still finishes in the background, so the next launch is current.
// Only good responses are saved, so a server error page can never replace the offline game.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    const fresh = fetch(req, { cache: 'no-cache' }).then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put('./index.html', copy));
      return res;
    });
    event.respondWith(Promise.race([fresh, new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), 2500))])
      .catch(() => caches.match('./index.html').then(hit => hit || fresh)));
    return;
  }
  event.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
