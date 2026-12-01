// Service worker : l'app (entraînement, bots) reste jouable sans réseau.
const VERSION = '1v1maths-v1.0.0';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/api.js', 'js/bots.js', 'js/components.js', 'js/game.js', 'js/decide.js', 'js/i18n.js', 'js/net.js',
  'js/questions.js', 'js/router.js', 'js/screens.js', 'js/social.js', 'js/store.js', 'js/ui.js',
  'js/vendor/peerjs.min.js',
  'img/logo.webp', 'img/favicon.png', 'img/icon-192.png', 'img/icon-512.png', 'img/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // L'API n'est jamais mise en cache.
  if (url.origin === location.origin && url.pathname.startsWith('/api/')) return;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !isFont) return;

  // Pages : réseau d'abord (pour les mises à jour), cache en secours.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put('index.html', copy));
        return res;
      }).catch(() => caches.match('index.html')),
    );
    return;
  }
  // Ressources : cache d'abord, rafraîchi en arrière-plan.
  e.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || net;
    }),
  );
});
