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
