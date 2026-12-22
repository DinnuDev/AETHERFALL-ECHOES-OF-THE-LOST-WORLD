/** Offline support. Only in production builds: a caching worker during development hides changes. */
export async function registerServiceWorker(notify) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  try {
    const had = !!navigator.serviceWorker.controller;
    const reg = await navigator.serviceWorker.register('./service-worker.js', { updateViaCache: 'none' });
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'activated') notify(had ? 'Updated. The new version starts next time you open the game.' : 'Ready to play offline'); }); });
  } catch { /* embedded or private contexts may refuse; the game still works online */ }
}
