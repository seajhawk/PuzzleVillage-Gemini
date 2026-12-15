/* Puzzle Village subpath-isolated offline service worker.
 * scripts/generate-sw.mjs fills placeholders and writes dist/pv-sw.js after `vite build`.
 * Supports both root (`/`) and GitHub Pages subpath (`/PuzzleVillage-Gemini/`) deployments
 * without colliding with sibling apps hosted on the same origin. */
const PV_VERSION = '__PV_VERSION__';
const PV_BASE = '__PV_BASE__';
const PV_PRECACHE = __PV_PRECACHE__;

const CACHE_PREFIX = 'pv-scope-app:' + encodeURIComponent(PV_BASE) + ':';
const CACHE_NAME = CACHE_PREFIX + PV_VERSION;
const SHELL = PV_BASE + 'index.html';
const BASE_NO_SLASH = PV_BASE.length > 1 ? PV_BASE.slice(0, -1) : PV_BASE;
const PRECACHE_SET = new Set(PV_PRECACHE);

function usable(res) {
  return !!res && res.ok && res.type !== 'opaque' && res.type !== 'error';
}

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      const fetched = [];
      for (const url of PV_PRECACHE) {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (!usable(res)) throw new Error('Precache failed: ' + url + ' (' + res.status + ')');
        const staged = res.clone();
        await res.arrayBuffer();
        fetched.push([url, staged]);
      }
      const cache = await caches.open(CACHE_NAME);
      try {
        for (const [url, res] of fetched) await cache.put(url, res);
      } catch (err) {
        await caches.delete(CACHE_NAME);
        throw err;
      }
    })(),
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'PV_SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (wins.length > 1) return;
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(n => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME)
          .map(n => caches.delete(n)),
      );
    })(),
  );
});

async function matchOwnCaches(pathname) {
  const current = await caches.open(CACHE_NAME);
  const hit = await current.match(pathname);
  if (hit) return hit;
  const all = await caches.keys();
  const older = all.filter(n => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME);
  for (const n of older) {
    const old = await (await caches.open(n)).match(pathname);
    if (old) return old;
  }
  return null;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;

  if (req.mode === 'navigate') {
    if (path !== PV_BASE && path !== BASE_NO_SLASH && path !== SHELL) return;
    event.respondWith(
      (async () => {
        const shell = await (await caches.open(CACHE_NAME)).match(SHELL);
        return shell || fetch(req);
      })(),
    );
    return;
  }

  if (PRECACHE_SET.has(path) && path !== PV_BASE + 'pv-sw.js') {
    event.respondWith((async () => (await matchOwnCaches(path)) || fetch(req))());
  } else if (path.startsWith(PV_BASE + 'assets/')) {
    event.respondWith((async () => (await matchOwnCaches(path)) || fetch(req))());
  }
});
