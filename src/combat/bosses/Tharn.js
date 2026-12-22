import { Boss } from '../Boss.js';
import { TAU, damp, dampAngle } from '../../utils/math.js';

const ARENA = 22;

/**
 * THARN, THE DUNE MAW — hunts from under the sand.
 * It follows Kael's footsteps and bursts up beneath them. Step out of each ring
 * and after enough misses it wedges itself fast, throat open.
 */
export class Tharn extends Boss {
  constructor(world, def) {
    super(world, def, { name: 'THARN', title: 'The Dune Maw', kind: 'tharn', hp: 600, phases: 3 });
    this.up = 0; this.missed = 0; this.y = def.y;
  }

  get need() { return this.phase === 1 ? 2 : 3; }
  get buried() { return this.up < 0.5; }
  get aimY() { return this.floorY + 2.6; }
  core() { return { x: this.x, y: this.floorY + (this.exposed ? 1.8 : 2.6), z: this.z, r: 1.7, ry: 2.4 }; }
  steps() { return [this.missed, this.need]; }
  tip() { return this.state === 'hunt' || this.state === 'rise' ? 'Keep moving. Leave the ring before it bursts up' : 'Strike now, then get clear'; }
  targets() { return this.buried ? [] : super.targets(); }

  think(dt) {
    const w = this.world, p = w.player, face = Math.atan2(p.x - this.x, p.z - this.z), dist = Math.hypot(p.x - this.x, p.z - this.z);
    if (this.state === 'idle') { this.up = damp(this.up, 0, 6, dt); if (this.up < 0.08) this.set('hunt'); } else if (this.state === 'hunt') {
      this.up = damp(this.up, 0, 8, dt); this.yaw = dampAngle(this.yaw, face, 5, dt);
      const v = Math.min(dist / dt, 8 + this.phase * 0.8); this.x += Math.sin(face) * v * dt; this.z += Math.cos(face) * v * dt; this.clamp();
      if (this.t > 1.5 && (dist < 1.4 || this.t > 3.2)) {
        this.set('rise'); this.struck = false; w.emit('bossCharge', { boss: this });
        w.combat.telegraph({ shape: 'circle', x: this.x, y: this.floorY, z: this.z, r: 3.7, dur: 0.95, done: () => { if (this.alive) this.burst(); } });
      }
    } else if (this.state === 'reared') {
      this.up = damp(this.up, 1, 16, dt); this.yaw = dampAngle(this.yaw, face, 4, dt);
      if (this.phase >= 2 && !this.spat && this.t > 0.7) { this.spat = true; this.spit(); }
      if (this.t > 1.5 * w.ease) this.set('idle');
    }
  }

  burst() {
    const w = this.world, hit = w.combat.blast(this.x, this.floorY, this.z, 3.7, 21, { boss: true });
    w.emit('bossSlam', { boss: this }); this.up = 0.6; this.spat = false;
    if (this.phase >= 3) w.combat.wave({ x: this.x, y: this.floorY, z: this.z, r: 3.5, speed: 11.5, max: 18, dmg: 13 });
    if (!hit && ++this.missed >= this.need) { this.missed = 0; w.emit('shock', { x: this.x, y: this.floorY + 2, z: this.z }); this.expose(8.5); } else this.set('reared');
  }
  spit() {
    const w = this.world, p = w.player, n = 3; w.emit('bossMortar', { boss: this });
    for (let i = 0; i < n; i++) {
      const a = w.rng() * TAU, d = i ? 3 + w.rng() * 5 : 0, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; if (Math.hypot(x - this.cx, z - this.cz) > ARENA) continue;
      w.combat.telegraph({ shape: 'circle', x, y: this.floorY, z, r: 2.2, dur: 1 + i * 0.15, fall: true, hot: true, done: () => this.alive && w.combat.blast(x, this.floorY, z, 2.2, 12, { hot: true }) });
    }
  }
  clamp() { const dx = this.x - this.cx, dz = this.z - this.cz, d = Math.hypot(dx, dz), m = ARENA - 3; if (d > m) { this.x = this.cx + (dx / d) * m; this.z = this.cz + (dz / d) * m; } }

  whileExposed(dt) { this.up = damp(this.up, 1, 10, dt); }
  whilePhase(dt) { this.up = damp(this.up, this.t < 1.4 ? 1 : 0, 5, dt); }
  whileRecover(dt) { this.up = damp(this.up, 0, 5, dt); }
  onPhase() { this.missed = 0; }
}
