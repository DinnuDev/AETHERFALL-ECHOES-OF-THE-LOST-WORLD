import { describe, it, expect, beforeEach } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { SaveManager, migrate, cleanSettings, freshProgress, defaultSettings, SCHEMA } from '../../src/save/SaveManager.js';
import { buy } from '../../src/player/Skills.js';
import { completeLevel } from '../../src/world/LevelManager.js';
import { World } from '../../src/world/World.js';
import { GameState } from '../../src/game/GameState.js';
import { GameLoop } from '../../src/game/GameLoop.js';
import { AdaptiveResolution, detectQuality } from '../../src/render/Renderer.js';
import garden from '../../src/world/levels/level1.js';
import machine from '../../src/world/levels/level2.js';
import throne from '../../src/world/levels/level3.js';
import archive from '../../src/world/levels/archive.js';
import frost from '../../src/world/levels/frost.js';
import ember from '../../src/world/levels/ember.js';
import { DT } from './helpers/yard.js';

const sw = (w, id) => w.flip(Object.assign(w.switches.find((s) => s.id === id), { flash: 0 }));

describe('puzzles', () => {
  it('two crystals raise the bridge', () => { const w = new World(garden()); expect(w.solid.bridge1.active).toBe(false); sw(w, 'crysA'); expect(w.solid.bridge1.active).toBe(false); sw(w, 'crysB'); expect(w.solid.bridge1.active).toBe(true); });
  it('light must pass both prisms to open the gate', () => { const w = new World(garden()), p = w.puzzles.find((q) => q.type === 'beam'); expect(p.solved).toBe(false); p.prisms[0].dir = 4; expect(w.traceBeam(p)).toBe(false); p.prisms[1].dir = 6; expect(w.traceBeam(p)).toBe(true); expect(w.solid.gateG.active).toBe(false); });
  it('relays toggle their neighbour', () => { const w = new World(machine()); sw(w, 'c0'); expect(w.switches.filter((s) => s.id.startsWith('c')).map((s) => s.on)).toEqual([true, true, false]); sw(w, 'c2'); sw(w, 'c1'); expect(w.done.has('machine-relay')).toBe(true); });
  it('glyphs want the right order, and forgive a mistake', () => { const w = new World(machine()), p = w.puzzles.find((q) => q.type === 'sequence'); sw(w, p.order[0]); sw(w, p.order[2]); expect(p.progress).toBe(0); p.order.forEach((id) => sw(w, id)); expect(p.solved).toBe(true); });
  it('bells fade if they are too slow', () => { const w = new World(throne()); w.player.god = true; sw(w, 'b1'); for (let i = 0; i < 12 * 60; i++) w.step(DT); expect(w.switches.find((s) => s.id === 'b1').on).toBe(false); ['b1', 'b2', 'b3'].forEach((id) => sw(w, id)); expect(w.done.has('throne-bells')).toBe(true); expect(w.updrafts.find((u) => u.id === 'up2').active).toBe(true); });
});

describe('scenery', () => { it('nothing grows on or inside a prop', () => { for (const f of [garden, archive, machine, frost, ember, throne]) { const L = f(), solid = L.solids.filter((s) => s.prop); for (const p of L.props) if (['fern', 'mushroom', 'crystal', 'rock', 'tree'].includes(p.type)) for (const s of solid) if (s.x !== p.x || s.z !== p.z) expect(Math.hypot(s.x - p.x, s.z - p.z), p.type).toBeGreaterThan(s.r); } }); });

describe('level progression', () => {
  it('finishing a level opens the next and clears the run', () => { let p = completeLevel({ ...freshProgress(), run: { level: 'garden' } }, 'garden', 30); expect(p.unlocked).toEqual(['garden', 'archive']); expect(p.run).toBeNull(); p = completeLevel(p, 'garden', 12); expect(p.best.garden).toBe(30); expect(p.completed).toEqual(['garden']); for (const l of ['archive', 'machine', 'frost', 'ember', 'throne']) p = completeLevel(p, l); expect(p.next).toBeNull(); expect(p.completed).toHaveLength(6); });
  it('screens only change along allowed paths', () => { const s = new GameState(); expect(s.go('playing')).toBe(false); s.go('menu'); s.go('loading'); s.go('playing'); s.go('paused'); expect(s.go('dead')).toBe(false); expect(s.go('playing')).toBe(true); });
});

describe('upgrades', () => {
  it('fragments buy ranks, never on credit and never past the last', () => { expect(buy(10, {}, 'vigor')).toBeNull(); let p = { bank: 1000, skills: {} }; for (let i = 0; i < 5; i++) p = buy(p.bank, p.skills, 'vigor'); expect(p.skills.vigor).toBe(5); expect(p.bank).toBe(1000 - 325); expect(buy(p.bank, p.skills, 'vigor')).toBeNull(); });
  it('ranks change what Kael can do at once, keeping his wounds', () => { const w = new World(garden()); w.player.hp = 60; w.learn({ vigor: 2, edge: 1, swift: 1, guard: 1 }, 5); const p = w.player; expect(p.maxHp).toBe(130); expect(p.hp).toBe(90); expect(p.power).toBeCloseTo(1.12); expect(p.dashEvery).toBeLessThan(0.75); expect(w.bank).toBe(5); p.damage(10, null, w); expect(p.hp).toBeCloseTo(80.7); });
  it('second wind saves Kael once per checkpoint', () => { const w = new World(garden(), { skills: { wind: 1 } }), p = w.player; p.damage(999, null, w); expect(p.dead).toBe(false); expect(p.hp).toBeCloseTo(40); p.invuln = 0; p.damage(999, null, w); expect(p.dead).toBe(true); w.respawn(); expect(w.player.wind).toBe(1); });
  it('older saves can spend what they had already collected, and see the new levels', () => { const m = migrate({ version: 2, unlocked: ['garden', 'machine', 'throne'], completed: ['garden', 'machine', 'throne'], upgrades: { vital: true }, best: { garden: 80, machine: 60 }, run: { level: 'throne', checkpoint: 1, done: [], collected: [], fragments: 9 } }); expect(m.bank).toBe(149); expect(m.unlocked).toEqual(['garden', 'archive', 'machine', 'frost', 'throne']); expect(m.skills).toEqual({}); expect(migrate({ ...m, bank: 12, skills: { edge: 99, nope: 3 } })).toMatchObject({ bank: 12, skills: { edge: 5 } }); });
});

describe('checkpoints', () => {
  it('a snapshot restores the world: place, puzzles, fights and pickups', () => {
    const a = new World(garden()); sw(a, 'crysA'); sw(a, 'crysB'); const c = a.level.checkpoints[2]; Object.assign(a.player, { x: c.x, y: c.y, z: c.z }); const f = a.fragments[0]; a.collected.add(f.id); a.fragmentCount = 9; a.step(DT); expect(a.checkpoint).toBe(2); a.done.add('garden-hollow');
    const b = new World(garden(), { snapshot: JSON.parse(JSON.stringify(a.snapshot())) }); expect(b.player.z).toBeCloseTo(c.z); expect(b.solid.bridge1.active).toBe(true); expect(b.solid.gateE1.active).toBe(false); expect(b.fragments[0].taken).toBe(true); expect(b.fragmentCount).toBe(9);
  });
  it('reaching one heals and never moves backwards', () => { const w = new World(garden()), [, c1, c2] = w.level.checkpoints; w.player.hp = 10; Object.assign(w.player, { x: c2.x, y: c2.y, z: c2.z }); w.step(DT); expect(w.player.hp).toBe(100); Object.assign(w.player, { x: c1.x, y: c1.y, z: c1.z }); w.step(DT); expect(w.checkpoint).toBe(2); });
});

describe('saving', () => {
  let idb; beforeEach(() => { idb = new IDBFactory(); });
  const run = { level: 'garden', checkpoint: 2, done: ['x'], collected: ['garden-f1'], fragments: 7 };
  it('survives closing and reopening', async () => { const a = new SaveManager(idb); await a.load(); await a.save({ ...freshProgress(), upgrades: { vital: true }, run }); await a.saveSettings({ ...defaultSettings(), music: 0.2, sensitivity: 1.7, quality: 'low' }); const { progress, settings, status } = await new SaveManager(idb).load(); expect(status).toBe('ok'); expect(progress.run).toEqual(run); expect(progress.upgrades).toEqual({ vital: true }); expect([settings.music, settings.sensitivity, settings.quality]).toEqual([0.2, 1.7, 'low']); });
  it('new game keeps the old journey, and it can come back', async () => { const m = new SaveManager(idb); await m.load(); const old = { ...freshProgress(), completed: ['garden'], unlocked: ['garden', 'machine'], run }; await m.save(old); await m.startNew(old); let s = new SaveManager(idb), l = await s.load(); expect(l.progress.completed).toEqual([]); expect(s.backup.completed).toEqual(['garden']); await s.restoreBackup(l.progress); l = await new SaveManager(idb).load(); expect(l.progress.run).toEqual(run); });
  it('a damaged save is set aside and the backup used', async () => { const m = new SaveManager(idb); await m.load(); await m.startNew({ ...freshProgress(), completed: ['garden'] }); await m.write('progress', { version: 2, unlocked: 'nonsense' }); const n = new SaveManager(idb), l = await n.load(); expect(l.status).toBe('restored-backup'); expect(l.progress.completed).toEqual(['garden']); expect((await n.read('damaged')).raw.unlocked).toBe('nonsense'); });
  it('upgrades version 1 saves', () => { const p = migrate({ version: 1, unlocked: ['garden', 'machine'], completed: ['garden'], upgrades: ['vital'], run: null }); expect(p.version).toBe(SCHEMA); expect(p.upgrades).toEqual({ vital: true }); });
  it('rejects saves from the future and refuses to store rubbish', async () => { expect(migrate({ ...freshProgress(), version: 99 })).toBeNull(); expect(migrate({ ...freshProgress(), run: { ...run, checkpoint: -1 } })).toBeNull(); await expect(new SaveManager(idb).save({ version: 2 })).rejects.toThrow(); });
  it('keeps playing from memory when storage is blocked', async () => { const m = new SaveManager({ open: () => { throw new Error('denied'); } }); expect((await m.load()).status).toBe('unavailable'); expect(await m.save(freshProgress())).toBe(false); expect(m.memory.progress.unlocked).toEqual(['garden']); });
  it('settings are clamped to sane values', () => { const s = cleanSettings({ master: 9, sensitivity: NaN, quality: 'banana', invertY: 1 }); expect([s.master, s.sensitivity, s.quality, s.invertY]).toEqual([1, 1, 'auto', true]); });
});

describe('frame pacing', () => {
  const sim = (hz) => { let n = 0, t = 0; const l = new GameLoop({ step: () => n++, frame: () => {}, now: () => t, raf: () => {} }); l.advance(0); for (let i = 1; i <= hz * 2; i++) l.advance((t = (i * 1000) / hz)); return n; };
  it('simulates the same amount at 30, 60 and 144 Hz', () => { for (const hz of [30, 60, 144]) expect(Math.abs(sim(hz) - 120)).toBeLessThanOrEqual(1); });
  it('a long stall does not cause a burst of steps', () => { let n = 0; const l = new GameLoop({ step: () => n++, frame: () => {}, now: () => 0, raf: () => {} }); l.advance(0); l.advance(5000); expect(n).toBeLessThanOrEqual(6); });
  it('resolution drops under load, recovers after, and ignores hitches', () => { const a = new AdaptiveResolution(1 / 60); a.sample(2); expect(a.scale).toBe(1); for (let i = 0; i < 400; i++) a.sample(1 / 30); expect(a.scale).toBeLessThan(0.8); const low = a.scale; for (let i = 0; i < 4000; i++) a.sample(1 / 60); expect(a.scale).toBeGreaterThan(low); });
  it('a very slow machine is noticed too', () => { const a = new AdaptiveResolution(1 / 60); for (let i = 0; i < 60; i++) a.sample(0.5); expect(a.scale).toBe(0.5); expect(a.struggling).toBe(true); });
  it('guesses quality from the device', () => { expect(detectQuality({ hardwareConcurrency: 4, deviceMemory: 2 }, true)).toBe('low'); expect(detectQuality({ hardwareConcurrency: 8, deviceMemory: 6 }, true)).toBe('medium'); expect(detectQuality({ hardwareConcurrency: 16 }, false)).toBe('high'); });
});
