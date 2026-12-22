import fs from 'node:fs';
import { test as raw } from '@playwright/test';
import { test, expect, open, playing, G } from './util.js';

test('meets the requirements for installing', async ({ page, request }) => {
  await page.goto('/'); const href = await page.locator('link[rel=manifest]').getAttribute('href'), m = await (await request.get(href)).json(); expect(m.name).toContain('Aetherfall'); expect(m.display).toBe('fullscreen'); expect(m.orientation).toBe('landscape'); expect(m.start_url).toBeTruthy();
  for (const i of m.icons) { const r = await request.get(`/${i.src}`); expect(r.ok()).toBe(true); const b = await r.body(); expect(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`).toBe(i.sizes); } expect(m.icons.some((i) => i.purpose === 'maskable')).toBe(true); expect(m.icons.some((i) => i.sizes === '512x512')).toBe(true);
  await page.evaluate(() => navigator.serviceWorker.ready); expect(await page.evaluate(() => window.isSecureContext)).toBe(true);
});
raw('after one visit the whole game, every level included, plays with no network', async ({ page, context }) => {
  await open(page); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(() => navigator.serviceWorker.controller); await context.setOffline(true); await page.reload(); await page.waitForFunction(() => window.aetherfall?.state.current === 'menu', null, { timeout: 120_000 }); await G(page, () => { window.aetherfall.renderer.setQuality('low'); });
  for (const id of ['archive', 'machine', 'frost', 'ember', 'throne', 'garden']) { await G(page, (l) => { window.aetherfall.stage.used = true; window.aetherfall.start(l); }, id); await playing(page); expect(await G(page, () => window.aetherfall.stage.world.level.id)).toBe(id); }
});
raw('the menu installs the game directly when the browser offers it', async ({ page }) => {
  await open(page); await G(page, () => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.asked = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  await page.locator('[data-id=install]').click(); await expect(page.locator('.notice')).toContainText('installed'); expect(await G(page, () => window.asked)).toBe(true);
});
raw('a new version installs itself: at once on the title screen, after the level when playing', async ({ page }) => {
  await open(page); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(() => navigator.serviceWorker.controller); const file = 'dist/service-worker.js', old = fs.readFileSync(file, 'utf8'), version = () => page.evaluate(async () => (await caches.keys()).sort().join());
  try {
    await page.evaluate(() => { window.mark = 1; }); fs.writeFileSync(file, old.replace(/VERSION = '\w+'/, "VERSION = 'testversion1'")); await page.evaluate(async () => { (await navigator.serviceWorker.getRegistration()).update(); });
    await page.waitForFunction(() => !window.mark && window.aetherfall?.state.current === 'menu', null, { timeout: 120_000 }); expect(await version()).toContain('testversion1');
    await G(page, () => { window.mark = 2; window.aetherfall.renderer.setQuality('low'); window.aetherfall.start('garden'); }); await playing(page); fs.writeFileSync(file, old.replace(/VERSION = '\w+'/, "VERSION = 'testversion2'")); await page.evaluate(async () => { (await navigator.serviceWorker.getRegistration()).update(); });
    await page.waitForFunction(() => window.aetherfall.newer, null, { timeout: 120_000 }); expect(await G(page, () => [window.mark, window.aetherfall.state.current])).toEqual([2, 'playing']); await G(page, () => { window.aetherfall.title(); }); await page.waitForFunction(() => !window.mark && window.aetherfall?.state.current === 'menu', null, { timeout: 120_000 });
  } finally { fs.writeFileSync(file, old); }
});
raw.describe('without the offline copy', () => {
  raw.use({ serviceWorkers: 'block' });
  raw('a level that cannot be fetched is explained, with a way to retry', async ({ page }) => {
    await page.route('**/models/karrion.glb', (r) => r.abort()); await open(page); await G(page, () => { window.aetherfall.start('machine'); }); await expect(page.locator('.loading p')).toContainText('could not be loaded');
    await page.unroute('**/models/karrion.glb'); await page.getByRole('button', { name: 'Try again' }).click(); await playing(page);
  });
});
