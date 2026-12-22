import { Boss } from '../Boss.js';
import { TAU, damp, dampAngle, angleTo } from '../../utils/math.js';

const ARENA = 24;

/**
 * VAEL, THE HOLLOW REGENT — three acts, three questions.
 *  1  Crown   return his echoes with the blade; each one breaks a crown shard
 *  2  Storm   ride the updrafts and cut the anchors on the spires
 *  3  Duel    strike into his lunge to break his guard
 */
export class Vael extends Boss {
  constructor(world, def) {
    super(world, def, { name: 'VAEL', title: 'The Hollow Regent', kind: 'vael', hp: 660, phases: 3 });
    this.shards = 3; this.guard = 3; this.n = 0; this.orbit = 0; this.lift = 3.2; this.y = def.y + this.lift;
    this.anchors = [0, 1, 2].map((i) => {
      const a = (i / 3) * TAU + Math.PI / 3;
      const x = def.x + Math.sin(a) * 17, z = def.z + Math.cos(a) * 17;
      world.physics.add({ id: `spire${i}`, kind: 'cyl', x, z, r: 2.5, y: def.y + 7, h: 9, mat: 'none', unsafe: true });
      const up = { x: def.x + Math.sin(a) * 12.4, z: def.z + Math.cos(a) * 12.4, r: 1.9, y0: def.y - 1, y1: def.y + 9.5, speed: 10.5, active: false };
      world.updrafts.push(up);
      return { i, x, z, y: def.y + 8.2, on: false, up, id: `${this.id}a${i}` };
    });
  }

  get floats() { return true; }
  get aimY() { return this.y + 1.3; }
  core() { return { x: this.x, y: this.y + 1.3, z: this.z, r: 1.3, ry: 1.7 }; }

  targets() {
    const t = super.targets();
    for (const a of this.anchors) {
      if (a.on) t.push({ id: a.id, x: a.x, y: a.y, z: a.z, r: 1.0, ry: 1.4, hit: () => this.cutAnchor(a) });
    }
    return t;
  }

  hurt(dmg, src) {
    if (!this.exposed && src?.deflected && this.active) {
      if (this.phase === 1 && this.shards > 0) {
        this.shards--; this.flash = 0.2;
        this.world.emit('crownBreak', { x: this.x, y: this.y + 3, z: this.z, left: this.shards });
        if (this.shards === 0) this.expose(8);
      } else if (this.phase === 3) this.breakGuard();
      return;
    }
    super.hurt(dmg, src);
  }

  steps() { return [this.phase === 2 ? this.anchors.filter((q) => !q.on).length : 3 - (this.phase === 1 ? this.shards : this.guard), 3]; }
  tip() { return ['Swing at the pale orbs to send them back', 'Cut the three anchors with your blade or bolts', 'Swing as he lunges to break his guard'][this.phase - 1]; }

  cutAnchor(a) {
    a.on = false; a.up.active = false;
    const left = this.anchors.filter((q) => q.on).length;
    this.world.emit('anchorCut', { x: a.x, y: a.y, z: a.z, left });
    if (left === 0) this.expose(9);
  }

  breakGuard() {
    if (this.guard <= 0) return;
    this.guard--; this.flash = 0.2;
    this.world.emit('crownBreak', { x: this.x, y: this.y + 1.5, z: this.z, left: this.guard });
    if (this.guard <= 0) this.expose(8);
  }

  think(dt) {
    const w = this.world, p = w.player;
    const dx = p.x - this.x, dz = p.z - this.z, dist = Math.hypot(dx, dz), face = Math.atan2(dx, dz);
    if (this.state !== 'lunge') this.yaw = dampAngle(this.yaw, face, 6, dt);
    if (this.phase < 3) this.drift(dt); else this.lift = damp(this.lift, 0, 4, dt);
    this.y = damp(this.y, this.floorY + this.lift, 5, dt);

    if (this.state === 'idle') {
      if (this.phase === 3 && dist > 5) { this.x += Math.sin(face) * 3.4 * dt; this.z += Math.cos(face) * 3.4 * dt; this.clampPos(); }
      if (this.t < (this.phase === 1 ? 1.1 : this.phase === 2 ? 1.5 : 0.85)) return;
      this.n++;
      if (this.phase === 1) { if (this.n % 3 === 0) this.lances(p, 3); else this.echoes(2); }
      else if (this.phase === 2) { if (this.n % 3 === 0) this.echoes(1); else this.storm(p, 3); }
      else if (this.n % 4 === 3) this.nova(); else if (this.n % 4 === 0) this.lances(p, 4); else this.windLunge();
    } else if (this.state === 'cast' && this.t > this.castFor) this.set('idle');
    else if (this.state === 'windLunge') {
      this.tele.yaw = this.yaw;
      if (this.t > 0.8) { this.set('lunge'); this.lungeDist = Math.min(dist + 3, 17); this.gone = 0; this.done_ = false; w.emit('enemySwing', { x: this.x, y: this.y, z: this.z }); }
    } else if (this.state === 'lunge') {
      const v = 27 * dt; this.gone += v;
      this.x += Math.sin(this.yaw) * v; this.z += Math.cos(this.yaw) * v; this.clampPos();
      if (!this.done_ && dist < 3.6) {
        const facing = Math.abs(angleTo(p.yaw, Math.atan2(this.x - p.x, this.z - p.z))) < 1.7;
        if (p.attacking && p.t < 0.34 * w.ease && facing) {
          this.done_ = true; p.invuln = Math.max(p.invuln, 0.5);
          w.emit('clash', { x: (this.x + p.x) / 2, y: p.y + 1.3, z: (this.z + p.z) / 2 });
          this.breakGuard();
          if (this.state === 'lunge') this.set('stagger');
          return;
        }
        if (dist < 2.1) { this.done_ = p.damage(24, this, w); }
      }
      if (this.gone >= this.lungeDist) this.set('stagger');
    } else if (this.state === 'stagger' && this.t > 0.75) this.set('idle');
  }

  drift(dt) {
    this.orbit += dt * 0.32;
    const r = this.phase === 1 ? 10 : 0;
    this.lift = damp(this.lift, this.phase === 1 ? 3.2 : 13, 1.5, dt);
    this.x = damp(this.x, this.cx + Math.sin(this.orbit) * r, 1.6, dt); this.z = damp(this.z, this.cz + Math.cos(this.orbit) * r, 1.6, dt);
  }

  clampPos() {
    const dx = this.x - this.cx, dz = this.z - this.cz, d = Math.hypot(dx, dz);
    if (d > ARENA - 2) { this.x = this.cx + (dx / d) * (ARENA - 2); this.z = this.cz + (dz / d) * (ARENA - 2); }
  }

  cast(sec) { this.set('cast'); this.castFor = sec; this.world.emit('windup', { x: this.x, y: this.y, z: this.z, type: 'boss' }); }

  /** Slow pale orbs: the ones worth hitting back. */
  echoes(n) {
    this.cast(0.9 + n * 0.75);
    const w = this.world;
    for (let i = 0; i < n; i++) {
      w.combat.spawn({
        team: 'enemy', kind: 'echo', owner: this, x: this.x, y: this.y + 3.4, z: this.z, vx: 0, vy: 0, vz: 0, hang: [(i - (n - 1) / 2) * 1.8, 3.4, 0],
        dmg: 16, r: 0.55, life: 6, homing: 2.2, wait: 0.8 + i * 0.75,
        release: (s) => { const p = w.player, l = Math.hypot(p.x - s.x, p.y + 1 - s.y, p.z - s.z) || 1, v = 12; s.vx = ((p.x - s.x) / l) * v; s.vy = ((p.y + 1 - s.y) / l) * v; s.vz = ((p.z - s.z) / l) * v; w.emit('enemyShoot', { x: s.x, y: s.y, z: s.z }); },
      });
    }
  }

  lances(p, n) {
    this.cast(1.2 + n * 0.28);
    const w = this.world;
    for (let i = 0; i < n; i++) {
      const yaw = i * (Math.PI / n) + w.rng() * 0.5, L = 14;
      const x = p.x + p.vx * 0.12 * i - Math.sin(yaw) * L, z = p.z + p.vz * 0.12 * i - Math.cos(yaw) * L;
      w.combat.telegraph({
        shape: 'line', x, y: this.floorY, z, yaw, len: L * 2, width: 1.7, dur: 0.95 + i * 0.28, clip: { x: this.cx, z: this.cz, r: ARENA },
        done: (g) => { if (!this.alive) return; w.emit('lance', { x: g.x, y: this.floorY, z: g.z, yaw, len: L * 2 }); if (w.combat.lineHits(g.x, g.z, g.x + Math.sin(yaw) * L * 2, g.z + Math.cos(yaw) * L * 2, 0.7, this.floorY - 0.5, this.floorY + 3)) w.player.damage(18, { x: g.x, z: g.z }, w); },
      });
    }
  }

  storm(p, n) {
    this.cast(1.4);
    const w = this.world;
    for (let i = 0; i < n; i++) {
      const a = w.rng() * TAU, d = i ? 3 + w.rng() * 7 : 0;
      const x = p.x + p.vx * 0.3 + Math.sin(a) * d, z = p.z + p.vz * 0.3 + Math.cos(a) * d;
      if (Math.hypot(x - this.cx, z - this.cz) > ARENA) continue;
      w.combat.telegraph({ shape: 'circle', x, y: this.floorY, z, r: 2.6, dur: 1.0 + i * 0.2, done: () => { if (!this.alive) return; w.emit('lightning', { x, y: this.floorY, z }); w.combat.blast(x, this.floorY, z, 2.6, 16, { silent: true }); } });
    }
  }

  nova() {
    this.cast(1.6);
    const w = this.world;
    w.combat.telegraph({ shape: 'circle', x: this.x, y: this.floorY, z: this.z, r: 4.5, dur: 0.9, done: () => { if (!this.alive) return; w.combat.blast(this.x, this.floorY, this.z, 4.5, 20, { boss: true }); w.combat.wave({ x: this.x, y: this.floorY, z: this.z, r: 4, speed: 13, max: 26, dmg: 16 }); w.emit('bossSlam', { boss: this }); } });
  }

  windLunge() {
    this.set('windLunge');
    this.tele = this.world.combat.telegraph({ shape: 'line', follow: this, x: this.x, y: this.floorY, z: this.z, yaw: this.yaw, len: 16, width: 2.4, dur: 0.8 });
    this.world.emit('bossCharge', { boss: this });
  }

  whileExposed(dt) { this.y = damp(this.y, this.floorY, 6, dt); const dx = this.x - this.cx, dz = this.z - this.cz; if (Math.hypot(dx, dz) > 20) { this.x -= dx * dt; this.z -= dz * dt; } }
  whilePhase(dt) { if (this.phase === 2) this.drift(dt); else this.lift = damp(this.lift, 0, 4, dt); this.y = damp(this.y, this.floorY + this.lift, 3, dt); }

  arm() {
    if (this.phase === 1) this.shards = 3;
    if (this.phase === 2) { this.anchors.forEach((a) => { a.on = true; a.up.active = true; }); this.world.emit('hint', { text: 'Three anchors hold him aloft. Ride the updrafts, or shoot them from the ground.' }); }
    if (this.phase === 3) { this.guard = 3; this.world.emit('hint', { text: 'Swing into his lunge as it reaches you. Break his guard.' }); }
  }
  onPhase() { this.arm(); }
  onRecover() { this.arm(); }
  onDefeat() { this.anchors.forEach((a) => { a.on = false; a.up.active = false; }); }
}
