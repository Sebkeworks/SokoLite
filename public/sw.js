const CACHE_NAME = 'sokolite-shell-v4';
const SHELL = ['/', '/manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

function canCache(res) {
  if (!res || res.status !== 200) return false;
  const cacheControl = (res.headers.get('cache-control') || '').toLowerCase();
  return !cacheControl.includes('no-store') && !cacheControl.includes('private');
}

// Always try the network first so a new deploy shows up on the next load.
// Fall back to the cached copy only when the network fails (offline).
async function networkFirst(req, fallbackKey) {
  try {
    const res = await fetch(req);
    if (canCache(res)) {
      const copy = res.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
    }
    return res;
  } catch {
    return (await caches.match(fallbackKey ?? req)) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API responses or authenticated requests. Some routes return
  // owner-only data for the same URL, so the Cache API must not reuse a
  // response across sessions.
  if (url.pathname.startsWith('/api/') || req.headers.has('authorization')) {
    return;
  }

  // Navigations fall back to the cached home shell; other requests fall back
  // to their own cached copy.
  event.respondWith(networkFirst(req, req.mode === 'navigate' ? '/' : undefined));
});
