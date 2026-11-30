const CACHE_NAME = 'share-pwa-v11';
const APP_SHELL = [
  '/',
  '/dashboard',
  '/css/dashboard.css',
  '/css/finder-desktop.css',
  '/css/finder-mobile.css',
  '/css/landing.css',
  '/js/landing-demo.js',
  '/js/landing-theme.js',
  '/js/dashboard.js',
  '/js/session-routing.js',
  '/js/components/explorer.js',
  '/js/components/desktop-finder.js',
  '/js/components/mobile-finder.js',
  '/js/components/media-preview.js',
  '/js/utils/format.js',
  '/offline.html',
  '/404.html',
  '/site.webmanifest',
  '/pwa.js',
  '/icons/share-icon.svg',
  '/icons/share-maskable.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/offline.html')))
    );
    return;
  }

  if (url.pathname.startsWith('/media/') || url.pathname.startsWith('/browse') || url.pathname.startsWith('/files')) {
    event.respondWith(fetch(request).catch(() => caches.match(request)));
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (!response || response.status !== 200) return response;
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        return response;
      });
    })
  );
});
