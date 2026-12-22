import { test, expect, open, newGame, G } from './util.js';

const SIZES = [[844, 390], [390, 844], [1024, 768], [320, 568]];
test('menus fit every shape of screen and never ask to rotate', async ({ page }) => {
  await open(page); for (const [width, height] of SIZES) { await page.setViewportSize({ width, height }); await page.waitForTimeout(300); for (const id of ['new', 'settings']) { const b = await page.locator(`[data-id=${id}]`).boundingBox(); expect(b.x, `${width}×${height}`).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(width + 1); expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(40); } expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); expect(await page.locator('body').innerText()).not.toMatch(/rotate/i); }
});
test('the picture fills the screen after turning the device mid-game', async ({ page }) => { await open(page); await newGame(page); await page.setViewportSize({ width: 390, height: 844 }); await expect.poll(() => G(page, () => window.aetherfall.renderer.camera.aspect)).toBeCloseTo(await page.evaluate(() => matchMedia('(pointer: coarse)').matches) ? 844 / 390 : 390 / 844, 2); await expect(page.locator('.gauge')).toBeInViewport(); });
