/* Service Worker: Cache-first, alle App-Dateien werden bei der Installation vorab gecacht.
 * Bei jeder Änderung an einer App-Datei VERSION erhöhen! */
var VERSION = 'v5';
var CACHE = 'wav2mp3-' + VERSION;
var FILES = ['./', 'index.html', 'styles.css', 'app.js', 'worker.js', 'wav.js',
  'vendor/lame.min.js', 'manifest.json', 'icons/icon.svg', 'icons/icon-180.png',
  'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
    if (hit) return hit;
    return fetch(e.request).catch(function () {
      return e.request.mode === 'navigate' ? caches.match('index.html') : Response.error();
    });
  }));
});
