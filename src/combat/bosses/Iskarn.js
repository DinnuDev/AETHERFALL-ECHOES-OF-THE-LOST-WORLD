import { Boss } from '../Boss.js';
import { TAU, damp, dampAngle, turnToward } from '../../utils/math.js';

const ARENA = 22;

/**
 * ISKARN, THE WINTER CHOIR — a walking glacier fed by three ice hearts.
 * Break all three and the frost around its chest cracks open. It answers with
 * great leaps, slams and fans of splintered ice.
 */
export class Iskarn extends Boss {
  constructor(world, def) {
    super(world, def, { name: 'ISKARN', title: 'The Winter Choir', kind: 'iskarn', hp: 620, phases: 3 });
    this.vx = 0; this.vz = 0; this.n = 0; this.y = def.y;
    this.hearts = [0, 1, 2].map((i) => {
      const a = (i / 3) * TAU + Math.PI / 3;
      return { i, id: `${this.id}h${i}`, x: def.x + Math.sin(a) * 14, z: def.z + Math.cos(a) * 14, y: def.y, hp: 36, max: 36, flash: 0 };
    });
    this.body = world.physics.add({ id: 'iskarnBody', kind: 'cyl', x: def.x, z: def.z, r: 1.5, y: def.y + 4, h: 5, mat: 'none', noStand: true, seeThrough: true });
  }

  get aimY() { return this.y + 2.4; }
  core() { return { x: this.x, y: this.y + 2.2, z: this.z, r: 1.7, ry: 2.4 }; }
  steps() { return [this.hearts.filter((h) => h.hp <= 0).length, 3]; }
  tip() { return 'Break the three ice hearts'; }

  targets() {
    const t = super.targets();
    if (this.active && !this.exposed) for (const h of this.hearts) if (h.hp > 0) t.push({ id: h.id, x: h.x, y: h.y + 1.5, z: h.z, r: 0.9, ry: 1.6, hit: (d) => this.crack(h, d) });
    return t;
  }
  crack(h, d) {
    if (h.hp <= 0) return;
    h.hp -= d; h.flash = 0.15; this.world.emit('enemyHit', { x: h.x, y: h.y + 1.5, z: h.z, dmg: d, type: 'heart' });
    if (h.hp > 0) return;
    const left = this.hearts.filter((q) => q.hp > 0).length; this.world.emit('anchorCut', { x: h.x, y: h.y + 1.5, z: h.z, left }); this.world.dropHealth(h.x, h.y + 1, h.z, 1);
    if (!left) this.expose(9);
  }

  think(dt) {
    const w = this.world, p = w.player, dx = p.x - this.x, dz = p.z - this.z, dist = Math.hypot(dx, dz), face = Math.atan2(dx, dz);
    this.hearts.forEach((h) => { h.flash = Math.max(0, h.flash - dt); });
    if (this.state === 'idle') {
      this.yaw = turnToward(this.yaw, face, 2.4 * dt); const sp = dist > 4 ? 2.4 + this.phase * 0.3 : 0;
      this.vx = damp(this.vx, Math.sin(this.yaw) * sp, 5, dt); this.vz = damp(this.vz, Math.cos(this.yaw) * sp, 5, dt);
      if (this.t > 1.5 - this.phase * 0.12) { this.n++; if (dist < 5.5) this.slam(); else if (this.n % 2) this.fan(face); else this.leap(p); }
    } else if (this.state === 'leap') {
      const k = Math.min(1, this.t / 1.1); this.vx = this.vz = 0; this.x = this.from.x + (this.to.x - this.from.x) * k; this.z = this.from.z + (this.to.z - this.from.z) * k; this.y = this.floorY + Math.sin(k * Math.PI) * 6; this.yaw = dampAngle(this.yaw, face, 4, dt);
      if (this.t > 1.9) this.set('idle');
    } else { this.vx = damp(this.vx, 0, 8, dt); this.vz = damp(this.vz, 0, 8, dt); if (this.t > (this.state === 'fan' ? 1.7 : 1.6)) this.set('idle'); }
    this.move(dt);
  }

  move(dt) {
    this.x += this.vx * dt; this.z += this.vz * dt; if (this.state !== 'leap') this.y = damp(this.y, this.floorY, 14, dt);
    const dx = this.x - this.cx, dz = this.z - this.cz, d = Math.hypot(dx, dz), m = ARENA - 2; if (d > m) { this.x = this.cx + (dx / d) * m; this.z = this.cz + (dz / d) * m; }
    this.body.x = this.x; this.body.z = this.z; this.body.active = this.y < this.floorY + 1;
  }
  windup() { this.world.emit('windup', { x: this.x, y: this.y, z: this.z, type: 'boss' }); }

  slam() {
    this.set('slam'); this.windup(); const w = this.world;
    w.combat.telegraph({ shape: 'circle', x: this.x, y: this.floorY, z: this.z, r: 5, dur: 0.95, done: () => { if (!this.alive || this.exposed) return; w.combat.blast(this.x, this.floorY, this.z, 5, 19, { boss: true }); w.emit('bossSlam', { boss: this }); } });
  }
  leap(p) {
    let x = p.x, z = p.z; const k = Math.hypot(x - this.cx, z - this.cz); if (k > ARENA - 3) { x = this.cx + ((x - this.cx) / k) * (ARENA - 3); z = this.cz + ((z - this.cz) / k) * (ARENA - 3); }
    this.set('leap'); this.from = { x: this.x, z: this.z }; this.to = { x, z }; this.windup(); const w = this.world;
    w.combat.telegraph({ shape: 'circle', x, y: this.floorY, z, r: 4.4, dur: 1.1, done: () => { if (!this.alive || this.exposed) return; w.combat.blast(x, this.floorY, z, 4.4, 21, { boss: true }); w.emit('bossSlam', { boss: this }); if (this.phase >= 2) w.combat.wave({ x, y: this.floorY, z, r: 4, speed: 11.5, max: 18, dmg: 13 }); } });
  }
  fan(face) {
    this.set('fan'); this.windup(); const w = this.world, n = 3 + this.phase;
    for (let i = 0; i < n; i++) w.combat.spawn({
      team: 'enemy', kind: 'shard', owner: this, x: this.x, y: this.y + 3, z: this.z, vx: 0, vy: 0, vz: 0, hang: [0, 3 + Math.abs(i - (n - 1) / 2) * 0.3, 0], dmg: 12, r: 0.35, life: 2.4, wait: 0.75,
      release: (s) => { const a = Math.atan2(w.player.x - s.x, w.player.z - s.z) + (i - (n - 1) / 2) * 0.24; s.y = this.floorY + 1.3; s.vx = Math.sin(a) * 15; s.vz = Math.cos(a) * 15; if (!i) w.emit('enemyShoot', { x: s.x, y: s.y, z: s.z }); },
    });
    this.yaw = face;
  }

  whileExposed(dt) { this.vx = this.vz = 0; this.move(dt); }
  whileRecover(dt) { this.move(dt); }
  whilePhase(dt) { this.vx = this.vz = 0; this.move(dt); }
  reset() { this.hearts.forEach((h) => { h.hp = h.max; h.flash = 0; }); }
  onPhase() { this.reset(); }
  onRecover() { this.reset(); }
  onDefeat() { this.body.active = false; this.hearts.forEach((h) => { h.hp = 0; }); }
}
