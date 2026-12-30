/* Caches the versioned static shell and public machine images only.
   Never caches API, auth or any other private response. */
const CACHE = 'cyber-gym-__VERSION__';
const IMAGES = 'cyber-gym-public-images';
const SHELL = __SHELL__;

self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  ),
);

self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== IMAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener('fetch', (e) => {
  const request = e.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // public machine pictures: cached so the guide keeps its images offline
  if (url.pathname.startsWith('/storage/v1/object/public/machine-images/')) {
    e.respondWith(
      caches.open(IMAGES).then((c) =>
        c.match(request).then(
          (hit) =>
            hit ||
            fetch(request).then((res) => {
              if (res.ok || res.type === 'opaque') c.put(request, res.clone());
              return res;
            }),
        ),
      ),
    );
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(() => caches.match('/index.html')));
    return;
  }
  if (!SHELL.includes(url.pathname)) return;
  e.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit || fetch(request)));
});
