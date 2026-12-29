/*
 * Keeps the app itself on the device, so it opens quickly and also without a connection.
 *
 * It answers only for the files in SHELL.files, which the server lists when it sends this
 * file. Everything else, above all /api, goes to the server as if this did not exist: private
 * information is never kept here. Do not add anything that stores answers while in use.
 */
const { build, files } = self.SHELL;
const PREFIX = 'app-';
const CACHE = PREFIX + build;
const kept = new Set(files);

self.addEventListener('install', (event) => {
  const requests = files.map((file) => new Request(file, { cache: 'no-cache' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const old = names.filter((name) => name.startsWith(PREFIX) && name !== CACHE);
      await Promise.all(old.map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

// A new version waits until a page asks for it, so nobody loses what they are typing.
self.addEventListener('message', ({ data }) => {
  if (data === 'activate') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin || !kept.has(pathname)) return;
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(pathname))
      .then((answer) => answer ?? fetch(request)),
  );
});
