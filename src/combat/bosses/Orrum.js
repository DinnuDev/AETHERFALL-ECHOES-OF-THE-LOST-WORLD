import { Boss } from '../Boss.js';
import { TAU, turnToward, pointSegment } from '../../utils/math.js';

export const PILLAR_R = 16;

/**
 * ORRUM, THE ROOTBOUND WARDEN — rooted to the arena centre.
 * Wake three resonance pillars, then stand so that its beam strikes one.
 * The pillar bends the beam back and splits the shell around the core.
 */
export class Orrum extends Boss {
  constructor(world, def) {
    super(world, def, { name: 'ORRUM', title: 'The Rootbound Warden', kind: 'orrum', hp: 540, phases: 3 });
    this.pillars = [0, 1, 2].map((i) => {
      const a = (i / 3) * TAU + Math.PI / 6;
      const p = { i, x: def.x + Math.sin(a) * PILLAR_R, z: def.z + Math.cos(a) * PILLAR_R, y: def.y, on: false, flash: 0 };
      world.physics.add({ id: `pillar${i}`, kind: 'cyl', x: p.x, z: p.z, r: 1.1, y: def.y + 5, h: 7, mat: 'none' });
      return p;
    });
    this.body = world.physics.add({ id: 'orrumBody', kind: 'cyl', x: def.x, z: def.z, r: 3.6, y: def.y + 7, h: 9, mat: 'none', seeThrough: true });
    this.beam = null; this.wantsBeam = false; this.attackN = 0; this.beamYaw = this.yaw;
  }

  core() {
    if (this.exposed) return { x: this.x + Math.sin(this.yaw) * 3.3, y: this.floorY + 1.5, z: this.z + Math.cos(this.yaw) * 3.3, r: 1.5, ry: 1.7 };
    return { x: this.x, y: this.floorY + 5.2, z: this.z, r: 3.2, ry: 4 };
  }

  steps() { return [this.pillars.filter((q) => q.on).length, 3]; }
  tip() { return this.pillars.every((q) => q.on) ? 'Stand behind a lit pillar and let the beam hit it' : 'Wake the three pillars'; }

  interactables() {
    if (!this.active) return [];
    return this.pillars.filter((p) => !p.on).map((p) => ({ x: p.x, y: p.y + 1, z: p.z, range: 3.4, label: 'Wake the pillar', use: () => this.wake(p) }));
  }

  wake(p) {
    p.on = true; p.flash = 1;
    this.world.emit('pillar', { x: p.x, y: p.y + 4, z: p.z, n: this.pillars.filter((q) => q.on).length });
    if (this.pillars.every((q) => q.on)) { this.wantsBeam = true; this.world.emit('hint', { text: 'Its beam! Put a lit pillar between you and the Warden.' }); }
  }

  think(dt) {
    const w = this.world, p = w.player, haste = 1 - (this.phase - 1) * 0.13;
    const face = Math.atan2(p.x - this.x, p.z - this.z);
    const dist = Math.hypot(p.x - this.x, p.z - this.z);
    if (this.state !== 'beamFire') this.yaw = turnToward(this.yaw, face, (this.state === 'beamCharge' ? 2.4 : 1.5) * dt);

    if (this.state === 'idle') {
      if (this.t < 1.0 * haste) return;
      this.attackN++;
      if (this.pillars.every((q) => q.on)) this.wantsBeam = true;
      if (this.wantsBeam) { this.set('beamCharge'); w.emit('bossCharge', { boss: this }); return; }
      const pick = this.attackN % 3;
      if (dist < 7.5 || pick === 1) this.startSmash(p, dist);
      else if (pick === 2 || this.phase === 1) { this.set('wave'); this.waves = 0; w.emit('windup', { x: this.x, y: this.y, z: this.z, type: 'boss' }); }
      else this.startMortar(p);
    } else if (this.state === 'wave') {
      const n = this.phase >= 3 ? 2 : 1;
      if (this.t > 1.0 + this.waves * 0.75) {
        w.combat.wave({ x: this.x, y: this.floorY, z: this.z, r: 3.5, speed: 11 + this.phase, max: 25, dmg: 18 });
        w.emit('bossSlam', { boss: this });
        if (++this.waves >= n) this.set('idle');
      }
    } else if (this.state === 'smash' && this.t > 1.25) this.set('idle');
    else if (this.state === 'mortar' && this.t > 1.9) this.set('idle');
    else if (this.state === 'beamCharge') {
      if (this.t > 1.9) { this.set('beamFire'); this.beamYaw = this.yaw; w.emit('beamStart', { boss: this }); }
    } else if (this.state === 'beamFire') {
      this.beamYaw = turnToward(this.beamYaw, face, (0.42 + this.phase * 0.08) * dt); this.yaw = this.beamYaw;
      this.fireBeam();
      if (this.state === 'beamFire' && this.t > 2.1) { this.beam = null; this.wantsBeam = false; this.set('idle'); w.emit('beamEnd', {}); }
    }
    this.pillars.forEach((q) => { q.flash = Math.max(0, q.flash - dt); });
  }

  startSmash(p, dist) {
    this.set('smash');
    const w = this.world, d = Math.min(Math.max(dist, 4.5), 15);
    const x = this.x + Math.sin(Math.atan2(p.x - this.x, p.z - this.z)) * d, z = this.z + Math.cos(Math.atan2(p.x - this.x, p.z - this.z)) * d;
    this.smashAt = { x, z };
    w.combat.telegraph({ shape: 'circle', x, y: this.floorY, z, r: 4.2, dur: 0.95, done: () => { if (this.alive) { w.combat.blast(x, this.floorY, z, 4.2, 24, { boss: true }); w.emit('bossSlam', { boss: this }); } } });
    w.emit('windup', { x: this.x, y: this.y, z: this.z, type: 'boss' });
  }

  startMortar(p) {
    this.set('mortar');
    const w = this.world;
    for (let i = 0; i < 5; i++) {
      const a = w.rng() * TAU, d = i === 0 ? 0 : 3 + w.rng() * 6;
      const x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
      if (Math.hypot(x - this.x, z - this.z) > 24) continue;
      w.combat.telegraph({ shape: 'circle', x, y: this.floorY, z, r: 2.5, dur: 0.95 + i * 0.16, fall: true, done: () => this.alive && w.combat.blast(x, this.floorY, z, 2.5, 16) });
    }
    w.emit('bossMortar', { boss: this });
  }

  fireBeam() {
    const w = this.world, s = Math.sin(this.beamYaw), c = Math.cos(this.beamYaw);
    let len = 30, hit = null;
    for (const q of this.pillars) {
      const k = pointSegment(q.x, q.z, this.x, this.z, this.x + s * 30, this.z + c * 30);
      if (k.d < 1.35 && k.t * 30 < len) { len = k.t * 30; hit = q; }
    }
    this.beam = { len, yaw: this.beamYaw, y: this.floorY + 1.3, hit };
    if (hit && hit.on) {
      hit.flash = 1; this.pillars.forEach((q) => { q.on = false; });
      this.reflect = { from: { x: hit.x, y: hit.y + 1.3, z: hit.z }, t: w.time };
      this.beam = null; this.wantsBeam = false; this.yaw = this.beamYaw;
      w.emit('beamReflect', { x: hit.x, y: hit.y + 1.5, z: hit.z, boss: this });
      this.expose(8.5);
      return;
    }
    if (w.combat.lineHits(this.x + s * 3, this.z + c * 3, this.x + s * len, this.z + c * len, 0.8, this.floorY, this.floorY + 2.4)) w.player.damage(22, this, w);
  }

  onPhase() { this.pillars.forEach((q) => { q.on = false; }); this.wantsBeam = false; this.beam = null; }
  onDefeat() { this.beam = null; this.body.active = false; }
}
