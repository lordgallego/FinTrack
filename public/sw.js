const CACHE_NAME = 'gastotaka-shell-v4';
const SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/favicon.png',
  '/gastotaka-logo.png',
  '/icons/gastotaka-192.png',
  '/icons/gastotaka-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never intercept cross-origin API/auth traffic (Supabase, Google OAuth, fonts, etc.)
  if (url.origin !== self.location.origin) return;
  // Never intercept serverless API routes or OTA Android bundle downloads/manifests
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ota/')) return;
  // Never cache OAuth callback query parameters
  if (
    url.searchParams.has('code') ||
    url.searchParams.has('error') ||
    url.searchParams.has('gmail_connected') ||
    url.searchParams.has('gmail_error')
  ) {
    return;
  }

  // Network-first for HTML navigation so deploys & auth state are always fresh
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match('/') || caches.match('/index.html'))
    );
    return;
  }

  // Stale-while-revalidate for static assets (JS/CSS bundles, bank logos, icons)
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
