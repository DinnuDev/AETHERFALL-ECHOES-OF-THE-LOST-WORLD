import { clamp, damp, dampAngle } from '../utils/math.js';
import { stats } from './Skills.js';

export const TUNE = {
  walk: 3.0, run: 7.4, sprint: 11.2,
  groundAccel: 75, groundStop: 62, airAccel: 30, airStop: 6,
  gravity: 26, fallGravity: 35, maxFall: 32,
  jump: 10.6, doubleJump: 9.8, jumpCut: 0.5,
  coyote: 0.12, buffer: 0.14,
  dashSpeed: 25, dashTime: 0.19,
  dodgeSpeed: 12.5, dodgeTime: 0.42, dodgeInvuln: 0.32, dodgeCooldown: 0.35,
  boltSpeed: 42, boltDamage: 14, boltCooldown: 0.28,
  interactRange: 2.7,
};

/** Three-hit blade combo. Times are in seconds from the start of each swing. */
export const COMBO = [
  { dur: 0.36, on: 0.07, off: 0.2, dmg: 14, lunge: 6, chain: 0.2 },
  { dur: 0.36, on: 0.07, off: 0.2, dmg: 14, lunge: 6, chain: 0.2 },
  { dur: 0.52, on: 0.12, off: 0.28, dmg: 24, lunge: 8.5, chain: 0.4, heavy: true },
];

export const emptyIntent = () => ({
  mx: 0, mz: 0, jump: false, jumpHeld: false, dash: false, sprint: false, dodge: false,
  attack: false, fire: false, aiming: false, aim: null, interact: false,
});

/** Kael's simulation: input intent in, position and state out. Knows nothing about rendering. */
export class Player {
  constructor(spawn, upgrades = {}, skills = {}) {
    Object.assign(this, {
      x: spawn.x, y: spawn.y, z: spawn.z, yaw: spawn.yaw ?? Math.PI,
      vx: 0, vy: 0, vz: 0, r: 0.42, h: 1.85,
      grounded: true, ground: null, impact: 0, wall: null,
      state: 'move', t: 0, combo: 0, comboT: 0, swing: 0, hitSet: new Set(),
      jumps: 0, coyoteT: 0, jumpBuf: 0, attackBuf: 0,
      dashCd: 0, dodgeCd: 0, boltCd: 0, invuln: 0, sprinting: false,
      airDash: true, shootT: 0, aiming: false, hurtT: 0, interactT: 0, updraft: false, god: false,
    });
    this.applyUpgrades(upgrades, skills); this.wind = this.winds;
    this.hp = this.maxHp; this.energy = this.maxEnergy;
    this.safe = { x: this.x, y: this.y, z: this.z };
    this.safeT = 0;
  }

  applyUpgrades(relics, skills) { Object.assign(this, stats(relics, skills)); }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get attacking() { return this.state === 'attack'; }
  /** True while the blade edge is live. */
  get bladeLive() {
    const c = COMBO[this.combo];
    return this.state === 'attack' && this.t >= c.on && this.t <= c.off;
  }
  get dead() { return this.state === 'dead'; }

  set(state) { this.state = state; this.t = 0; }

  step(dt, intent, world) {
    const T = TUNE, emit = world.emit.bind(world);
    this.t += dt;
    for (const k of ['dashCd', 'dodgeCd', 'boltCd', 'invuln', 'jumpBuf', 'attackBuf', 'shootT', 'hurtT', 'comboT', 'interactT']) {
      if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    }
    this.energy = Math.min(this.maxEnergy, this.energy + this.regen * dt);
    if (this.dead || this.state === 'victory') {
      this.vx = damp(this.vx, 0, 8, dt); this.vz = damp(this.vz, 0, 8, dt);
      this.vy = Math.max(this.vy - T.fallGravity * dt, -T.maxFall);
      world.physics.move(this, dt);
      return;
    }

    if (this.hearth && this.hp < this.maxHp * 0.4) this.heal(3 * dt);
    if (intent.jump) this.jumpBuf = T.buffer;
    if (intent.attack) this.attackBuf = 0.22;
    this.aiming = !!intent.aiming;

    let mx = intent.mx, mz = intent.mz;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const push = Math.min(1, ml);

    this.updraft = world.updraftAt(this);
    if (this.grounded) { this.coyoteT = T.coyote; this.jumps = 0; this.airDash = true; } else this.coyoteT = Math.max(0, this.coyoteT - dt);

    const swing = COMBO[this.combo];
    const free = this.state === 'move' || (this.state === 'attack' && this.t > swing.off);

    // Evade: dash travels far and works in the air; dodge is a grounded roll with longer protection.
    if (intent.dash && this.dashCd <= 0 && this.energy >= this.dashCost && this.state !== 'dash' && (this.grounded || this.airDash)) {
      const yaw = push > 0.15 ? Math.atan2(mx, mz) : this.yaw;
      this.set('dash'); this.yaw = yaw; this.evadeYaw = yaw;
      this.dashCd = this.dashEvery; this.energy -= this.dashCost; this.invuln = Math.max(this.invuln, 0.24);
      if (!this.grounded) this.airDash = false;
      this.vy = 0; this.sprinting = true;
      emit('dash', { x: this.x, y: this.y, z: this.z, yaw });
    } else if (intent.dodge && this.dodgeCd <= 0 && this.grounded && (free || this.state === 'attack')) {
      const yaw = push > 0.15 ? Math.atan2(mx, mz) : this.yaw + Math.PI;
      this.set('dodge'); this.evadeYaw = yaw; this.backstep = push <= 0.15;
      if (!this.backstep) this.yaw = yaw;
      this.dodgeCd = T.dodgeTime + T.dodgeCooldown; this.invuln = Math.max(this.invuln, T.dodgeInvuln);
      emit('dodge', { x: this.x, y: this.y, z: this.z });
    }

    // Jump, buffered and with a short grace period after leaving a ledge.
    if (this.jumpBuf > 0 && this.state !== 'hurt') {
      if (this.coyoteT > 0 && this.jumps === 0) this.jump(T.jump, 1, emit);
      else if (this.jumps < 2 && this.state !== 'dash') this.jump(T.doubleJump, 2, emit);
    }
    if (!intent.jumpHeld && this.vy > 4 && this.jumps === 1 && !this.cut && !this.updraft) { this.vy *= T.jumpCut + 0.15; this.cut = true; }

    if (this.attackBuf > 0 && !this.aiming) {
      const chain = this.state === 'attack' && this.t >= swing.chain;
      if (this.state === 'move' || chain) {
        this.combo = chain || this.comboT > 0 ? (this.combo + 1) % 3 : 0;
        this.attackBuf = 0; this.set('attack'); this.swing++; this.hitSet.clear();
        const c = COMBO[this.combo];
        this.comboT = c.dur + 0.35;
        const foe = world.aimAssist(this, 5.5, 1.3);
        if (foe) this.yaw = Math.atan2(foe.x - this.x, foe.z - this.z);
        else if (push > 0.15) this.yaw = Math.atan2(mx, mz);
        const gap = foe ? Math.max(0, Math.hypot(foe.x - this.x, foe.z - this.z) - foe.r - 1.1) : 1;
        this.lunge = Math.min(c.lunge, gap * 7);
        if (!this.grounded && this.vy < 3) this.vy = 3;
        emit('swing', { combo: this.combo });
      }
    }

    if ((intent.fire || (this.aiming && intent.attack)) && this.boltCd <= 0 && this.state !== 'hurt' && this.state !== 'dash') {
      this.attackBuf = 0;
      if (this.energy >= this.boltCost) this.fire(intent, world);
      else { this.boltCd = 0.3; emit('noEnergy'); }
    }

    if (intent.interact && this.interactT <= 0 && world.interact(this)) this.interactT = 0.4;

    // Horizontal motion
    let gravity = this.vy > 0 ? T.gravity : T.fallGravity;
    if (this.state === 'dash') {
      this.vx = Math.sin(this.evadeYaw) * T.dashSpeed; this.vz = Math.cos(this.evadeYaw) * T.dashSpeed;
      gravity = 0;
      if (this.t >= T.dashTime) { this.vx *= 0.42; this.vz *= 0.42; this.set('move'); }
    } else if (this.state === 'dodge') {
      const k = 1 - Math.pow(this.t / T.dodgeTime, 2) * 0.75;
      this.vx = Math.sin(this.evadeYaw) * T.dodgeSpeed * k; this.vz = Math.cos(this.evadeYaw) * T.dodgeSpeed * k;
      if (this.t >= T.dodgeTime) this.set('move');
    } else if (this.state === 'hurt') {
      this.vx = damp(this.vx, 0, 5, dt); this.vz = damp(this.vz, 0, 5, dt);
      if (this.t > 0.32) this.set('move');
    } else {
      this.sprinting = (intent.sprint || this.sprinting) && push > 0.6 && intent.sprint && !this.aiming;
      let top = this.sprinting ? T.sprint : push < 0.55 ? T.walk : T.run;
      if (this.aiming) top = T.walk * 1.25;
      if (this.state === 'attack') {
        const live = this.t < swing.off;
        top = this.grounded ? (live ? 0 : T.walk) : T.run * 0.7;
        if (this.grounded && live) {
          this.vx = damp(this.vx, Math.sin(this.yaw) * this.lunge, 22, dt);
          this.vz = damp(this.vz, Math.cos(this.yaw) * this.lunge, 22, dt);
        }
        if (this.t >= swing.dur) this.set('move');
      }
      if (!(this.state === 'attack' && this.grounded && this.t < swing.off)) {
        const rate = push > 0.05 ? (this.grounded ? T.groundAccel : T.airAccel) : this.grounded ? T.groundStop : T.airStop;
        const wx = push > 0.05 ? (mx / push) * top : 0, wz = push > 0.05 ? (mz / push) * top : 0;
        const dx = wx - this.vx, dz = wz - this.vz, d = Math.hypot(dx, dz) || 1, m = Math.min(d, rate * dt);
        this.vx += (dx / d) * m; this.vz += (dz / d) * m;
      }
      if (this.aiming && intent.aim) this.yaw = dampAngle(this.yaw, Math.atan2(intent.aim.x, intent.aim.z), 20, dt);
      else if (this.state === 'move' && push > 0.05 && this.shootT <= 0.12) this.yaw = dampAngle(this.yaw, Math.atan2(mx, mz), 15, dt);
    }

    if (this.updraft) { this.vy = Math.min(this.updraft.speed, this.vy + (gravity + 40) * dt); this.jumps = Math.min(this.jumps, 1); this.airDash = true; if (this.grounded) { this.grounded = false; this.y += 0.1; } }
    else this.vy = Math.max(this.vy - gravity * dt, -T.maxFall);

    const was = this.grounded;
    world.physics.move(this, dt);
    if (this.grounded && !was) {
      this.cut = false;
      if (this.impact > 4) emit('land', { x: this.x, y: this.y, z: this.z, power: clamp(this.impact / 26, 0, 1) });
    }

    if (this.bladeLive) world.combat.bladeSweep(this, COMBO[this.combo]);
    this.trackSafeGround(dt, world);
  }

  jump(v, n, emit) {
    this.vy = v; this.jumps = n; this.jumpBuf = 0; this.coyoteT = 0; this.cut = n === 2;
    this.grounded = false;
    if (this.state === 'attack' || this.state === 'dodge') this.set('move');
    emit(n === 2 ? 'doubleJump' : 'jump', { x: this.x, y: this.y, z: this.z });
  }

  fire(intent, world) {
    const T = TUNE;
    const o = { x: this.x, y: this.y + 1.35, z: this.z };
    let d = intent.aim && this.aiming ? { ...intent.aim } : null;
    if (!d) {
      const yaw = intent.aim ? Math.atan2(intent.aim.x, intent.aim.z) : this.yaw;
      const foe = world.aimAssist({ ...this, x: this.x, z: this.z, yaw }, 32, 0.6, true);
      if (foe) {
        const l = Math.hypot(foe.x - o.x, foe.y - o.y, foe.z - o.z) || 1;
        d = { x: (foe.x - o.x) / l, y: (foe.y - o.y) / l, z: (foe.z - o.z) / l };
      } else d = { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) };
    }
    this.energy -= this.boltCost; this.boltCd = T.boltCooldown; this.shootT = 0.3;
    this.yaw = Math.atan2(d.x, d.z);
    world.combat.spawn({
      team: 'player', kind: 'bolt', x: o.x + d.x * 0.7, y: o.y + d.y * 0.7, z: o.z + d.z * 0.7,
      vx: d.x * T.boltSpeed, vy: d.y * T.boltSpeed, vz: d.z * T.boltSpeed, dmg: T.boltDamage * this.boltPower, r: 0.25, life: 1.1,
    });
    world.emit('shoot', { ...o, yaw: this.yaw });
  }

  /** Returns true when damage lands. `src` supplies the knock-back direction. */
  damage(amount, src, world) {
    if (this.dead || this.state === 'victory' || this.invuln > 0) return false;
    if (!this.god) this.hp = Math.max(0, this.hp - amount * (world.damageScale ?? 1) * this.armor * (world.mercy ?? 1));
    this.invuln = 1.1; this.hurtT = 0.35;
    const dx = src ? this.x - src.x : 0, dz = src ? this.z - src.z : 0, l = Math.hypot(dx, dz) || 1;
    if (this.hp <= 0 && !this.rally(world)) { this.set('dead'); world.emit('playerDeath', { x: this.x, y: this.y, z: this.z }); return true; }
    this.set('hurt');
    if (src) { this.vx = (dx / l) * 7; this.vz = (dz / l) * 7; if (this.grounded) this.vy = 3.2; }
    world.emit('playerHurt', { x: this.x, y: this.y, z: this.z, amount });
    return true;
  }

  /** Second wind: one fatal blow survived per checkpoint. */
  rally(world) {
    if (!(this.wind > 0)) return false;
    this.wind--; this.hp = this.maxHp * 0.4; this.invuln = 2; world.emit('secondWind', { x: this.x, y: this.y, z: this.z }); return true;
  }

  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }

  trackSafeGround(dt, world) {
    this.safeT -= dt;
    if (this.safeT > 0 || !this.grounded || !this.ground || this.ground.motion || this.ground.crumble || this.ground.liftTo !== undefined || this.ground.unsafe) return;
    this.safeT = 0.15;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const g = world.physics.groundAt(this.x + Math.cos(a) * 1.1, this.z + Math.sin(a) * 1.1, this.y + 0.6);
      if (!g || this.y - g.y > 0.8) return;
    }
    if (world.hazardNear(this.x, this.y, this.z, 1.2)) return;
    this.safe = { x: this.x, y: this.y, z: this.z };
  }
}
