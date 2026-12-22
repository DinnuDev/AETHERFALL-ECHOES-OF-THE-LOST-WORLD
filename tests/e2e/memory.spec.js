import { test, expect, open, playing, G } from './util.js';

test('loading levels again and again does not leak graphics memory', async ({ page }) => {
  await open(page); const visit = async (id) => { await G(page, (l) => { window.aetherfall.stage.used = true; window.aetherfall.start(l); }, id); await playing(page); await G(page, () => window.aetherfall.cine.stop()); await page.waitForTimeout(1500); return G(page, () => { const m = window.aetherfall.renderer.gl.info; return { geometries: m.memory.geometries, textures: m.memory.textures, programs: m.programs.length }; }); };
  await G(page, () => { window.aetherfall.progress.unlocked = ['garden', 'machine', 'throne']; }); const first = await visit('garden'); await visit('machine'); await visit('throne'); await visit('garden'); const last = await visit('garden');
  console.log('first visit', first, 'after five loads', last); expect(last.geometries).toBeLessThanOrEqual(first.geometries + 12); expect(last.textures).toBeLessThanOrEqual(first.textures + 14); expect(last.programs).toBeLessThanOrEqual(first.programs + 8);
});
