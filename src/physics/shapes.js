import { TAU, clamp, lerp } from '../utils/math.js';

/**
 * Collision shapes. The renderer builds its meshes from the same functions,
 * so what the player sees and what they stand on cannot drift apart.
 *
 *  island  irregular disc with a gently rolling top and tapering underside
 *  box     yaw-rotated box; `ramp` raises the +z end of the top by that amount
 *  cyl     upright cylinder
 */
export function islandRadius(s, a) {
  return s.r * (1 + 0.06 * Math.sin(3 * a + s.seed) + 0.035 * Math.sin(7 * a + s.seed * 2.7) + 0.02 * Math.sin(13 * a + s.seed * 5.1));
}

export function islandHeight(s, x, z) {
  const dx = x - s.x, dz = z - s.z;
  const d = Math.hypot(dx, dz) / s.r;
  const roll = Math.sin(dx * 0.31 + s.seed) * Math.cos(dz * 0.27 - s.seed * 1.3) + 0.5 * Math.sin(dx * 0.63 - dz * 0.51 + s.seed * 3);
  const edge = clamp((1.02 - d) * 3.2, 0, 1);
  return s.y + s.amp * roll * edge - 0.35 * (1 - edge) * (1 - edge);
}

/** Underside taper: 1 at the rim, 0 at the lowest tip. */
export const islandTaper = (t) => Math.pow(clamp(1 - t, 0, 1), 0.62) * (1 - 0.18 * Math.sin(clamp(t, 0, 1) * 9));

export function toLocal(s, x, z) {
  const dx = x - s.x, dz = z - s.z;
  if (!s.yaw) return [dx, dz];
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  return [dx * c - dz * n, dx * n + dz * c];
}
export function toWorld(s, lx, lz) {
  if (!s.yaw) return [s.x + lx, s.z + lz];
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  return [s.x + lx * c + lz * n, s.z - lx * n + lz * c];
}

/** Height of the walkable top at (x,z), or null when outside the footprint. */
export function topAt(s, x, z) {
  if (s.kind === 'island') {
    const dx = x - s.x, dz = z - s.z;
    if (dx * dx + dz * dz > s.r * s.r * 1.27) return null;
    return Math.hypot(dx, dz) <= islandRadius(s, Math.atan2(dz, dx)) ? islandHeight(s, x, z) : null;
  }
  if (s.kind === 'cyl') return Math.hypot(x - s.x, z - s.z) <= s.r ? s.y : null;
  const [lx, lz] = toLocal(s, x, z);
  if (Math.abs(lx) > s.hx || Math.abs(lz) > s.hz) return null;
  return s.ramp ? s.y + s.ramp * ((lz + s.hz) / (2 * s.hz)) : s.y;
}

export const bottomOf = (s) => s.y - s.h;

/** Is the point within `m` metres of the solid's volume? */
export function pointInside(s, x, y, z, m = 0) {
  if (s.kind === 'island') {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
    if (d > s.r * 1.13 + m) return false;
    if (y > s.y + s.amp * 1.5 + m || y < s.y - s.h - m) return false;
    const a = Math.atan2(dz, dx);
    const t = clamp((s.y - y) / s.h, 0, 1);
    return d < islandRadius(s, a) * islandTaper(t) + m && y < islandHeight(s, x, z) + m;
  }
  if (y > s.y + Math.max(0, s.ramp || 0) + m || y < s.y - s.h - m) return false;
  if (s.kind === 'cyl') return Math.hypot(x - s.x, z - s.z) < s.r + m;
  const [lx, lz] = toLocal(s, x, z);
  if (Math.abs(lx) > s.hx + m || Math.abs(lz) > s.hz + m) return false;
  if (!s.ramp) return true;
  return y < lerp(s.y, s.y + s.ramp, clamp((lz + s.hz) / (2 * s.hz), 0, 1)) + m;
}

export const boundR = (s) => (s.kind === 'box' ? Math.hypot(s.hx, s.hz) : s.kind === 'island' ? s.r * 1.13 : s.r);

/** Offset and spin of a moving solid at time t. */
export function motionAt(m, t) {
  if (m.type === 'spin') return { dx: 0, dy: 0, dz: 0, rot: (m.speed * t + (m.phase || 0) * TAU) % TAU };
  const k = 0.5 - 0.5 * Math.cos(((t / m.period + (m.phase || 0)) % 1) * TAU);
  return { dx: (m.x || 0) * k, dy: (m.y || 0) * k, dz: (m.z || 0) * k, rot: 0 };
}
