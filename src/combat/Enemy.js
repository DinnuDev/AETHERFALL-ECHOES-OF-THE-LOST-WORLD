import { dampAngle, angleTo, damp } from '../utils/math.js';

export const ENEMY = {
  // Quick melee pouncer; the first thing the garden sends.
  skitter: { hp: 40, r: 0.75, h: 1.1, speed: 4.6, dmg: 12, sight: 18, poise: 1 },
  // Hovering watcher; its bolts can be returned with the blade.
  sentry: { hp: 42, r: 0.7, h: 1.4, speed: 2.8, dmg: 12, sight: 28, hover: 1.6, poise: 1 },
  // Shield in front, reactor behind. Bait the charge, then punish.
  bulwark: { hp: 110, r: 1.15, h: 2.5, speed: 2.5, dmg: 22, sight: 20, poise: 5 },
  // Squats at a distance and lobs burning shells at where Kael stands.
  lobber: { hp: 46, r: 0.8, h: 1.4, speed: 2.4, dmg: 14, sight: 26, poise: 2 },
  // Blinks beside its prey and swings wide.
  revenant: { hp: 78, r: 0.7, h: 2.1, speed: 3.6, dmg: 18, sight: 24, poise: 2 },
};

let uid = 0;

export class Enemy {
  constructor(type, x, y, z, world, opts = {}) {
    const s = ENEMY[type];
    Object.assign(this, {
      id: `e${++uid}`, type, spec: s, world, x, y, z, home: { x, y, z }, yaw: opts.yaw ?? 0,
      vx: 0, vy: 0, vz: 0, r: s.r, h: s.h, hp: s.hp, maxHp: s.hp, dmg: s.dmg,
      state: 'spawn', t: 0, cd: 0.6 + world.rng() * 1.2, alive: true, flash: 0, stun: 0,
      grounded: true, ground: null, strafe: world.rng() < 0.5 ? -1 : 1, hitPlayer: false, bob: world.rng() * 6,
    });
  }

  get aimY() { return this.y + this.h * 0.55; }
  set(s) { this.state = s; this.t = 0; this.hitPlayer = false; }

  target() {
    return { id: this.id, x: this.x, y: this.y + this.h * 0.5, z: this.z, r: this.r, ry: this.h * 0.6, hit: (d, s) => this.hit(d, s), enemy: this };
  }

  hit(dmg, src) {
    if (!this.alive || this.state === 'spawn') return;
    const w = this.world, away = Math.atan2(this.x - src.x, this.z - src.z);
    if (this.type === 'bulwark' && this.state !== 'stunned' && !src.deflected && Math.abs(angleTo(this.yaw, away + Math.PI)) < 1.15) {
      w.emit('clang', { x: this.x - Math.sin(away) * this.r, y: this.aimY, z: this.z - Math.cos(away) * this.r });
      return;
    }
    this.hp -= dmg; this.flash = 0.14;
    w.emit('enemyHit', { x: this.x, y: this.aimY, z: this.z, dmg, heavy: src.heavy, type: this.type });
    if (this.hp <= 0) { this.die(); return; }
    if (this.spec.poise <= 2 || src.heavy) {
      const k = (src.heavy ? 8 : 4) / this.spec.poise;
      this.vx = Math.sin(away) * k; this.vz = Math.cos(away) * k;
      if (this.spec.poise === 1 || (src.heavy && this.spec.poise < 5)) this.set('flinch');
    }
  }

  die() {
    this.alive = false;
    this.tele && (this.tele.cancel = true);
    this.world.emit('enemyDeath', { x: this.x, y: this.aimY, z: this.z, type: this.type, enemy: this });
    this.world.dropFragments(this.x, this.y + 0.8, this.z, this.type === 'bulwark' ? 4 : 3);
    this.world.dropHealth(this.x, this.y + 0.8, this.z, this.type === 'bulwark' ? 2 : 1);
  }

  /** Step without walking off the platform. */
  walk(dx, dz, speed, dt) {
    const l = Math.hypot(dx, dz) || 1;
    const nx = dx / l, nz = dz / l;
    const g = this.world.physics.groundAt(this.x + nx * (this.r + 0.5), this.z + nz * (this.r + 0.5), this.y + 0.6);
    const ok = this.spec.hover || (g && this.y - g.y < 0.8);
    this.vx = damp(this.vx, ok ? nx * speed : 0, 10, dt); this.vz = damp(this.vz, ok ? nz * speed : 0, 10, dt);
    return ok;
  }

  step(dt) {
    const w = this.world, p = w.player, s = this.spec;
    this.t += dt; this.cd -= dt; this.flash = Math.max(0, this.flash - dt);
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), face = Math.atan2(dx, dz);
    const sees = d < s.sight && Math.abs(p.y - this.y) < 9 && !p.dead;

    if (this.state === 'spawn') { if (this.t > 0.7) this.set('idle'); return; }
    if (this.state === 'flinch') { this.vx = damp(this.vx, 0, 6, dt); this.vz = damp(this.vz, 0, 6, dt); if (this.t > 0.3) this.set('idle'); } else this[this.type](dt, { p, d, dx, dz, face, sees });

    // Keep a little room between fighters so they never stack.
    for (const o of w.enemies) {
      if (o === this || !o.alive) continue;
      const ex = this.x - o.x, ez = this.z - o.z, e = Math.hypot(ex, ez) || 1, m = this.r + o.r + 0.3;
      if (e < m) { this.x += (ex / e) * (m - e) * 0.3; this.z += (ez / e) * (m - e) * 0.3; }
    }
    if (s.hover) {
      this.x += this.vx * dt; this.z += this.vz * dt;
      const g = w.physics.groundAt(this.x, this.z, this.y + 3);
      const base = (g ? g.y : this.home.y) + s.hover + Math.sin(w.time * 2 + this.bob) * 0.2;
      this.y = damp(this.y, base, 4, dt);
      const hx = this.x - this.home.x, hz = this.z - this.home.z, hd = Math.hypot(hx, hz);
      if (hd > 12) { this.x = this.home.x + (hx / hd) * 12; this.z = this.home.z + (hz / hd) * 12; }
    } else {
      this.vy = Math.max(this.vy - 30 * dt, -30);
      const g = w.physics.groundAt(this.x + this.vx * dt * 2, this.z + this.vz * dt * 2, this.y + 0.7);
      if (this.grounded && (!g || this.y - g.y > 1)) { this.vx = 0; this.vz = 0; this.edge = true; } else this.edge = false;
      w.physics.move(this, dt);
      if (this.y < this.home.y - 12) { Object.assign(this, { x: this.home.x, y: this.home.y, z: this.home.z, vx: 0, vy: 0, vz: 0 }); }
    }
  }

  touch(reach, dmg = this.dmg) {
    const p = this.world.player;
    if (this.hitPlayer) return false;
    if (Math.hypot(p.x - this.x, p.z - this.z) < reach && Math.abs(p.y - this.y) < 2) { this.hitPlayer = p.damage(dmg, this, this.world); return this.hitPlayer; }
    return false;
  }

  skitter(dt, { d, dx, dz, face, sees }) {
    const w = this.world;
    if (this.state === 'idle') {
      if (!sees) { this.vx = damp(this.vx, 0, 6, dt); this.vz = damp(this.vz, 0, 6, dt); return; }
      this.yaw = dampAngle(this.yaw, face, 9, dt);
      if (d > 3.6) this.walk(dx, dz, this.spec.speed, dt);
      else this.walk(dz * this.strafe, -dx * this.strafe, 2.2, dt);
      if (d < 5 && this.cd <= 0 && w.takeAttackToken(this)) { this.set('wind'); w.emit('windup', { x: this.x, y: this.y, z: this.z, type: this.type }); }
    } else if (this.state === 'wind') {
      this.vx = damp(this.vx, 0, 12, dt); this.vz = damp(this.vz, 0, 12, dt);
      if (this.t < 0.35) this.yaw = dampAngle(this.yaw, face, 14, dt);
      if (this.t > 0.52) { this.set('pounce'); this.vy = 4.5; }
    } else if (this.state === 'pounce') {
      this.vx = Math.sin(this.yaw) * 11; this.vz = Math.cos(this.yaw) * 11;
      this.touch(1.35);
      if (this.t > 0.42) { this.set('idle'); this.cd = 1.3 + w.rng(); this.strafe *= -1; }
    }
  }

  sentry(dt, { p, d, dx, dz, face, sees }) {
    const w = this.world;
    this.yaw = dampAngle(this.yaw, face, 7, dt);
    if (this.state === 'idle') {
      if (!sees) { this.vx = damp(this.vx, 0, 4, dt); this.vz = damp(this.vz, 0, 4, dt); return; }
      const k = d > 13 ? 1 : d < 8 ? -1 : 0;
      this.walk(dx * k + dz * this.strafe * 0.7, dz * k - dx * this.strafe * 0.7, this.spec.speed, dt);
      if (this.cd <= 0 && w.takeAttackToken(this)) { this.set('wind'); w.emit('windup', { x: this.x, y: this.y, z: this.z, type: this.type }); }
    } else if (this.state === 'wind') {
      this.vx = damp(this.vx, 0, 6, dt); this.vz = damp(this.vz, 0, 6, dt);
      if (this.t > 0.75) {
        const y = this.y + 0.7, l = Math.hypot(dx, p.y + 1 - y, dz) || 1, sp = 13;
        w.combat.spawn({ team: 'enemy', kind: 'orb', owner: this, x: this.x + (dx / l) * 1, y, z: this.z + (dz / l) * 1, vx: (dx / l) * sp, vy: ((p.y + 1 - y) / l) * sp, vz: (dz / l) * sp, dmg: this.dmg, r: 0.32, life: 3.2, homing: 0.5 });
        w.emit('enemyShoot', { x: this.x, y, z: this.z });
        this.set('idle'); this.cd = 1.9 + w.rng() * 1.2; this.strafe *= -1;
      }
    }
  }

  lobber(dt, { p, d, dx, dz, face, sees }) {
    const w = this.world;
    this.yaw = dampAngle(this.yaw, face, 4, dt);
    if (this.state === 'idle') {
      if (!sees) { this.vx = damp(this.vx, 0, 6, dt); this.vz = damp(this.vz, 0, 6, dt); return; }
      const k = d < 6 ? -1 : d > 15 ? 1 : 0;
      this.walk(dx * k + dz * this.strafe * 0.4, dz * k - dx * this.strafe * 0.4, this.spec.speed, dt);
      if (this.cd <= 0 && w.takeAttackToken(this)) { this.set('wind'); w.emit('windup', { x: this.x, y: this.y, z: this.z, type: this.type }); }
    } else if (this.state === 'wind') {
      this.vx = damp(this.vx, 0, 9, dt); this.vz = damp(this.vz, 0, 9, dt);
      if (this.t > 0.6) {
        const x = p.x + p.vx * 0.3, z = p.z + p.vz * 0.3, g = w.physics.groundAt(x, z, p.y + 2);
        if (g) w.combat.telegraph({ shape: 'circle', x, y: g.y, z, r: 2.2, dur: 1.05, fall: true, hot: true, done: () => w.combat.blast(x, g.y, z, 2.2, this.dmg, { hot: true }) });
        w.emit('lob', { x: this.x, y: this.y + 1.4, z: this.z }); this.set('idle'); this.cd = 2.4 + w.rng() * 1.4; this.strafe *= -1;
      }
    }
  }

  bulwark(dt, { d, dx, dz, face, sees }) {
    const w = this.world;
    if (this.state === 'idle') {
      if (!sees) { this.vx = damp(this.vx, 0, 6, dt); this.vz = damp(this.vz, 0, 6, dt); return; }
      this.yaw = dampAngle(this.yaw, face, 2.6, dt);
      if (d > 4) this.walk(Math.sin(this.yaw), Math.cos(this.yaw), this.spec.speed, dt); else { this.vx = damp(this.vx, 0, 6, dt); this.vz = damp(this.vz, 0, 6, dt); }
      if (this.cd <= 0 && d < 13 && w.takeAttackToken(this)) {
        this.set('wind');
        this.tele = w.combat.telegraph({ shape: 'line', follow: this, x: this.x, y: this.y, z: this.z, yaw: this.yaw, len: 12, width: 2.6, dur: 0.95 });
        w.emit('windup', { x: this.x, y: this.y, z: this.z, type: this.type });
      }
    } else if (this.state === 'wind') {
      this.vx = damp(this.vx, 0, 10, dt); this.vz = damp(this.vz, 0, 10, dt);
      if (this.t < 0.6) this.yaw = dampAngle(this.yaw, face, 5, dt);
      this.tele.yaw = this.yaw;
      if (this.t > 0.95) this.set('charge');
    } else if (this.state === 'charge') {
      this.vx = Math.sin(this.yaw) * 14; this.vz = Math.cos(this.yaw) * 14;
      this.touch(1.9);
      if (this.t > 0.8 || this.edge || (this.wall && this.t > 0.1)) { this.set('stunned'); w.emit('slam', { x: this.x, y: this.y, z: this.z, r: 1.6 }); }
    } else if (this.state === 'stunned') {
      this.vx = damp(this.vx, 0, 9, dt); this.vz = damp(this.vz, 0, 9, dt);
      if (this.t > 2.3) { this.set('idle'); this.cd = 1.4 + w.rng(); }
    }
  }

  revenant(dt, { p, d, dx, dz, face, sees }) {
    const w = this.world;
    if (this.state === 'idle') {
      if (!sees) { this.vx = damp(this.vx, 0, 6, dt); this.vz = damp(this.vz, 0, 6, dt); return; }
      this.yaw = dampAngle(this.yaw, face, 8, dt);
      this.walk(dz * this.strafe + dx * (d > 9 ? 1 : 0), -dx * this.strafe + dz * (d > 9 ? 1 : 0), this.spec.speed, dt);
      if (this.cd <= 0 && w.takeAttackToken(this)) { this.set('fade'); w.emit('blink', { x: this.x, y: this.aimY, z: this.z }); }
    } else if (this.state === 'fade') {
      this.vx = 0; this.vz = 0;
      if (this.t > 0.38) {
        const a = p.yaw + Math.PI + (w.rng() - 0.5) * 1.4;
        for (const rr of [2.6, 1.8, 0]) {
          const nx = rr ? p.x + Math.sin(a) * rr : this.x, nz = rr ? p.z + Math.cos(a) * rr : this.z, g = w.physics.groundAt(nx, nz, p.y + 1.2);
          if (!rr || (g && Math.abs(g.y - p.y) < 1.6)) { this.x = nx; this.z = nz; if (g) this.y = g.y; break; }
        }
        this.yaw = Math.atan2(p.x - this.x, p.z - this.z);
        this.set('wind'); w.emit('blink', { x: this.x, y: this.aimY, z: this.z });
        this.tele = w.combat.telegraph({ shape: 'circle', x: this.x, y: this.y, z: this.z, r: 3.1, dur: 0.62 });
      }
    } else if (this.state === 'wind') {
      this.vx = damp(this.vx, 0, 10, dt); this.vz = damp(this.vz, 0, 10, dt);
      if (this.t > 0.62) { this.set('slash'); w.emit('enemySwing', { x: this.x, y: this.y, z: this.z }); }
    } else if (this.state === 'slash') {
      this.touch(3.1);
      if (this.t > 0.16) { this.set('rest'); this.cd = 1.7 + w.rng(); }
    } else if (this.state === 'rest' && this.t > 0.8) this.set('idle');
  }
}
