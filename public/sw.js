// Offline support. The page (index.html) is network-first, so a new release shows as soon as
// it is online; the hashed build files and icons are cache-first, as they never change.
// Bump CACHE when this file's rules change: activate deletes every other cache.
const CACHE = 'echo-v1';
const SHELL = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** The network answer, saved for next time; the saved one when offline. */
async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const saved = (await cache.match(request)) ?? (await cache.match('./'));
    if (saved) return saved;
    throw error;
  }
}

/** The saved answer, else the network's (then saved). */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const fixed = url.pathname.includes('/assets/') || url.pathname.includes('/icons/');
  event.respondWith(fixed ? cacheFirst(request) : networkFirst(request));
});
