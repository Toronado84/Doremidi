// SECOND EAR service worker. Generated at build time by vite.config.ts:
// the two placeholders below are replaced with a content hash and the built file list.
//
// - Install fetches every file with cache:'reload', bypassing the HTTP cache.
//   (GitHub Pages sends max-age=600; without this a new worker could precache
//   the OLD index.html, whose hashed scripts no longer exist: a black screen.)
// - The page itself is network-first, so a new deploy is picked up at once;
//   offline it falls back to the cached copy.
// - Hashed assets are cache-first.
const VERSION = "713081904fe5";
const PRECACHE = [
 "./",
 "./.nojekyll",
 "./assets/formats-K1GTOqrZ.js",
 "./assets/index-CsFOcSX0.css",
 "./assets/index-DKLjpR1A.js",
 "./assets/inter-B-_oQOMI.woff2",
 "./assets/jetbrains-mono-500-BWZEU5yA.woff2",
 "./assets/space-grotesk-600-DjKNqYRj.woff2",
 "./icon-192.png",
 "./icon-512.png",
 "./icon-maskable-512.png",
 "./icon.svg",
 "./index.html",
 "./manifest.webmanifest"
];
const CACHE = `second-ear-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(PRECACHE.map((url) =>
        fetch(new Request(url, { cache: 'reload' })).then((r) => {
          if (!r.ok) throw new Error(`${url}: ${r.status}`);
          return c.put(url, r);
        }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('second-ear-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((r) => (r.ok ? r : caches.match('./index.html').then((c) => c || r)))
        .catch(() => caches.match('./index.html')),
    );
    return;
  }
  event.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req)));
});
