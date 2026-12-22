import { test as base, expect } from '@playwright/test';

/** Every test fails on an uncaught error, a console error or a missing file. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const bad = []; page.on('pageerror', (e) => bad.push(`uncaught: ${e.message}`)); page.on('console', (m) => m.type() === 'error' && bad.push(`console: ${m.text()}`)); page.on('response', (r) => r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`));
    await use(page); expect(bad).toEqual([]);
  },
});
export { expect };

export const G = (page, fn, arg) => page.evaluate(fn, arg);
export async function open(page, quality = 'low') {
  await page.goto('/?debug'); await page.waitForFunction(() => window.aetherfall?.state.current === 'menu', null, { timeout: 120_000 });
  await G(page, (q) => { const g = window.aetherfall; g.settings.quality = q; g.renderer.setQuality(q); g.renderer.adapt.scale = 0.5; }, quality);
}
export const playing = (page) => page.waitForFunction(() => window.aetherfall.state.current === 'playing' && !window.aetherfall.busy, null, { timeout: 120_000 });
export async function newGame(page) { await page.locator('[data-id=new]').click(); await playing(page); await G(page, () => { const g = window.aetherfall; g.cine.stop(); g.hud.hush(); g.stage.world.player.god = true; return g.display.leave(); }); }
export const pos = (page) => G(page, () => { const p = window.aetherfall.stage.world.player; return { x: p.x, y: p.y, z: p.z, jumps: p.jumps, grounded: p.grounded }; });
/** Has Kael played this move since the level began? Brief states are easy to miss when polling slow software rendering. */
export const did = (page, move) => G(page, (m) => window.aetherfall.stage.kael.t[m] !== undefined, move);
