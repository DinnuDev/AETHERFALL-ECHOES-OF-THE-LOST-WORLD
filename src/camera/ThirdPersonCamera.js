import { clamp, damp, dampAngle, angleTo, lerp } from '../utils/math.js';

export const CAM = { dist: 5.4, min: 0.75, height: 1.62, pitchMin: -1.15, pitchMax: 0.72, fov: 58 };

/** Orbit camera behind Kael. Pure maths, so it is tested without a screen. */
export class ThirdPersonCamera {
  constructor(yaw = Math.PI) { this.yaw = yaw; this.pitch = -0.2; this.dist = CAM.dist; this.pos = { x: 0, y: 0, z: 0 }; this.look = { x: 0, y: 0, z: 0 }; this.fov = CAM.fov; this.shoulder = 0; this.idle = 9; this.ready = false; this.shake = 0; this.t = 0; }

  get forward() { const c = Math.cos(this.pitch); return { x: Math.sin(this.yaw) * c, y: Math.sin(this.pitch), z: Math.cos(this.yaw) * c }; }
  snap(yaw, pitch = -0.2) { this.yaw = yaw; this.pitch = pitch; this.ready = false; this.dist = CAM.dist; }
  kick(n) { this.shake = Math.min(1, this.shake + n); }

  /** dx/dy are radians of look input this frame. */
  update(dt, p, physics, { dx = 0, dy = 0, aiming = false, boss = null, assist = false, sprint = false, shakeScale = 1 } = {}) {
    this.t += dt;
    if (dx || dy) { this.yaw -= dx; this.pitch = clamp(this.pitch - dy, CAM.pitchMin, CAM.pitchMax); this.idle = 0; } else this.idle += dt;
    const speed = Math.hypot(p.vx || 0, p.vz || 0);
    let want = CAM.dist, lift = 0;

    if (boss) {
      // Step back, look a little higher, and ease toward the boss once the player stops steering the view.
      const bx = boss.x - p.x, bz = boss.z - p.z, d = Math.hypot(bx, bz);
      want = clamp(6.4 + d * 0.1, 6.6, 9); lift = boss.tall ? 0.5 : 0.25;
      if (this.idle > 0.7 && !aiming && d > 2.5) { this.yaw = dampAngle(this.yaw, Math.atan2(bx, bz), 1.7, dt); this.pitch = damp(this.pitch, boss.tall ? clamp(0.1 - 0.9 / Math.max(3, d * 0.4), -0.3, 0.06) : -0.24, 1.2, dt); }
    } else if (assist && this.idle > 1.1 && speed > 3 && !aiming) {
      const a = angleTo(this.yaw, Math.atan2(p.vx, p.vz)); if (Math.abs(a) < 2.4) this.yaw += clamp(a, -1, 1) * 0.9 * dt;
    }
    if (aiming) want = 2.9;
    this.shoulder = damp(this.shoulder, aiming ? 0.72 : 0, 12, dt);
    this.fov = damp(this.fov, CAM.fov + (aiming ? -10 : sprint ? 6 : 0) + (boss ? 3 : 0), 7, dt);

    // Horizontal follow is immediate; only height is eased, so jumps feel weighty without lag.
    const ty = p.y + CAM.height + lift;
    if (!this.ready) { this.py = ty; this.ready = true; }
    this.py = damp(this.py, ty, p.grounded === false ? 9 : 14, dt); this.py = clamp(this.py, ty - 1.6, ty + 1.6);
    const f = this.forward, rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw), sx = this.shoulder;
    const px = p.x + rx * sx, pz = p.z + rz * sx;
    let free = want;
    if (physics) { free = Math.max(CAM.min, physics.castFree(px, this.py, pz, -f.x, -f.y, -f.z, want, 0.28)); }
    this.dist = free < this.dist ? damp(this.dist, free, 34, dt) : damp(this.dist, free, 4.5, dt);
    if (this.dist > free + 0.05) this.dist = Math.min(this.dist, free + 0.6);
    this.blocked = free < want - 0.05;
    const s = this.shake * this.shake * shakeScale; this.shake = Math.max(0, this.shake - dt * 1.9);
    const ox = s * 0.32 * Math.sin(this.t * 61), oy = s * 0.32 * Math.sin(this.t * 53 + 1);
    this.pos.x = px - f.x * this.dist + rx * ox; this.pos.y = this.py - f.y * this.dist + oy; this.pos.z = pz - f.z * this.dist + rz * ox;
    this.look.x = px + f.x * 6; this.look.y = this.py + f.y * 6 + oy * 0.5; this.look.z = pz + f.z * 6;
    return this;
  }
}

/** Blends any two views, for moving between play and cinematic shots. */
export const mixView = (a, b, k) => ({ pos: { x: lerp(a.pos.x, b.pos.x, k), y: lerp(a.pos.y, b.pos.y, k), z: lerp(a.pos.z, b.pos.z, k) }, look: { x: lerp(a.look.x, b.look.x, k), y: lerp(a.look.y, b.look.y, k), z: lerp(a.look.z, b.look.z, k) }, fov: lerp(a.fov, b.fov, k) });
