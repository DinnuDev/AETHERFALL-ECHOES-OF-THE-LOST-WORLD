import { Boss } from '../Boss.js';
import { TAU, turnToward, damp } from '../../utils/math.js';

const ARENA = 23;

/**
 * KARRION, THE FOUNDRY ENGINE — a roaming furnace that charges in straight lines.
 * Open a coolant vent, bait the charge across it, and thermal shock cracks the shell.
 */
export class Karrion extends Boss {
  constructor(world, def) {
    super(world, def, { name: 'KARRION', title: 'The Foundry Engine', kind: 'karrion', hp: 600, phases: 3 });
    this.vents = [0, 1, 2, 3].map((i) => {
      const a = (i / 4) * TAU + Math.PI / 4;
      const v = {
        i, x: def.x + Math.sin(a) * 11.5, z: def.z + Math.cos(a) * 11.5, y: def.y, r: 2.6, on: 0, spent: 0,
        vx: def.x + Math.sin(a) * 18, vz: def.z + Math.cos(a) * 18,
      };
      world.physics.add({ id: `valve${i}`, kind: 'cyl', x: v.vx, z: v.vz, r: 0.6, y: def.y + 1.5, h: 2, mat: 'none', seeThrough: true });
      return v;
    });
    this.body = world.physics.add({ id: 'karrionBody', kind: 'cyl', x: def.x, z: def.z, r: 2.5, y: def.y + 4, h: 5, mat: 'none', noStand: true, seeThrough: true });
    this.vx = 0; this.vz = 0; this.n = 0; this.chain = 0; this.roll = 0;
  }

  core() { return { x: this.x, y: this.floorY + 2, z: this.z, r: 2.6, ry: 2.2 }; }

  steps() { return [this.vents.some((v) => v.on > 0) ? 1 : 0, 1]; }
  tip() { return this.vents.some((v) => v.on > 0) ? 'Stand so it charges across the cold vent' : 'Open a coolant valve at the edge'; }

  interactables() {
    if (!this.active) return [];
    return this.vents.filter((v) => !v.on && !v.spent).map((v) => ({
      x: v.vx, y: v.y + 1, z: v.vz, range: 3, label: 'Open the coolant valve',
      use: () => { v.on = 12 * this.world.ease; this.world.emit('vent', { x: v.x, y: v.y, z: v.z }); this.world.emit('hint', { text: 'The vent is live. Make it charge through the cold.' }); },
    }));
  }

  think(dt) {
    const w = this.world, p = w.player, haste = 1 - (this.phase - 1) * 0.14;
    const face = Math.atan2(p.x - this.x, p.z - this.z), dist = Math.hypot(p.x - this.x, p.z - this.z);
    this.tickVents(dt);

    if (this.state === 'idle') {
      this.yaw = turnToward(this.yaw, face, 2.2 * dt);
      const sp = dist > 7 ? 3.2 : 0;
      this.vx = damp(this.vx, Math.sin(this.yaw) * sp, 4, dt); this.vz = damp(this.vz, Math.cos(this.yaw) * sp, 4, dt);
      if (this.t > 1.25 * haste) {
        this.n++;
        if (dist < 5.5) this.stomp();
        else if (this.n % 3 === 0) this.spit(p);
        else { this.chain = this.phase >= 3 ? 1 : 0; this.aimCharge(); }
      }
    } else if (this.state === 'aim') {
      this.vx = damp(this.vx, 0, 8, dt); this.vz = damp(this.vz, 0, 8, dt);
      if (this.t < 0.85 * haste) this.yaw = turnToward(this.yaw, face, 3.4 * dt);
      this.tele.yaw = this.yaw;
      if (this.t > 1.15 * haste) { this.set('charge'); this.struck = false; w.emit('bossCharge', { boss: this }); }
    } else if (this.state === 'charge') {
      this.vx = Math.sin(this.yaw) * 20; this.vz = Math.cos(this.yaw) * 20;
      if (!this.struck && dist < 3.4 && p.y < this.floorY + 2.6) this.struck = p.damage(26, this, w);
      const v = this.vents.find((q) => q.on > 0 && Math.hypot(q.x - this.x, q.z - this.z) < 2.9);
      if (v) {
        v.on = 0; v.spent = 14; this.vx *= 0.15; this.vz *= 0.15;
        w.emit('shock', { x: this.x, y: this.floorY + 2, z: this.z }); this.expose(7.8); return;
      }
      const r = Math.hypot(this.x - this.cx, this.z - this.cz);
      const out = (this.x - this.cx) * this.vx + (this.z - this.cz) * this.vz > 0;
      if ((r > ARENA - 3 && out) || this.t > 2.2) {
        w.emit('bossSlam', { boss: this });
        if (this.phase >= 2) w.combat.wave({ x: this.x, y: this.floorY, z: this.z, r: 2.5, speed: 13, max: 14, dmg: 15 });
        if (this.chain-- > 0) this.aimCharge(); else this.set('skid');
      }
    } else if (this.state === 'skid') {
      this.vx = damp(this.vx, 0, 7, dt); this.vz = damp(this.vz, 0, 7, dt);
      if (this.t > 1.3 * haste) this.set('idle');
    } else if (this.state === 'stomp' || this.state === 'spit') {
      this.vx = damp(this.vx, 0, 8, dt); this.vz = damp(this.vz, 0, 8, dt);
      if (this.t > 1.5) this.set('idle');
    }
    this.moveBody(dt);
  }

  tickVents(dt) {
    for (const v of this.vents) { v.on = Math.max(0, v.on - dt); v.spent = Math.max(0, v.spent - dt); }
  }

  moveBody(dt) {
    this.x += this.vx * dt; this.z += this.vz * dt;
    const dx = this.x - this.cx, dz = this.z - this.cz, d = Math.hypot(dx, dz), m = ARENA - 2.6;
    if (d > m) { this.x = this.cx + (dx / d) * m; this.z = this.cz + (dz / d) * m; }
    this.roll += Math.hypot(this.vx, this.vz) * dt;
    this.body.x = this.x; this.body.z = this.z;
  }

  aimCharge() {
    this.set('aim');
    this.tele = this.world.combat.telegraph({ shape: 'line', follow: this, x: this.x, y: this.floorY, z: this.z, yaw: this.yaw, len: 34, width: 4.6, dur: 1.15 * (1 - (this.phase - 1) * 0.14), clip: { x: this.cx, z: this.cz, r: ARENA } });
    this.world.emit('windup', { x: this.x, y: this.y, z: this.z, type: 'boss' });
  }

  stomp() {
    this.set('stomp');
    const w = this.world;
    w.combat.telegraph({ shape: 'circle', follow: this, x: this.x, y: this.floorY, z: this.z, r: 5.6, dur: 0.85, done: () => { if (!this.alive) return; w.combat.blast(this.x, this.floorY, this.z, 5.6, 20, { boss: true }); w.emit('bossSlam', { boss: this }); if (this.phase >= 2) w.combat.wave({ x: this.x, y: this.floorY, z: this.z, r: 5, speed: 12, max: 20, dmg: 15 }); } });
    w.emit('windup', { x: this.x, y: this.y, z: this.z, type: 'boss' });
  }

  spit(p) {
    this.set('spit');
    const w = this.world, n = 2 + this.phase;
    for (let i = 0; i < n; i++) {
      const a = w.rng() * TAU, d = i ? 2.5 + w.rng() * 5 : 0;
      let x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
      const k = Math.hypot(x - this.cx, z - this.cz);
      if (k > ARENA - 3) { x = this.cx + ((x - this.cx) / k) * (ARENA - 3); z = this.cz + ((z - this.cz) / k) * (ARENA - 3); }
      w.combat.telegraph({ shape: 'circle', x, y: this.floorY, z, r: 2.3, dur: 0.9 + i * 0.12, fall: true, hot: true, done: () => { if (!this.alive) return; w.combat.blast(x, this.floorY, z, 2.3, 12, { hot: true }); w.combat.pool({ x, y: this.floorY, z, r: 2.3, life: 6 }); } });
    }
    w.emit('bossMortar', { boss: this });
  }

  whileExposed(dt) { this.vx = damp(this.vx, 0, 6, dt); this.vz = damp(this.vz, 0, 6, dt); this.tickVents(dt); this.moveBody(dt); }
  onPhase() { this.vents.forEach((v) => { v.on = 0; v.spent = 0; }); this.vx = this.vz = 0; }
  onDefeat() { this.body.active = false; this.vents.forEach((v) => { v.on = 0; }); }
}
