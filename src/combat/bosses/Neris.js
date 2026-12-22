import { Boss } from '../Boss.js';
import { TAU, damp, dampAngle } from '../../utils/math.js';

const BELL_R = 14.5;

/**
 * NERIS, THE TIDE KEEPER — a drowned lantern that answers to its own bells.
 * One bell glows at a time. Strike it, by blade or bolt, before the glow moves on;
 * enough true notes and the glass around its light gives way.
 */
export class Neris extends Boss {
  constructor(world, def) {
    super(world, def, { name: 'NERIS', title: 'The Tide Keeper', kind: 'neris', hp: 560, phases: 3 });
    this.y = def.y + 1.4; this.rung = 0; this.n = 0; this.orbit = 0; this.lit = null; this.gap = 1.2;
    this.bells = [0, 1, 2, 3].map((i) => {
      const a = (i / 4) * TAU + Math.PI / 4, b = { i, id: `${this.id}bell${i}`, x: def.x + Math.sin(a) * BELL_R, z: def.z + Math.cos(a) * BELL_R, y: def.y, glow: 0, swing: 0 };
      world.physics.add({ id: `bell${i}`, kind: 'cyl', x: b.x, z: b.z, r: 0.7, y: def.y + 3.4, h: 4, mat: 'none', noStand: true, seeThrough: true });
      return b;
    });
  }

  get need() { return this.phase === 1 ? 2 : 3; }
  get floats() { return true; }
  get aimY() { return this.y + 1.5; }
  core() { return { x: this.x, y: this.y + 1.5, z: this.z, r: 1.9, ry: 2.2 }; }
  steps() { return [this.rung, this.need]; }
  tip() { return 'Strike the glowing bell before it fades'; }

  targets() {
    const t = super.targets();
    if (this.active && this.lit && !this.exposed) t.push({ id: `${this.lit.id}:${this.n2}`, x: this.lit.x, y: this.lit.y + 1.9, z: this.lit.z, r: 1.1, ry: 1.9, hit: () => this.ring(this.lit) });
    return t;
  }

  ring(b) {
    if (!b || this.lit !== b) return;
    b.glow = 0; b.swing = 1; this.lit = null; this.gap = 0.9; this.last = b.i; this.rung++;
    this.world.emit('pillar', { x: b.x, y: b.y + 2.4, z: b.z, n: this.rung });
    if (this.rung >= this.need) { this.rung = 0; this.world.emit('crownBreak', { x: this.x, y: this.y + 2, z: this.z, left: 0 }); this.expose(8.5); }
  }

  stepBells(dt) {
    const p = this.world.player;
    for (const b of this.bells) b.swing = Math.max(0, b.swing - dt * 0.6);
    if (this.lit) { if ((this.lit.glow -= dt) <= 0) { this.last = this.lit.i; this.lit.glow = 0; this.lit = null; this.gap = 0.8; } return; }
    if ((this.gap -= dt) > 0) return;
    // Light one within reach, never the one that just rang.
    const l = this.bells.filter((b) => b.i !== this.last).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    this.lit = l[this.world.rng() < 0.7 ? 0 : 1]; this.lit.glow = this.span = 8 * this.world.ease; this.n2 = (this.n2 || 0) + 1;
    this.world.emit('bellLit', { x: this.lit.x, y: this.lit.y + 2, z: this.lit.z });
  }

  think(dt) {
    const w = this.world, p = w.player, face = Math.atan2(p.x - this.x, p.z - this.z);
    this.stepBells(dt); this.yaw = dampAngle(this.yaw, face, 3, dt); this.orbit += dt * 0.35;
    this.x = damp(this.x, this.cx + Math.sin(this.orbit) * 5, 1, dt); this.z = damp(this.z, this.cz + Math.cos(this.orbit) * 5, 1, dt); this.y = damp(this.y, this.floorY + 1.4, 3, dt);
    if (this.state === 'idle' && this.t > 1.5 - this.phase * 0.15) {
      const k = this.n++ % 3;
      if (k === 0) this.orbs(1 + this.phase); else if (k === 1) this.tide(); else this.geysers(p, 2 + this.phase);
    } else if (this.state === 'cast' && this.t > this.castFor) this.set('idle');
  }
  cast(sec) { this.set('cast'); this.castFor = sec; this.world.emit('windup', { x: this.x, y: this.y, z: this.z, type: 'boss' }); }

  orbs(n) {
    this.cast(1.2 + n * 0.45);
    const w = this.world;
    for (let i = 0; i < n; i++) w.combat.spawn({
      team: 'enemy', kind: 'echo', owner: this, x: this.x, y: this.y + 3, z: this.z, vx: 0, vy: 0, vz: 0, hang: [Math.sin((i / n) * TAU) * 2.2, 2.2, Math.cos((i / n) * TAU) * 2.2], dmg: 13, r: 0.45, life: 5, homing: 1.4, wait: 0.8 + i * 0.45,
      release: (s) => { const p = w.player, l = Math.hypot(p.x - s.x, p.y + 1 - s.y, p.z - s.z) || 1; s.vx = ((p.x - s.x) / l) * 11; s.vy = ((p.y + 1 - s.y) / l) * 11; s.vz = ((p.z - s.z) / l) * 11; w.emit('enemyShoot', { x: s.x, y: s.y, z: s.z }); },
    });
  }
  tide() {
    this.cast(1.7);
    const w = this.world, x = this.x, z = this.z;
    w.combat.telegraph({ shape: 'circle', x, y: this.floorY, z, r: 3.4, dur: 0.95, done: () => { if (!this.alive) return; w.combat.wave({ x, y: this.floorY, z, r: 3, speed: 10.5 + this.phase, max: 27, dmg: 15 }); w.emit('bossSlam', { boss: this }); } });
  }
  geysers(p, n) {
    this.cast(1.5);
    const w = this.world;
    for (let i = 0; i < n; i++) {
      const a = w.rng() * TAU, d = i ? 3 + w.rng() * 5 : 0, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
      if (Math.hypot(x - this.cx, z - this.cz) > 22) continue;
      w.combat.telegraph({ shape: 'circle', x, y: this.floorY, z, r: 2.4, dur: 1 + i * 0.18, done: () => { if (this.alive) { w.combat.blast(x, this.floorY, z, 2.4, 15); w.emit('geyser', { x, y: this.floorY, z }); } } });
    }
  }

  whileExposed(dt) { this.y = damp(this.y, this.floorY + 0.2, 5, dt); this.bells.forEach((b) => { b.swing = Math.max(0, b.swing - dt * 0.6); }); }
  reset() { if (this.lit) this.lit.glow = 0; this.lit = null; this.rung = 0; this.gap = 1; }
  onPhase() { this.reset(); }
  onRecover() { this.reset(); }
  onDefeat() { this.reset(); }
}
