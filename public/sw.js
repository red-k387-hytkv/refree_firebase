// Bump this value whenever the atomic app-shell file set changes.
const CACHE_VERSION = 'volleyball-referee-20261129-white-mark-default-1';
const APP_SHELL = [
    './',
    './index.html',
    './styles.css?v=20261129-landscape-controls-in-gutters',
    './script.js?v=20261129-white-mark-default',
    './manifest.webmanifest',
    './img/rotation.png',
    './img/revers.png',
    './icons/app-icon.svg',
    './icons/app-icon-192.png',
    './icons/app-icon-512.png'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_VERSION)
            .then(cache => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys
                    .filter(key => key.startsWith('volleyball-referee-') && key !== CACHE_VERSION)
                    .map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') {
        return;
    }

    event.respondWith(
        caches.open(CACHE_VERSION).then(async cache => {
            const cached = await cache.match(event.request);
            if (cached) {
                return cached;
            }

            try {
                return await fetch(event.request);
            } catch (error) {
                if (event.request.mode === 'navigate') {
                    return cache.match('./index.html');
                }
                return Response.error();
            }
        })
    );
});
