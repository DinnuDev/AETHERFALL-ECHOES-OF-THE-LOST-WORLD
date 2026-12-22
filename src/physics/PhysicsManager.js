import { clamp, moveToward } from '../utils/math.js';
import { topAt, toLocal, toWorld, bottomOf, boundR, islandRadius, islandTaper, islandHeight, motionAt, pointInside } from './shapes.js';

export const STEP_UP = 0.45;
const SNAP_DOWN = 0.38;

/** Kinematic character collision against analytic shapes. No Three.js here. */
export class PhysicsManager {
  constructor(solids = []) {
    this.solids = [];
    this.movers = [];
    solids.forEach((s) => this.add(s));
  }

  add(s) {
    s.active ??= true;
    s.base = { x: s.x, y: s.y, z: s.z, yaw: s.yaw || 0 };
    s.delta = { x: 0, y: 0, z: 0, rot: 0 };
    s.bound = boundR(s);
    s.lift = 0;
    this.solids.push(s);
    if (s.motion || s.liftTo !== undefined) this.movers.push(s);
    return s;
  }

  /** Advance moving solids and remember how far each travelled this step. */
  update(time, dt) {
    for (const s of this.movers) {
      const px = s.x, py = s.y, pz = s.z, pr = s.yaw || 0;
      if (s.motion && !s.frozen) {
        const m = motionAt(s.motion, time);
        s.x = s.base.x + m.dx; s.y = s.base.y + m.dy; s.z = s.base.z + m.dz;
        s.yaw = s.base.yaw + m.rot;
      }
      if (s.liftTo !== undefined) {
        s.lift = moveToward(s.lift, s.raised ? s.liftTo : 0, (s.liftSpeed || 3) * dt);
        s.y = s.base.y + s.lift;
      }
      s.delta.x = s.x - px; s.delta.y = s.y - py; s.delta.z = s.z - pz;
      let r = (s.yaw || 0) - pr;
      if (r > Math.PI) r -= Math.PI * 2; else if (r < -Math.PI) r += Math.PI * 2;
      s.delta.rot = r;
    }
  }

  /** Highest walkable surface under (x,z) that is no higher than maxY. */
  groundAt(x, z, maxY) {
    let y = -Infinity, solid = null;
    for (const s of this.solids) {
      if (!s.active || s.noStand) continue;
      if (Math.abs(x - s.x) > s.bound || Math.abs(z - s.z) > s.bound) continue;
      const t = topAt(s, x, z);
      if (t !== null && t <= maxY && t > y) { y = t; solid = s; }
    }
    return solid ? { y, solid } : null;
  }

  /** Like groundAt, but forgiving: the edge of the boots can still hold a ledge. */
  support(body, maxY) {
    let best = this.groundAt(body.x, body.z, maxY);
    const o = body.r * 0.7;
    for (let i = 0; i < 4; i++) {
      const g = this.groundAt(body.x + (i === 0 ? o : i === 1 ? -o : 0), body.z + (i === 2 ? o : i === 3 ? -o : 0), maxY);
      if (g && (!best || g.y > best.y + 0.3)) best = g;
    }
    return best;
  }

  /** Move a body by its velocity and resolve everything it touches. */
  move(body, dt) {
    const g0 = body.ground;
    if (body.grounded && g0 && g0.active && g0.delta) {
      const d = g0.delta;
      if (d.rot) {
        const rx = body.x - g0.x, rz = body.z - g0.z, c = Math.cos(d.rot), n = Math.sin(d.rot);
        body.x = g0.x + rx * c + rz * n;
        body.z = g0.z - rx * n + rz * c;
        if (body.yaw !== undefined) body.yaw += d.rot;
      }
      body.x += d.x; body.y += d.y; body.z += d.z;
    }
    const wasGrounded = body.grounded;
    const fromY = body.y;
    body.x += body.vx * dt;
    body.z += body.vz * dt;
    const wantX = body.x, wantZ = body.z;
    if (this.pushOut(body)) {
      // Lose only the speed that was going into the wall, so Kael slides along it.
      const nx = body.x - wantX, nz = body.z - wantZ, l = Math.hypot(nx, nz);
      if (l > 1e-5) { const into = (body.vx * nx + body.vz * nz) / l; if (into < 0) { body.vx -= (nx / l) * into; body.vz -= (nz / l) * into; } }
    }
    body.y += body.vy * dt;

    if (body.vy > 0) {
      const head = this.ceiling(body, fromY);
      if (head !== null) { body.y = head - body.h; body.vy = 0; }
    }
    body.grounded = false;
    if (body.vy <= 0) {
      const g = this.support(body, fromY + STEP_UP);
      if (g && (body.y <= g.y || (wasGrounded && body.y - g.y < SNAP_DOWN))) {
        body.y = g.y; body.impact = -body.vy; body.vy = 0;
        body.grounded = true; body.ground = g.solid;
      }
    }
    if (!body.grounded) body.ground = null;
    return body;
  }

  ceiling(body, fromY) {
    for (const s of this.solids) {
      if (!s.active || s.kind === 'island' || s.ramp) continue;
      if (Math.abs(body.x - s.x) > s.bound || Math.abs(body.z - s.z) > s.bound) continue;
      const b = bottomOf(s);
      if (fromY + body.h <= b + 0.05 && body.y + body.h > b && topAt(s, body.x, body.z) !== null) return b;
    }
    return null;
  }

  pushOut(body) {
    const r = body.r, feet = body.y + STEP_UP, head = body.y + body.h;
    let hit = null;
    for (const s of this.solids) {
      if (!s.active) continue;
      const reach = s.bound + r;
      if (Math.abs(body.x - s.x) > reach || Math.abs(body.z - s.z) > reach) continue;
      if (head <= bottomOf(s)) continue;
      if (s.kind === 'island') {
        const dx = body.x - s.x, dz = body.z - s.z, d = Math.hypot(dx, dz) || 1e-6;
        const R = islandRadius(s, Math.atan2(dz, dx));
        const k = Math.min(1, (R * 0.97) / d);
        if (feet >= islandHeight(s, s.x + dx * k, s.z + dz * k)) continue;
        const lim = R * islandTaper((s.y - body.y) / s.h) + r;
        if (d < lim) { body.x = s.x + (dx / d) * lim; body.z = s.z + (dz / d) * lim; hit = s; }
      } else if (s.kind === 'cyl') {
        if (feet >= s.y) continue;
        const dx = body.x - s.x, dz = body.z - s.z, d = Math.hypot(dx, dz) || 1e-6;
        if (d < s.r + r) { body.x = s.x + (dx / d) * (s.r + r); body.z = s.z + (dz / d) * (s.r + r); hit = s; }
      } else {
        const [lx, lz] = toLocal(s, body.x, body.z);
        const cx = clamp(lx, -s.hx, s.hx), cz = clamp(lz, -s.hz, s.hz);
        const top = s.ramp ? s.y + s.ramp * ((cz + s.hz) / (2 * s.hz)) : s.y;
        if (feet >= top) continue;
        let nx = lx - cx, nz = lz - cz;
        const d = Math.hypot(nx, nz);
        if (d >= r) continue;
        let ox, oz;
        if (d > 1e-6) { ox = cx + (nx / d) * r; oz = cz + (nz / d) * r; }
        else {
          const px = s.hx - Math.abs(lx), pz = s.hz - Math.abs(lz);
          if (px < pz) { ox = Math.sign(lx || 1) * (s.hx + r); oz = lz; } else { ox = lx; oz = Math.sign(lz || 1) * (s.hz + r); }
        }
        [body.x, body.z] = toWorld(s, ox, oz);
        hit = s;
      }
    }
    body.wall = hit;
    return hit;
  }

  blockedAt(x, y, z, m = 0, skip = null) {
    for (const s of this.solids) {
      if (!s.active || s.seeThrough || s === skip) continue;
      if (Math.abs(x - s.x) > s.bound + m || Math.abs(z - s.z) > s.bound + m) continue;
      if (pointInside(s, x, y, z, m)) return s;
    }
    return null;
  }

  /** Free distance along a ray (0..max) for a probe of radius m. */
  castFree(ox, oy, oz, dx, dy, dz, max, m = 0.25) {
    const steps = Math.max(4, Math.ceil(max / 0.4));
    let last = 0;
    for (let i = 1; i <= steps; i++) {
      const d = (max * i) / steps;
      if (this.blockedAt(ox + dx * d, oy + dy * d, oz + dz * d, m)) {
        let lo = last, hi = d;
        for (let k = 0; k < 5; k++) {
          const mid = (lo + hi) / 2;
          if (this.blockedAt(ox + dx * mid, oy + dy * mid, oz + dz * mid, m)) hi = mid; else lo = mid;
        }
        return lo;
      }
      last = d;
    }
    return max;
  }
}
