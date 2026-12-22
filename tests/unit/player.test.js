import { describe, it, expect } from 'vitest';
import { TUNE, emptyIntent } from '../../src/player/Player.js';
import { yard, run, DT } from './helpers/yard.js';

describe('movement', () => {
  it('reaches running speed quickly and stops quickly', () => {
    const w = yard(); run(w, 0.2, { mz: 1 }); expect(w.player.vz).toBeCloseTo(TUNE.run, 1);
    run(w, 0.2); expect(w.player.speed).toBeLessThan(0.1);
  });
  it('walks on a light stick push and sprints when asked', () => {
    const w = yard(); run(w, 0.4, { mx: 0.4 }); expect(w.player.speed).toBeCloseTo(TUNE.walk, 1);
    run(w, 0.6, { mx: 1, sprint: true }); expect(w.player.speed).toBeCloseTo(TUNE.sprint, 1);
  });
  it('answers input on the very next step', () => { const w = yard(); run(w, DT, { mx: 1 }); expect(w.player.vx).toBeGreaterThan(1); });
  it('covers the same ground whatever the step size', () => {
    const go = (dt) => { const w = yard(); for (let t = 0; t < 2; t += dt) w.step(dt, { ...emptyIntent(), mz: 1 }); return w.player.z; };
    expect(go(1 / 30)).toBeCloseTo(go(1 / 120), 0);
  });
});

describe('jumping', () => {
  const peak = (w, plan) => { let top = 0; for (let i = 0; i < 90; i++) { w.step(DT, { ...emptyIntent(), jumpHeld: true, ...plan(i) }); top = Math.max(top, w.player.y); } return top; };
  it('rises about two metres, and higher with a second jump', () => {
    const one = peak(yard(), (i) => ({ jump: i === 0 })), two = peak(yard(), (i) => ({ jump: i === 0 || i === 24 }));
    expect(one).toBeGreaterThan(1.8); expect(one).toBeLessThan(2.4); expect(two).toBeGreaterThan(one + 1.2);
  });
  it('allows exactly two jumps', () => { const w = yard(); run(w, 0.3, () => ({ jump: true, jumpHeld: true })); expect(w.player.jumps).toBe(2); const v = w.player.vy; run(w, DT, { jump: true, jumpHeld: true }); expect(w.player.vy).toBeLessThan(v); });
  it('cuts the jump short when the button is released', () => { const tap = yard(), hold = yard(); let a = 0, b = 0; for (let i = 0; i < 60; i++) { tap.step(DT, { ...emptyIntent(), jump: i === 0 }); hold.step(DT, { ...emptyIntent(), jump: i === 0, jumpHeld: true }); a = Math.max(a, tap.player.y); b = Math.max(b, hold.player.y); } expect(a).toBeLessThan(b * 0.8); });
  it('still jumps just after leaving a ledge, and remembers a press just before landing', () => {
    const w = yard(); Object.assign(w.player, { x: 39.8 }); run(w, DT); for (let i = 0; i < 30 && w.player.grounded; i++) run(w, DT, { mx: 1 }); expect(w.player.grounded).toBe(false); run(w, DT, { mx: 1, jump: true, jumpHeld: true }); expect(w.player.jumps).toBe(1); expect(w.player.vy).toBeGreaterThan(8);
    const l = yard(); Object.assign(l.player, { y: 0.35, vy: -5, grounded: false, jumps: 2 }); run(l, DT, { jump: true, jumpHeld: true }); run(l, 0.1, { jumpHeld: true }); expect(l.player.vy).toBeGreaterThan(5);
  });
  it('steers in the air', () => { const w = yard(); run(w, DT, { jump: true, jumpHeld: true }); run(w, 0.35, { mx: 1, jumpHeld: true }); expect(w.player.grounded).toBe(false); expect(w.player.vx).toBeGreaterThan(5); });
});

describe('dash and dodge', () => {
  it('dash is faster than running, costs energy and has a cooldown', () => {
    const w = yard(), e = w.player.energy; run(w, DT, { dash: true, mz: 1 }); expect(w.player.speed).toBeCloseTo(TUNE.dashSpeed, 0); expect(w.player.energy).toBeLessThan(e);
    run(w, 0.3); run(w, DT, { dash: true, mz: 1 }); expect(w.player.state).not.toBe('dash'); run(w, 0.8); run(w, DT, { dash: true, mz: 1 }); expect(w.player.state).toBe('dash');
  });
  it('one air dash until landing', () => { const w = yard(); w.player.y = 25; w.player.grounded = false; run(w, DT, { dash: true, mz: 1 }); run(w, 0.8); expect(w.player.grounded).toBe(false); run(w, DT, { dash: true, mz: 1 }); expect(w.player.state).not.toBe('dash'); });
  it('dodge slips through a hit', () => { const w = yard(); run(w, 0.05, (t) => ({ dodge: t === 0, mz: 1 })); expect(w.player.damage(20, { x: 0, z: 5 }, w)).toBe(false); expect(w.player.hp).toBe(100); run(w, 1.2); expect(w.player.damage(20, { x: 0, z: 5 }, w)).toBe(true); expect(w.player.hp).toBe(80); });
});

describe('collision', () => {
  it('walls stop the player, who slides along them', () => { const w = yard((b) => b.box('wall', 0, 6, 20, 1, 4, { h: 5 })); run(w, 1.5, { mz: 1, mx: 0.5 }); expect(w.player.z).toBeLessThanOrEqual(5.5 - w.player.r + 0.01); expect(w.player.x).toBeGreaterThan(2); });
  it('rotated walls and pillars hold too', () => { const w = yard((b) => { b.box('wall', 0, 6, 20, 1, 4, { h: 5, yaw: 0.5 }); b.cyl('post', -8, 0, 1, 4, { h: 5 }); }); run(w, 1, { mz: 1 }); expect(w.player.z).toBeLessThan(6); const q = yard((b) => b.cyl('post', -8, 0, 1, 4, { h: 5 })); run(q, 2, { mx: -1 }); expect(q.player.x).toBeGreaterThan(-6.6); });
  it('a dash cannot tunnel through a thin wall', () => { const w = yard((b) => b.box('wall', 0, 3, 20, 0.3, 4, { h: 5 })); run(w, 0.5, (t) => ({ dash: t === 0, mz: 1 })); expect(w.player.z).toBeLessThan(3); });
  it('small steps are climbed, tall ones are not', () => { const lo = yard((b) => b.box('s', 0, 4, 10, 4, 0.4)), hi = yard((b) => b.box('s', 0, 4, 10, 4, 0.9)); run(lo, 0.7, { mz: 1 }); run(hi, 0.7, { mz: 1 }); expect(lo.player.y).toBeCloseTo(0.4, 2); expect(hi.player.y).toBeCloseTo(0, 2); });
  it('slopes keep the feet on the ground', () => { const w = yard((b) => b.box('r', 0, 7, 6, 10, 0, { ramp: 3, h: 1 })); run(w, 1.2, { mz: 1 }); expect(w.player.grounded).toBe(true); expect(w.player.y).toBeGreaterThan(1.5); });
  it('moving platforms carry the player', () => { const w = yard((b) => b.box('m', 0, 0, 6, 6, 2, { motion: { type: 'sin', x: 12, period: 6 } })); Object.assign(w.player, { y: 2, x: 0 }); run(w, 3); expect(w.player.ground.id).toBe('m'); expect(w.player.x).toBeCloseTo(w.solid.m.x, 0); expect(w.player.x).toBeGreaterThan(10); });
  it('a low ceiling stops a jump', () => { const w = yard((b) => b.box('lid', 0, 0, 6, 6, 3.5, { h: 1 })); let top = 0; run(w, 0.6, (t) => { top = Math.max(top, w.player.y); return { jump: t === 0, jumpHeld: true }; }); expect(top).toBeLessThan(0.7); });
  it('falling returns the player to safe ground, a little hurt', () => { const w = yard(); run(w, 0.5, { mx: 1 }); w.player.x = 60; run(w, 4); expect(w.player.grounded).toBe(true); expect(Math.abs(w.player.x)).toBeLessThan(40); expect(w.player.hp).toBe(88); });
});
