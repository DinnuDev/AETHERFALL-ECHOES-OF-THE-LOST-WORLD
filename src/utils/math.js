export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
/** Frame-rate independent exponential approach. */
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
export const angleTo = (from, to) => wrapAngle(to - from);
export const turnToward = (from, to, max) => from + clamp(angleTo(from, to), -max, max);
export const dampAngle = (a, b, rate, dt) => a + angleTo(a, b) * (1 - Math.exp(-rate * dt));
export const moveToward = (a, b, max) => (Math.abs(b - a) <= max ? b : a + Math.sign(b - a) * max);
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

/** Seeded PRNG (mulberry32): gives every level the same layout on every visit. */
export function makeRng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Distance from point p to the segment a→b on the ground plane, and how far along it lies. */
export function pointSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-9;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  return { d: Math.hypot(px - ax - dx * t, pz - az - dz * t), t };
}
