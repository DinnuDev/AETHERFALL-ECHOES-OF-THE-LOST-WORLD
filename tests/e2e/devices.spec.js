import { test as raw, devices } from '@playwright/test';
import { expect, open, playing, G } from './util.js';

/** Real device shapes and user agents, both ways up. The engine is whichever browser runs the suite. */
const LIST = ['iPhone SE', 'iPhone 15 Pro Max', 'iPad Mini', 'iPad Pro 11', 'Pixel 7', 'Galaxy S9+', 'Galaxy Tab S4'];
for (const name of LIST) raw(`${name}: always landscape, fits, installs`, async ({ browser }) => {
  const { defaultBrowserType, ...d } = devices[name], ctx = await browser.newContext({ ...d, deviceScaleFactor: 1, baseURL: 'http://localhost:4173' }), page = await ctx.newPage(), bad = [];
  page.on('pageerror', (e) => bad.push(e.message)); page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  await open(page); await page.locator('[data-id=settings]').tap(); await page.getByRole('button', { name: 'Done' }).tap(); await G(page, () => { window.aetherfall.installPrompt = null; }); await page.locator('[data-id=install]').tap(); await expect(page.locator('.steps')).toContainText(/iP/.test(name) ? 'Add to Home Screen' : 'Install app'); await page.getByRole('button', { name: 'Back' }).tap();
  await page.locator('[data-id=new]').tap(); await playing(page); await G(page, () => { const g = window.aetherfall; g.cine.stop(); g.hud.hush(); return g.display.leave(); });
  const { width: a, height: b } = d.viewport;
  for (const [width, height] of [[Math.min(a, b), Math.max(a, b)], [Math.max(a, b), Math.min(a, b)]]) {
    await page.setViewportSize({ width, height }); await expect.poll(() => G(page, () => window.aetherfall.renderer.camera.aspect), { message: `${width}×${height}` }).toBeCloseTo(Math.max(width, height) / Math.min(width, height), 1); // always landscape
    const boxes = {}; for (const s of ['.gauge', '.objective', '[data-id=touch-jump]', '[data-id=touch-dash]', '[data-id=touch-dodge]', '[data-id=touch-attack]', '[data-id=touch-fire]', '[data-id=touch-pause]']) { const q = (boxes[s] = await page.locator(s).boundingBox()); expect(q.x, s).toBeGreaterThanOrEqual(0); expect(q.y, s).toBeGreaterThanOrEqual(0); expect(q.x + q.width, s).toBeLessThanOrEqual(width + 1); expect(q.y + q.height, s).toBeLessThanOrEqual(height + 1); }
    const e = Object.entries(boxes).filter(([k]) => !/touch-(jump|dash|dodge|attack|fire)/.test(k)); for (const [k, p] of e) for (const [m, q] of Object.entries(boxes)) if (k !== m) expect(p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height, `${k} over ${m} at ${width}×${height}`).toBe(false);
  }
  expect(bad).toEqual([]); await ctx.close();
});

/** The page area phones really leave, in CSS pixels: whole screen in the app, less with browser bars showing, and minus notches. [name, w, h, [top, right, bottom, left] insets] */
const ROOM = [
  ['Galaxy S24, Samsung Internet bars', 780, 248, [0, 0, 0, 0]], ['Galaxy S24, Chrome bars', 780, 288, [0, 0, 0, 0]], ['Galaxy S24, full screen', 780, 360, [0, 0, 0, 32]], ['Galaxy S24 Ultra, full screen', 891, 384, [0, 0, 0, 34]], ['small Galaxy, Chrome bars', 640, 288, [0, 0, 0, 0]],
  ['Galaxy Fold cover, Chrome bars', 882, 262, [0, 0, 0, 0]], ['Galaxy Fold open', 1005, 850, [0, 0, 0, 0]], ['Galaxy Tab S9', 1280, 752, [0, 0, 0, 0]], ['iPhone SE, Safari bars', 667, 331, [0, 0, 0, 0]], ['iPhone 15, Safari bars', 852, 343, [0, 59, 21, 59]], ['iPhone 15, installed', 852, 393, [0, 59, 21, 59]], ['iPhone 16 Pro Max, installed', 956, 440, [0, 62, 21, 62]],
  ['Galaxy S24 upright, Chrome bars', 360, 668, [0, 0, 0, 0]], ['iPhone 15 upright, Safari bars', 393, 660, [0, 0, 0, 0]], ['iPhone 15 upright, installed', 393, 852, [59, 0, 34, 0]],
];
/** Everything in the selector must be wholly on screen, clear of the notch and clear of everything else in it. */
const clashes = (page, sel, inset) => G(page, ([s, [t, r, b, l]]) => {
  const out = [], seen = [...document.querySelectorAll(s)].filter((e) => e.checkVisibility({ opacityProperty: true })).map((e) => [e.dataset.id || e.className || e.textContent, e.getBoundingClientRect()]).filter(([, q]) => q.width);
  seen.forEach(([n, q], i) => { if (q.left < l - 1 || q.top < t - 1 || q.right > innerWidth - r + 1 || q.bottom > innerHeight - (b > 21 ? b : 0) + 1) out.push(`${n} is cut off`); for (const [m, o] of seen.slice(i + 1)) if (q.left < o.right - 1 && o.left < q.right - 1 && q.top < o.bottom - 1 && o.top < q.bottom - 1) out.push(`${n} over ${m}`); });
  return seen.length ? out : ['nothing showing'];
}, [sel, inset]);
raw('every screen fits the room Samsung and Apple devices leave', async ({ browser }) => {
  raw.setTimeout(480_000); const ctx = await browser.newContext({ ...devices['Galaxy S9+ landscape'], deviceScaleFactor: 1, baseURL: 'http://localhost:4173' }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page).catch(() => null);
  const all = async (what, sel) => { for (const [name, width, height, [top, right, bottom, left]] of cdp ? ROOM : ROOM.filter((d) => !d[3].some(Boolean))) { await page.setViewportSize({ width, height }); await cdp?.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } }); await expect.poll(() => clashes(page, sel, [top, right, bottom, left]), { message: `${what} on ${name}`, timeout: 8000 }).toEqual([]); expect(await G(page, () => window.aetherfall.renderer.camera.aspect > 1), `${what} on ${name} is landscape`).toBe(true); } };
  await open(page); await all('title', '.title h1, .title nav button, .notice');
  for (const v of ['upgrades', 'levels', 'credits', 'settings', 'install']) { await G(page, (k) => { const g = window.aetherfall; g.installPrompt = null; k === 'settings' || k === 'upgrades' ? g.menu[k](() => g.menu.title()) : g.menu[k](); }, v); await all(v, v === 'settings' ? '.foot button' : v === 'upgrades' ? '.sheet > header > *' : '.menu button'); }
  await G(page, () => window.aetherfall.menu.title()); await page.locator('[data-id=new]').tap(); await playing(page);
  await G(page, () => { const g = window.aetherfall; g.cine.stop(); g.hud.hush(); g.stage.world.player.god = true; document.querySelector('.tb.interact').style.opacity = 1; const s = document.querySelector('.subtitle'); s.innerHTML = '<b>Ilen</b><p>The garden remembers every step you take. Follow the light under the roots, and do not trust the water.</p>'; s.style.opacity = 1; return g.display.leave(); });
  await all('play', '.gauge, .objective, .tb, .subtitle'); await G(page, () => { document.querySelector('.boss').hidden = false; }); await all('boss', '.gauge, .objective, .tb, .subtitle, .boss');
  await G(page, () => window.aetherfall.pause()); await all('pause', '.menu h2, .menu nav button, .menu dl');
  await G(page, () => window.aetherfall.menu.complete({ last: true, name: 'x', fragments: 88, echoes: [5, 6], time: 754, deaths: 4, stars: 2 })); await all('ending', '.menu h2, .menu nav button, .menu dl'); await ctx.close();
});
raw('buttons and the stick answer where they are drawn when the interface is shrunk', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['Galaxy S9+ landscape'], deviceScaleFactor: 1, baseURL: 'http://localhost:4173' }), page = await ctx.newPage(); await open(page); await page.locator('[data-id=new]').tap(); await playing(page); await G(page, () => { const g = window.aetherfall; g.cine.stop(); g.hud.hush(); return g.display.leave(); });
  for (const [width, height, x, y] of [[780, 248, 150, 150], [360, 668, 140, 150]]) {
    await page.setViewportSize({ width, height }); await expect.poll(() => G(page, () => window.aetherfall.display.z)).toBeLessThan(1.001);
    const c = await G(page, ([px, py]) => { const z = document.querySelector('.zone.left'), ev = (t) => z.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: px, clientY: py, bubbles: true })); ev('pointerdown'); const r = document.querySelector('.stick').getBoundingClientRect(); ev('pointerup'); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, [x, y]);
    expect(Math.hypot(c.x - x, c.y - y), `stick under the thumb at ${width}×${height}`).toBeLessThan(2);
    await page.locator('[data-id=touch-pause]').tap(); await expect.poll(() => G(page, () => window.aetherfall.state.current)).toBe('paused'); await page.locator('[data-id=resume]').tap(); await expect.poll(() => G(page, () => window.aetherfall.state.current)).toBe('playing');
  }
  await ctx.close();
});
