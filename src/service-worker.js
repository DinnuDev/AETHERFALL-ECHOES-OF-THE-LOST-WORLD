/* Built by vite.config.js, which fills in the file list and a version hash of their contents. */
const VERSION = '__VERSION__', FILES = __FILES__, CACHE = `aetherfall-${VERSION}`;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  // Unchanged hashed files are copied from the previous version instead of downloaded again.
  await Promise.all(FILES.map(async (f) => { const url = new URL(f, self.registration.scope).href; const old = /-[\w-]{8}\.\w+$/.test(f) && await caches.match(url); if (old) return c.put(url, old); const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${f}: ${r.status}`); return c.put(url, r); }));
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // Keep the version before this one, so a tab still open on it can lazy-load its own files.
  const mine = (await caches.keys()).filter((k) => k.startsWith('aetherfall-')); await Promise.all(mine.filter((k) => k !== CACHE).slice(0, -1).map((k) => caches.delete(k)));
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url); if (request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const page = request.mode === 'navigate', c = await caches.open(CACHE), hit = page ? await c.match(new URL('index.html', self.registration.scope).href, { ignoreVary: true }) : (await c.match(request, { ignoreSearch: true, ignoreVary: true })) || (await caches.match(request, { ignoreSearch: true, ignoreVary: true }));
    if (hit) return hit;
    try { return await fetch(request); } catch { return new Response(page ? '<!doctype html><meta charset=utf-8><title>Aetherfall</title><body style="background:#0a1b21;color:#efe7d6;font:18px sans-serif;display:grid;place-items:center;height:100vh;margin:0"><p>You are offline and Aetherfall is not on this device yet. Connect once, open the game, and it will be here from then on.' : '', { status: 503, headers: { 'Content-Type': page ? 'text/html' : 'text/plain' } }); }
  })());
});
