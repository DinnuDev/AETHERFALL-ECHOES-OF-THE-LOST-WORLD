import { test, expect, open, playing, pos, did, G } from './util.js';

const start = async (page) => { await open(page); await page.locator('[data-id=new]').tap(); await playing(page); await G(page, () => { const g = window.aetherfall; g.cine.stop(); g.input.use('touch'); g.hud.hush(); }); await expect(page.locator('[data-id=touch-jump]')).toBeVisible(); };
/** Real pointer events with their own ids, so several fingers can be down at once. */
const finger = (page, sel, type, x, y, id) => page.evaluate(([s, t, cx, cy, i]) => document.querySelector(s).dispatchEvent(new PointerEvent(t, { pointerId: i, pointerType: 'touch', clientX: cx, clientY: cy, bubbles: true, cancelable: true })), [sel, type, x, y, id]);

test('joystick moves, swipe looks, and both work together with a button', async ({ page }) => {
  await start(page); const a = await pos(page), yaw = await G(page, () => window.aetherfall.cam.yaw), L = '[data-id=touch-move]', R = '[data-id=touch-look]';
  await finger(page, L, 'pointerdown', 150, 250, 11); await finger(page, L, 'pointermove', 150, 190, 11); await finger(page, R, 'pointerdown', 600, 150, 12); await finger(page, R, 'pointermove', 660, 150, 12); await finger(page, '[data-id=touch-jump]', 'pointerdown', 700, 330, 13);
  await expect.poll(() => did(page, 'jump')).toBe(true); await expect.poll(async () => { const b = await pos(page); return Math.hypot(b.x - a.x, b.z - a.z); }).toBeGreaterThan(1.5); expect(await G(page, () => window.aetherfall.cam.yaw)).toBeLessThan(yaw - 0.1);
  await finger(page, L, 'pointerup', 150, 190, 11); await finger(page, '[data-id=touch-jump]', 'pointerup', 700, 330, 13); expect(await G(page, () => window.aetherfall.input.stick)).toEqual({ x: 0, y: 0 });
});
test('every button is big enough, on screen, clear of its neighbours, and does its job', async ({ page }) => {
  await start(page); const box = {}; for (const k of ['jump', 'dash', 'dodge', 'attack', 'fire', 'pause']) { box[k] = await page.locator(`[data-id=touch-${k}]`).boundingBox(); expect(Math.min(box[k].width, box[k].height), k).toBeGreaterThanOrEqual(44); await expect(page.locator(`[data-id=touch-${k}]`)).toBeInViewport({ ratio: 1 }); }
  const c = Object.entries(box).map(([k, b]) => ({ k, x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 })); for (const p of c) for (const q of c) if (p.k < q.k) expect(Math.hypot(p.x - q.x, p.y - q.y), `${p.k}/${q.k}`).toBeGreaterThan(p.r + q.r + 4);
  await page.locator('[data-id=touch-attack]').tap(); await expect.poll(() => G(page, () => window.aetherfall.stage.world.player.swing)).toBe(1); await page.waitForTimeout(900); await page.locator('[data-id=touch-dash]').tap(); await expect.poll(() => did(page, 'dash')).toBe(true); await page.locator('[data-id=touch-pause]').tap(); await expect(page.locator('.menu h2')).toHaveText('Paused');
});
test('playing never scrolls or zooms the page', async ({ page }) => { await start(page); const s = await page.evaluate(() => ({ touch: getComputedStyle(document.querySelector('.touch')).touchAction, scroll: getComputedStyle(document.body).overflow, over: getComputedStyle(document.body).overscrollBehaviorY })); expect(s).toEqual({ touch: 'none', scroll: 'hidden', over: 'none' }); expect(await page.evaluate(() => { const e = new Event('touchmove', { bubbles: true, cancelable: true }); document.querySelector('[data-id=touch-look]').dispatchEvent(e); return e.defaultPrevented; })).toBe(true); });
