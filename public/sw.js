const CACHE_NAME = 'sokolite-shell-v6';
const SHELL = ['/', '/manifest.json'];

// Save the home page and the same-origin files it needs (styles, scripts,
// images) so the offline shell is complete and looks right.
async function precache() {
  const cache = await caches.open(CACHE_NAME);
  let html = '';
  try {
    const res = await fetch(new Request('/', { cache: 'no-store' }));
    if (res.ok) {
      html = await res.text();
      await cache.put('/', new Response(html, { status: res.status, statusText: res.statusText, headers: res.headers }));
    }
  } catch {}

  const urls = new Set(SHELL);
  for (const match of html.matchAll(/(?:href|src)="(\/[^"#]+)"/g)) {
    const path = match[1];
    if (
      path.startsWith('/_next/static/') ||
      path.startsWith('/images/') ||
      path.startsWith('/icons/')
    ) {
      urls.add(path);
    }
  }

  await Promise.all(
    [...urls].map(async (path) => {
      try {
        const res = await fetch(new Request(path));
        if (res.ok) await cache.put(path, res);
      } catch {}
    })
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().catch(() => {}));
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

// Signed-in pages must never be stored by the Cache API on a shared device.
const PRIVATE_PREFIXES = ['/vendor', '/admin', '/buyer', '/reset-password', '/orders'];

function isPrivatePath(pathname) {
  if (PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    return true;
  }
  return /^\/s\/[^/]+\/orders(\/|$)/.test(pathname);
}

function canCache(res) {
  if (!res || res.status !== 200) return false;
  const cacheControl = (res.headers.get('cache-control') || '').toLowerCase();
  return !cacheControl.includes('no-store') && !cacheControl.includes('private');
}

// Always try the network first so a new deploy shows up on the next load.
// Fall back to the cached copy when the network fails (offline) or when the
// network no longer has a file that the cached page still asks for.
async function networkFirst(req, fallbackKey) {
  let res;
  try {
    res = await fetch(req);
  } catch {
    return (await caches.match(fallbackKey ?? req)) || Response.error();
  }
  if (canCache(res)) {
    const copy = res.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
  }
  if (!res.ok && req.mode !== 'navigate') {
    const cached = await caches.match(req);
    if (cached) return cached;
  }
  return res;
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

  // Private pages go straight to the network: no cache write, no cache
  // fallback. They must not be shown offline on a shared device.
  if (isPrivatePath(url.pathname)) {
    event.respondWith(fetch(req));
    return;
  }

  // Navigations fall back to the cached home shell; other requests fall back
  // to their own cached copy.
  event.respondWith(networkFirst(req, req.mode === 'navigate' ? '/' : undefined));
});
