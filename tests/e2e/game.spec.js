import { test, expect, open, newGame, playing, pos, did, G } from './util.js';

test('the title screen offers every option, and each one works', async ({ page }) => {
  await open(page); await expect(page.locator('h1')).toContainText('Aetherfall'); await expect(page.locator('[data-id=continue]')).toBeDisabled();
  await page.locator('[data-id=levels]').click(); await expect(page.locator('[data-id=level-garden]')).toBeEnabled(); await expect(page.locator('[data-id=level-machine]')).toBeDisabled(); await page.keyboard.press('Escape');
  await page.locator('[data-id=credits]').click(); await expect(page.locator('.menu h2')).toHaveText('Credits'); await page.keyboard.press('Escape');
  await page.locator('[data-id=settings]').click(); await expect(page.locator('.menu h2')).toHaveText('Settings'); await page.getByRole('button', { name: 'Done' }).click(); await expect(page.locator('[data-id=new]')).toBeVisible();
});

test('keyboard: Kael walks, jumps, double-jumps, dashes and strikes, and the camera follows', async ({ page }) => {
  await open(page); await newGame(page); const a = await pos(page), cam = await G(page, () => window.aetherfall.cam.pos.z);
  await page.keyboard.down('KeyW'); await expect.poll(async () => (await pos(page)).z).toBeLessThan(a.z - 2); await page.keyboard.up('KeyW'); await expect.poll(() => G(page, () => window.aetherfall.cam.pos.z)).toBeLessThan(cam - 1.5);
  await page.keyboard.press('Space', { delay: 60 }); await expect.poll(() => did(page, 'jump')).toBe(true);
  await page.keyboard.press('ShiftLeft'); await expect.poll(() => did(page, 'dash')).toBe(true);
  await expect.poll(async () => (await pos(page)).grounded).toBe(true); const n = await G(page, () => window.aetherfall.stage.world.player.swing); await page.keyboard.press('KeyJ'); await expect.poll(() => G(page, () => window.aetherfall.stage.world.player.swing)).toBeGreaterThan(n);
});

test('looking around turns the view, and moving follows the view', async ({ page }) => {
  await open(page); await newGame(page); const y = await G(page, () => window.aetherfall.cam.yaw); await page.keyboard.down('ArrowRight'); await expect.poll(() => G(page, () => window.aetherfall.cam.yaw)).toBeLessThan(y - 0.6); await page.keyboard.up('ArrowRight');
  const turned = await G(page, () => window.aetherfall.cam.yaw), a = await pos(page); await page.keyboard.down('KeyW'); await expect.poll(async () => { const b = await pos(page); return Math.hypot(b.x - a.x, b.z - a.z); }).toBeGreaterThan(2); await page.keyboard.up('KeyW'); const b = await pos(page); expect(Math.abs(Math.atan2(Math.sin(Math.atan2(b.x - a.x, b.z - a.z) - turned), Math.cos(Math.atan2(b.x - a.x, b.z - a.z) - turned)))).toBeLessThan(0.35);
});

test('Escape works the moment a menu opens, and pauses and resumes only once per press', async ({ page }) => {
  await open(page); expect(await G(page, () => { const g = window.aetherfall, esc = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); g.menu.credits(); esc(); return g.menu.kind; })).toBe('at-title');
  await newGame(page); const press = () => G(page, () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); return window.aetherfall.state.current; }); expect(await press()).toBe('paused'); expect(await press()).toBe('playing');
});

test('pause stops the world, resume starts it', async ({ page }) => {
  await open(page); await newGame(page); await G(page, () => window.aetherfall.pause()); await expect(page.locator('.menu h2')).toHaveText('Paused'); const t = await G(page, () => window.aetherfall.stage.world.time); await page.waitForTimeout(600); expect(await G(page, () => window.aetherfall.stage.world.time)).toBe(t);
  await page.locator('[data-id=save]').click(); await expect(page.locator('[data-id=save]')).toContainText('Progress saved'); await page.locator('[data-id=resume]').click(); await playing(page); await expect.poll(() => G(page, () => window.aetherfall.stage.world.time)).toBeGreaterThan(t);
});

test('progress and settings survive a reload', async ({ page }) => {
  await open(page); await page.locator('[data-id=settings]').click(); await page.locator('[data-key=music]').fill('0.3'); await page.locator('[data-key=sensitivity]').fill('1.6'); await page.getByRole('button', { name: 'Done' }).click(); await newGame(page);
  await G(page, () => { const w = window.aetherfall.stage.world, c = w.level.checkpoints[1]; Object.assign(w.player, { x: c.x, y: c.y + 0.1, z: c.z }); }); await expect.poll(() => G(page, () => window.aetherfall.progress.run?.checkpoint)).toBe(1); await G(page, () => window.aetherfall.save.queue);
  await page.reload(); await page.waitForFunction(() => window.aetherfall?.state.current === 'menu', null, { timeout: 120_000 }); expect(await G(page, () => [window.aetherfall.settings.music, window.aetherfall.settings.sensitivity])).toEqual([0.3, 1.6]);
  await page.locator('[data-id=continue]').click(); await playing(page); expect(await G(page, () => window.aetherfall.stage.world.checkpoint)).toBe(1); expect((await pos(page)).z).toBeLessThan(-50);
});

test('starting over asks first and keeps the old journey', async ({ page }) => {
  await open(page); await newGame(page); await G(page, async () => { const g = window.aetherfall; await g.store(); await g.title(); }); await page.locator('[data-id=new]').click(); await expect(page.locator('.menu h2')).toHaveText('Start a new journey?'); await page.locator('[data-id=confirm-new]').click(); await playing(page); expect(await G(page, () => !!window.aetherfall.save.backup)).toBe(true);
});

for (const id of ['garden', 'archive', 'machine', 'frost', 'ember', 'throne']) {
  test(`${id}: loads, the boss can be fought and beaten, and the core completes the level`, async ({ page }) => {
    await open(page); await G(page, (l) => { window.aetherfall.progress.unlocked = ['garden', 'archive', 'machine', 'frost', 'ember', 'throne']; window.aetherfall.start(l); }, id); await playing(page);
    await G(page, () => { const g = window.aetherfall, w = g.stage.world, b = w.level.boss; g.cine.stop(); w.player.god = true; Object.assign(w.player, { x: b.x, y: b.y + 0.05, z: b.z + 12 }); });
    await expect.poll(() => G(page, () => window.aetherfall.stage.world.boss.state)).toBe('intro'); await page.waitForTimeout(1500); await page.keyboard.press('Space'); await expect.poll(() => G(page, () => window.aetherfall.stage.world.boss.active)).toBe(true); await expect(page.locator('.boss')).toBeVisible();
    for (let n = 1; n <= 3; n++) await G(page, () => { const b = window.aetherfall.stage.world.boss; b.expose(); b.hurt(9999, { melee: true }); });
    await expect.poll(() => G(page, () => window.aetherfall.stage.world.coreReady), { timeout: 120_000 }).toBe(true); await G(page, () => { const g = window.aetherfall; g.cine.stop(); g.stage.world.finish(); }); await page.waitForTimeout(1200); await expect.poll(async () => { await page.keyboard.press('Space'); return G(page, () => window.aetherfall.state.current); }, { timeout: 120_000 }).toBe('complete');
    expect(await G(page, () => window.aetherfall.progress.completed)).toEqual([id]);
  });
}

test('fragments buy upgrades from the title and mid-level, and they are kept', async ({ page }) => {
  await open(page); await G(page, () => { const g = window.aetherfall; g.progress = { ...g.progress, bank: 100 }; }); await page.locator('[data-id=upgrades]').click(); await expect(page.locator('.purse')).toContainText('100'); await page.locator('[data-id=skill-vigor]').click(); await expect(page.locator('.purse')).toContainText('75'); await page.getByRole('button', { name: 'Done' }).click();
  await newGameKeeping(page); expect(await G(page, () => window.aetherfall.stage.world.player.maxHp)).toBe(115); await G(page, () => window.aetherfall.pause()); await page.locator('[data-id=upgrades]').click(); await page.locator('[data-id=skill-edge]').click(); await expect(page.locator('.purse')).toContainText('50'); await page.keyboard.press('Escape'); await expect(page.locator('.menu h2')).toHaveText('Paused');
  expect(await G(page, () => window.aetherfall.stage.world.player.power)).toBeCloseTo(1.12); await G(page, () => window.aetherfall.save.queue); await page.reload(); await page.waitForFunction(() => window.aetherfall?.state.current === 'menu', null, { timeout: 120_000 }); expect(await G(page, () => [window.aetherfall.progress.bank, window.aetherfall.progress.skills])).toEqual([50, { vigor: 1, edge: 1 }]);
});
const newGameKeeping = async (page) => { await G(page, () => { window.aetherfall.start('garden'); }); await playing(page); await G(page, () => { const g = window.aetherfall; g.cine.stop(); g.hud.hush(); }); };

test('a fallen enemy leaves a health orb that can be seen, and it heals', async ({ page }) => {
  await open(page); await newGame(page); await G(page, () => { const w = window.aetherfall.stage.world; w.player.hp = w.player.maxHp; w.dropHealth(w.player.x + 1, w.player.y + 1, w.player.z, 1); });
  await expect.poll(() => G(page, () => window.aetherfall.stage.view.orbs.count)).toBe(1); await G(page, () => { window.aetherfall.stage.world.player.hp = 40; }); await expect.poll(() => G(page, () => window.aetherfall.stage.world.player.hp)).toBeGreaterThanOrEqual(54);
});

test('defeat offers another try from the checkpoint', async ({ page }) => { await open(page); await newGame(page); await G(page, () => { const w = window.aetherfall.stage.world; w.player.god = false; w.player.damage(999, null, w); }); await expect(page.locator('[data-id=respawn]')).toBeVisible(); await page.locator('[data-id=respawn]').click(); await playing(page); expect(await G(page, () => window.aetherfall.stage.world.player.hp)).toBe(100); });
