/* VIN GO service worker - app shell works offline after first visit. Network-first so updates land at once. */
var CACHE = 'vingo-shell-v8';
var ASSETS = [
  './', './index.html', './styles.css', './v3.css', './i18n.js', './mqtt-lite.js', './boot.js', './app-v3.b64.1', './app-v3.b64.2', './app-v3.b64.3', './app-v3.b64.4', './app-v3.b64.5', './app-v3.b64.6', './app-v3.b64.7', './app-v3.b64.8', './app-v3.b64.9', './app-v3.b64.10', './app-v3.b64.11', './app-v3.b64.12', './i18n-v3.b64', './app.js', './manifest.webmanifest',
  './icons/icon-192.webp', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './icons/wordmark.png', './icons/favicon-32.png', './og-cover.jpg'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(ASSETS.map(function (u) { return c.add(u).catch(function () {}); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== location.origin) return; // broker, images, uploads go straight to the network
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var cp = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, cp); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (r) { return r || caches.match('./index.html'); });
    })
  );
});
