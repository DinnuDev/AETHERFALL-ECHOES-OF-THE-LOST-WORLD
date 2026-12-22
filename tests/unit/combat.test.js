import { describe, it, expect } from 'vitest';
import { Enemy } from '../../src/combat/Enemy.js';
import { World } from '../../src/world/World.js';
import garden from '../../src/world/levels/level1.js';
import machine from '../../src/world/levels/level2.js';
import throne from '../../src/world/levels/level3.js';
import { yard, run, DT } from './helpers/yard.js';

const foe = (w, type, x, z) => { const e = new Enemy(type, x, 0, z, w, { yaw: Math.PI }); e.state = 'idle'; e.cd = 99; w.enemies.push(e); return e; };
const swing = (w) => run(w, 0.3, (t) => ({ attack: t === 0 }));

describe('blade and bolts', () => {
  it('a swing hits once, and only what is in front', () => { const w = yard(), a = foe(w, 'revenant', 0, 1.8), b = foe(w, 'revenant', 0, -5); swing(w); expect(a.hp).toBe(a.maxHp - 14); expect(b.hp).toBe(b.maxHp); });
  it('the third hit of a combo is the heavy one', () => { const w = yard(), a = foe(w, 'bulwark', 0, 2); a.state = 'stunned'; a.t = -9; const hp = [a.hp]; for (let i = 0; i < 3; i++) { run(w, 0.24 + (i === 2 ? 0.2 : 0), (t) => ({ attack: t === 0 })); hp.push(a.hp); } expect(hp[2] - hp[3]).toBeGreaterThan(hp[0] - hp[1]); });
  it('bolts cost energy, seek the target and damage it', () => { const w = yard(), a = foe(w, 'sentry', 1.5, 14); a.y = 1.6; const e = w.player.energy; run(w, 0.8, (t) => ({ fire: t === 0 })); expect(w.player.energy).toBeLessThan(e + 1); expect(a.hp).toBeLessThan(a.maxHp); });
  it('no energy, no bolt', () => { const w = yard(); w.player.energy = 2; run(w, DT, { fire: true }); expect(w.combat.shots.some((s) => s.live)).toBe(false); expect(w.drain().some((e) => e.type === 'noEnergy')).toBe(true); });
  it('defeating an enemy leaves fragments behind', () => { const w = yard(), a = foe(w, 'skitter', 0, 1.8); a.hp = 5; swing(w); expect(a.alive).toBe(false); run(w, 2); expect(w.fragmentCount).toBe(2); });
  it('a bulwark’s shield turns the blade; its back does not', () => { const w = yard(), a = foe(w, 'bulwark', 0, 2.2); swing(w); expect(a.hp).toBe(a.maxHp); a.yaw = 0; w.step = w.step.bind(w); a.bulwark = () => {}; run(w, 0.4); swing(w); expect(a.hp).toBeLessThan(a.maxHp); });
  it('a well-timed swing sends a shot back to its owner', () => { const w = yard(), a = foe(w, 'sentry', 0, 9); a.y = 1.6; w.combat.spawn({ team: 'enemy', kind: 'orb', owner: a, x: 0, y: 1.1, z: 3.5, vx: 0, vy: 0, vz: -10, dmg: 12, r: 0.3, life: 3 }); run(w, 0.9, (t) => ({ attack: t === 0 })); expect(w.player.hp).toBe(100); expect(a.hp).toBeLessThan(a.maxHp); });
  it('projectiles are pooled', () => { const w = yard(), n = w.combat.shots.length; for (let i = 0; i < 500; i++) w.combat.spawn({ team: 'enemy', x: 0, y: 5, z: 0, vx: 0, vy: 0, vz: 0, r: 0.1, life: 1 }); expect(w.combat.shots.length).toBe(n); });
});

describe('taking damage', () => {
  it('hurts once, then protects briefly', () => { const w = yard(); w.player.damage(20, { x: 0, z: 1 }, w); w.player.damage(20, { x: 0, z: 1 }, w); expect(w.player.hp).toBe(80); });
  it('difficulty scales it', () => { const w = yard(); w.damageScale = 0.5; w.player.damage(20, null, w); expect(w.player.hp).toBe(90); });
  it('shockwaves are cleared by jumping', () => { for (const jump of [false, true]) { const w = yard(); w.combat.wave({ x: 0, y: 0, z: 8, r: 1, speed: 12, max: 20, dmg: 20 }); run(w, 1, (t) => ({ jump: jump && Math.abs(t - 0.35) < DT / 2, jumpHeld: true })); expect(w.player.hp).toBe(jump ? 100 : 80); } });
  it('every enemy attack is announced first', () => { for (const [type, z] of [['skitter', 3.5], ['sentry', 10], ['bulwark', 8], ['revenant', 6]]) { const w = yard(), e = foe(w, type, 0, z); e.cd = 0; const seen = []; for (let i = 0; i < 300 && w.player.hp === 100; i++) { run(w, DT); seen.push(...w.drain().map((q) => q.type)); } expect(w.player.hp, type).toBeLessThan(100); const warn = seen.findIndex((q) => q === 'windup' || q === 'blink'), hit = seen.indexOf('playerHurt'); expect(warn, type).toBeGreaterThan(-1); expect(warn, type).toBeLessThan(hit); } });
  it('death, then a clean return to the checkpoint', () => { const w = yard(); foe(w, 'skitter', 5, 5); w.player.damage(999, null, w); expect(w.player.dead).toBe(true); w.respawn(); expect(w.player.hp).toBe(100); expect(w.enemies).toHaveLength(0); });
});

describe('bosses', () => {
  const arena = (build) => { const w = new World(build()), d = w.level.boss; Object.assign(w.player, { x: d.x, y: d.y, z: d.z + 10, god: true }); w.step(DT); expect(w.boss.state).toBe('intro'); w.boss.endIntro(); return w; };
  it.each([['Orrum', garden], ['Karrion', machine], ['Vael', throne]])('%s: closed core ignores damage, each phase has a floor, three phases to defeat', (_, build) => {
    const w = arena(build), b = w.boss; b.hurt(500, { melee: true }); expect(b.hp).toBe(b.maxHp);
    for (let p = 1; p <= 3; p++) { expect(b.phase).toBe(p); b.expose(); expect(b.exposed).toBe(true); b.hurt(9999, { melee: true }); if (p < 3) { expect(b.hp).toBeCloseTo(b.maxHp * (1 - p / 3), 3); expect(b.state).toBe('phase'); b.set('idle'); } }
    expect(b.alive).toBe(false); expect(w.drain().filter((e) => e.type === 'bossPhase')).toHaveLength(2); for (let i = 0; i < 400; i++) w.step(DT); expect(w.coreReady).toBe(true);
  });
  it('an exposed core closes again if left alone', () => { const w = arena(garden), b = w.boss; b.expose(1); for (let i = 0; i < 70; i++) w.step(DT); expect(b.exposed).toBe(false); expect(b.phase).toBe(1); });
  it('Orrum opens only when his beam meets a lit pillar', () => { const w = arena(garden), b = w.boss, q = b.pillars[0]; b.beamYaw = Math.atan2(q.x - b.x, q.z - b.z); b.set('beamFire'); b.fireBeam(); expect(b.exposed).toBe(false); b.pillars.forEach((p) => { p.on = true; }); b.fireBeam(); expect(b.exposed).toBe(true); });
  it('Karrion cracks only when charging across a live vent', () => { const w = arena(machine), b = w.boss, v = b.vents[0]; Object.assign(b, { x: v.x, z: v.z }); b.set('charge'); b.think(DT); expect(b.exposed).toBe(false); v.on = 5; Object.assign(b, { x: v.x, z: v.z }); b.set('charge'); b.think(DT); expect(b.exposed).toBe(true); });
  it('Vael falls to three returned echoes, then three anchors, then three broken guards', () => {
    const w = arena(throne), b = w.boss, next = () => { b.hurt(9999, {}); b.set('idle'); };
    for (let i = 0; i < 3; i++) { expect(b.exposed).toBe(false); b.hurt(1, { deflected: true }); } expect(b.exposed).toBe(true); next();
    b.anchors.forEach((a) => b.cutAnchor(a, { bolt: true })); expect(b.exposed).toBe(false); b.anchors.forEach((a) => b.cutAnchor(a, { melee: true })); expect(b.exposed).toBe(true); next();
    for (let i = 0; i < 3; i++) b.breakGuard(); expect(b.exposed).toBe(true);
  });
  it('dying mid-fight resets the boss completely', () => { const w = arena(garden), n = w.physics.solids.length; w.boss.expose(); w.boss.hurt(50, {}); w.respawn(); expect(w.boss.state).toBe('dormant'); expect(w.boss.hp).toBe(w.boss.maxHp); expect(w.physics.solids.length).toBe(n); });
});
