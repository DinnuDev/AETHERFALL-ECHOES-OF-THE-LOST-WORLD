import '@fontsource/forum/400.css';
import '@fontsource-variable/jura/index.css';
import './ui/style.css';
import { Game } from './game/Game.js';
import { registerServiceWorker } from './pwa.js';

const ui = document.getElementById('ui');
try {
  const game = new Game(document.getElementById('view'), ui);
  if (new URLSearchParams(location.search).has('debug')) window.aetherfall = game; // used by the browser tests
  game.boot().catch((e) => game.fail(e));
  registerServiceWorker({ ready: () => game.hud.toast('Ready to play offline', 5), update: () => game.updateReady() });
} catch (e) {
  console.error(e);
  const p = document.createElement('div'); p.className = 'loading';
  p.innerHTML = '<p>Aetherfall needs WebGL 2, and this browser did not provide it. Turn on hardware acceleration, or try a current version of Chrome, Firefox, Edge or Safari.</p>'; ui.append(p);
}
