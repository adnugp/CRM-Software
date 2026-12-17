// ProjectDesk service worker: makes the app installable and shows a friendly
// page when there's no connection. It caches nothing but that page, so every
// deploy reaches phones straight away and no CRM data is kept on the device.
const CACHE = 'projectdesk-offline-v2';
const OFFLINE = ['/offline.html'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(OFFLINE)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  // Only page loads; everything else (data, files, scripts) goes straight to the network.
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(() => caches.match('/offline.html')));
});
