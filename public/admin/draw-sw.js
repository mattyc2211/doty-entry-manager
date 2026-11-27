/*
 * Keeps the draw page opening when the venue connection is down.
 *
 * Scope is /admin/ only, and it is registered only by the draw page, so the
 * public site is never touched by it. It does two things:
 *   - a page load under /admin/ tries the network first and, if that fails,
 *     serves the copy of the app saved on this machine,
 *   - the app's own files under /assets/ (which never change once built) are
 *     served from the saved copy.
 * Requests to anywhere else, including the database, are left alone.
 */
const CACHE = 'doty-draw-v1';
const SHELL = '/index.html';
const NAVIGATION_TIMEOUT_MS = 6000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function save(url) {
  try {
    const response = await fetch(url, { cache: 'reload' });
    if (response.ok) await (await caches.open(CACHE)).put(url, response);
  } catch {
    // Offline or blocked. Whatever was saved before stays.
  }
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'save' && Array.isArray(event.data.urls)) {
    event.waitUntil(Promise.all(event.data.urls.map(save)));
  }
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await Promise.race([fetch(request), timeout(NAVIGATION_TIMEOUT_MS)]);
          if (response.ok) (await caches.open(CACHE)).put(SHELL, response.clone());
          return response;
        } catch (error) {
          const saved = await caches.match(SHELL);
          if (saved) return saved;
          throw error;
        }
      })(),
    );
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      (async () => {
        const saved = await caches.match(request);
        if (saved) return saved;
        const response = await fetch(request);
        if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
        return response;
      })(),
    );
  }
});
