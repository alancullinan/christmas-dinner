/* On release: bump this AND the ?v= strings in index.html. A test checks they agree. */
const CACHE_NAME = 'christmas-dinner-15';
const V = CACHE_NAME.split('-').pop();
const SHELL = ['./', './index.html', './styles.css?v=' + V, './schedule.js?v=' + V, './app.js?v=' + V,
  './manifest.webmanifest', './chef2.webp', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('christmas-dinner-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Pages: network first, but give up after 3 seconds so weak Wi-Fi cannot block a launch.
async function page(request) {
  const cached = await caches.match('./index.html');
  const network = fetch(request.url, { cache: 'no-cache' }).then(async (res) => {
    if (res.ok) await (await caches.open(CACHE_NAME)).put('./index.html', res.clone());
    return res.ok || !cached ? res : cached;
  });
  if (!cached) return network;
  return Promise.race([network.catch(() => cached), new Promise((r) => setTimeout(() => r(cached), 3000))]);
}
// Assets: exact URL match including ?v=, so a new version is always fetched.
async function asset(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) (await caches.open(CACHE_NAME)).put(request, res.clone());
  return res;
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(e.request.mode === 'navigate' ? page(e.request) : asset(e.request));
});
