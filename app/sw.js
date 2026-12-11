// Guarda o app inteiro no aparelho para funcionar sem internet.
// IMPORTANTE: aumente VERSION a cada alteração em qualquer arquivo de app/.
const VERSION = 'nutridia-v7';
const FILES = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'js/app.js',
  'js/calc.js',
  'js/store.js',
  'js/ui.js',
  'js/food-ui.js',
  'js/label.js',
  'js/screens/diary.js',
  'js/screens/foods.js',
  'js/screens/goal.js',
  'js/screens/recipes.js',
  'js/screens/settings.js',
  'data/taco.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' evita instalar uma versão antiga presa no cache HTTP.
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('nutridia-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches
      .open(VERSION)
      .then((cache) => cache.match(event.request, { ignoreSearch: true }))
      .then((cached) => cached ?? fetch(event.request)),
  );
});
