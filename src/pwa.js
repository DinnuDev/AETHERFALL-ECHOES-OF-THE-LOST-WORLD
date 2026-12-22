const EVERY = 30 * 60 * 1000;

/**
 * Offline support and automatic updates, for the website and the installed app alike.
 * A new version is looked for at launch, whenever the game comes back to the screen, and
 * every half hour. It downloads in the background; `update` is called once it is in place.
 */
export async function registerServiceWorker({ ready, update }) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  try {
    const sw = navigator.serviceWorker; let had = !!sw.controller;
    sw.addEventListener('controllerchange', () => { if (had) update(); else { had = true; ready(); } });
    const reg = await sw.register('./service-worker.js', { updateViaCache: 'none' }), look = () => { if (navigator.onLine !== false) reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); window.addEventListener('online', look); setInterval(look, EVERY); look();
  } catch { /* embedded or private contexts may refuse; the game still works online */ }
}
