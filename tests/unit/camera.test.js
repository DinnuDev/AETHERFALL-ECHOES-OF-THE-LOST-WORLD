import { describe, it, expect } from 'vitest';
import { ThirdPersonCamera, CAM } from '../../src/camera/ThirdPersonCamera.js';
import { Cinematics } from '../../src/camera/Cinematics.js';
import { yard, DT } from './helpers/yard.js';

const P = (o = {}) => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, grounded: true, ...o });
const settle = (c, p, ph, o, n = 90) => { for (let i = 0; i < n; i++) c.update(DT, p, ph, o); return c; };
const far = (c, p) => Math.hypot(c.pos.x - p.x, c.pos.y - p.y - CAM.height, c.pos.z - p.z);

describe('third-person camera', () => {
  it('sits behind the player and looks past them, never first person', () => { const c = settle(new ThirdPersonCamera(0), P()); expect(c.pos.z).toBeLessThan(-4); expect(c.look.z).toBeGreaterThan(0); expect(far(c, P())).toBeCloseTo(CAM.dist, 1); });
  it('turns the full look input in the same frame', () => { const c = new ThirdPersonCamera(0); c.update(DT, P(), null, { dx: 0.5 }); expect(c.yaw).toBeCloseTo(-0.5, 5); });
  it('limits how far it can tilt', () => { const c = new ThirdPersonCamera(0); c.update(DT, P(), null, { dy: 9 }); expect(c.pitch).toBe(CAM.pitchMin); c.update(DT, P(), null, { dy: -9 }); expect(c.pitch).toBe(CAM.pitchMax); });
  it('follows a sprint without falling behind', () => { const c = new ThirdPersonCamera(0), p = P({ vz: 11 }); for (let i = 0; i < 120; i++) { p.z += 11 * DT; c.update(DT, p, null); } expect(far(c, p)).toBeLessThan(CAM.dist + 0.2); });
  it('pulls in front of a wall, then eases back out', () => {
    const w = yard((b) => b.box('wall', 0, -2.5, 20, 0.6, 6, { h: 7 })), c = settle(new ThirdPersonCamera(0), P(), w.physics); expect(c.pos.z).toBeGreaterThan(-2.2); expect(w.physics.blockedAt(c.pos.x, c.pos.y, c.pos.z)).toBeNull();
    const open = P({ z: 20 }); settle(c, open, w.physics, {}, 200); expect(far(c, open)).toBeGreaterThan(5);
  });
  it('never goes under the floor', () => { const w = yard(), c = new ThirdPersonCamera(0); c.pitch = CAM.pitchMax; settle(c, P(), w.physics); expect(c.pos.y).toBeGreaterThan(0.1); });
  it('widens and turns toward a boss, unless the player is steering', () => { const c = settle(new ThirdPersonCamera(0), P(), null, { boss: { x: 15, z: 0, tall: true } }, 300); expect(c.yaw).toBeCloseTo(Math.PI / 2, 0); expect(far(c, P())).toBeGreaterThan(CAM.dist); const m = new ThirdPersonCamera(0); for (let i = 0; i < 120; i++) m.update(DT, P(), null, { boss: { x: 15, z: 0 }, dx: i % 2 ? 0.001 : -0.001 }); expect(Math.abs(m.yaw)).toBeLessThan(0.05); });
  it('tightens over the shoulder while aiming', () => { const c = settle(new ThirdPersonCamera(0), P(), null, { aiming: true }); expect(c.dist).toBeLessThan(3.2); expect(c.fov).toBeLessThan(CAM.fov); });
});
describe('cinematics', () => { it('play, can be skipped, and always hand control back', () => { const c = new Cinematics(), play = { pos: { x: 0, y: 0, z: 0 }, look: { x: 0, y: 0, z: 1 }, fov: 58 }; let done = 0; c.play({ dur: 5, view: () => ({ pos: { x: 9, y: 9, z: 9 }, look: { x: 0, y: 0, z: 0 } }), done: () => done++ }); expect(c.update(1, play).pos.x).toBe(9); expect(c.locks).toBe(true); c.skip(); for (let i = 0; i < 80; i++) c.update(DT, play); expect(c.active).toBe(false); expect(done).toBe(1); expect(c.update(DT, play)).toBe(play); }); });
