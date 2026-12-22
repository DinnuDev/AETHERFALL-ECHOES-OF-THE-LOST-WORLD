import { test, expect, open, playing, G } from './util.js';

test('loading levels again and again does not leak graphics memory', async ({ page }) => {
  await open(page); const visit = async (id) => { await G(page, (l) => { window.aetherfall.stage.used = true; window.aetherfall.start(l); }, id); await playing(page); await G(page, () => window.aetherfall.cine.stop()); await page.waitForTimeout(1500); return G(page, () => { const m = window.aetherfall.renderer.gl.info; return { geometries: m.memory.geometries, textures: m.memory.textures, programs: m.programs.length }; }); };
  await G(page, () => { window.aetherfall.progress.unlocked = ['garden', 'archive', 'machine', 'frost', 'ember', 'throne']; }); const tour = async () => { for (const l of ['archive', 'machine', 'frost', 'ember', 'throne']) await visit(l); return visit('garden'); };
  const first = await tour(), last = await tour(); // characters stay ready once seen, so compare a second full tour with the first
  console.log('first tour', first, 'after six more loads', last); expect(last.geometries).toBeLessThanOrEqual(first.geometries + 2); expect(last.textures).toBeLessThanOrEqual(first.textures + 3); expect(last.programs).toBeLessThanOrEqual(first.programs + 1);
});
