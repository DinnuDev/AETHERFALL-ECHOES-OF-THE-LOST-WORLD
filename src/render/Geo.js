import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { islandRadius, islandHeight, islandTaper } from '../physics/shapes.js';
import { makeRng } from '../utils/math.js';

/** Project texture coordinates in metres from each face's main direction. */
export function boxUV(g, scale = 0.25) {
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.copy(b).sub(a).cross(c.clone().sub(a)); const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    [a, b, c].forEach((v, k) => { const [s, t] = ay >= ax && ay >= az ? [v.x, v.z] : ax > az ? [v.z, v.y] : [v.x, v.y]; uv[(i + k) * 2] = s * scale; uv[(i + k) * 2 + 1] = t * scale; });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
export function tint(g, r = 1, gg = r, b = r) { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([r, gg, b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const T = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
export const clean = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; };
const join = (list) => mergeGeometries(list.map(clean));

/** Chamfered box whose faces are divided finely enough to hold baked occlusion. */
export function slab(w, h, d, bevel = 0.12, cell = 2.2) {
  const nx = Math.min(14, Math.max(1, Math.round(w / cell))), ny = Math.min(4, Math.max(1, Math.round(h / cell))), nz = Math.min(16, Math.max(1, Math.round(d / cell)));
  const g = new THREE.BoxGeometry(w, h, d, nx + 2, ny + 2, nz + 2), p = g.attributes.position, b = Math.min(bevel, w / 4, h / 3, d / 4);
  const remap = (v, L, n) => { const t = v / L + 0.5, i = Math.round(t * (n + 2)); if (i === 0) return -L / 2; if (i === n + 2) return L / 2; return -L / 2 + b + ((i - 1) / n) * (L - 2 * b); };
  for (let i = 0; i < p.count; i++) {
    let x = remap(p.getX(i), w, nx), y = remap(p.getY(i), h, ny), z = remap(p.getZ(i), d, nz);
    const ex = Math.abs(x) > w / 2 - 1e-4, ey = Math.abs(y) > h / 2 - 1e-4, ez = Math.abs(z) > d / 2 - 1e-4;
    if (ex + ey + ez >= 2) { if (ex) x -= Math.sign(x) * b * 0.7; if (ey) y -= Math.sign(y) * b * 0.7; if (ez) z -= Math.sign(z) * b * 0.7; }
    p.setXYZ(i, x, y, z);
  }
  return toCreasedNormals(g, 0.9);
}

export function rampBox(w, h, d, ramp) { // stepped stairs over a sloped collider
  const n = Math.max(3, Math.round(Math.abs(ramp) / 0.28)), list = [];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, top = ramp * t, z = -d / 2 + d * t; list.push(T(slab(w, h, d / n + 0.02, 0.04, 9), 0, top - h / 2 + 0.03, z)); }
  return join(list);
}

export function islandGeometry(s) {
  const segs = Math.round(28 + s.r * 1.9), rings = Math.max(6, Math.round(s.r * 0.85)), rng = makeRng(Math.round(s.seed * 997));
  const pos = [], idx = [], at = (r, a) => [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r];
  pos.push(s.x, islandHeight(s, s.x, s.z), s.z);
  for (let k = 1; k <= rings; k++) for (let i = 0; i < segs; i++) { const a = (i / segs) * Math.PI * 2, R = islandRadius(s, a) * Math.pow(k / rings, 0.9), [x, z] = at(R, a); pos.push(x, islandHeight(s, x, z), z); }
  for (let i = 0; i < segs; i++) idx.push(0, 1 + ((i + 1) % segs), 1 + i);
  for (let k = 0; k < rings - 1; k++) for (let i = 0; i < segs; i++) { const a = 1 + k * segs + i, b = 1 + k * segs + ((i + 1) % segs); idx.push(a, b, a + segs, b, b + segs, a + segs); }
  const top = new THREE.BufferGeometry(); top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); top.setIndex(idx); top.computeVertexNormals();
  const uv = new Float32Array((pos.length / 3) * 2); for (let i = 0; i < pos.length / 3; i++) { uv[i * 2] = pos[i * 3] * 0.22; uv[i * 2 + 1] = pos[i * 3 + 2] * 0.22; } top.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

  const lay = 9, sp = [], si = [], n1 = Array.from({ length: segs }, () => rng()), n2 = Array.from({ length: 7 }, () => rng() * 6.28);
  for (let k = 0; k <= lay; k++) for (let i = 0; i < segs; i++) {
    const t = Math.pow(k / lay, 1.15) * 0.995, a = (i / segs) * Math.PI * 2, rough = k === 0 ? 0 : (0.09 * Math.sin(a * 9 + n2[0] + k * 1.7) + 0.07 * Math.sin(a * 17 + n2[1] - k * 2.3) + (n1[(i * 3 + k * 5) % segs] - 0.5) * 0.16);
    const R = islandRadius(s, a) * Math.max(0.02, islandTaper(t)) * (1 + rough), [x, z] = at(R, a); sp.push(x, k === 0 ? islandHeight(s, x, z) : s.y - s.h * t * (1 + 0.12 * Math.sin(a * 5 + n2[2])), z);
  }
  for (let k = 0; k < lay; k++) for (let i = 0; i < segs; i++) { const a = k * segs + i, b = k * segs + ((i + 1) % segs); si.push(a, b, a + segs, b, b + segs, a + segs); }
  const side = new THREE.BufferGeometry(); side.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); side.setIndex(si);
  return { top, side: toCreasedNormals(boxUV(side, 0.16), 0.55) };
}

// ---- Props: each returns { materialKey: geometry } at scale 1, base at y = 0 ----
const lathe = (pts, n = 16) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const tube = (pts, r0, r1, seg = 10, rad = 7) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, seg, 1, rad), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i <= seg; i++) { c.getPointAt(i / seg, v); const r = r0 + (r1 - r0) * (i / seg); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; p.setXYZ(k, v.x + (p.getX(k) - v.x) * r, v.y + (p.getY(k) - v.y) * r, v.z + (p.getZ(k) - v.z) * r); } } g.computeVertexNormals(); return g; };
const grad = (g, c0, c1, y0, y1) => { const a = new THREE.Color(c0), b = new THREE.Color(c1), p = g.attributes.position, c = new Float32Array(p.count * 3), t = new THREE.Color(); for (let i = 0; i < p.count; i++) { t.copy(a).lerp(b, Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0)))); c.set([t.r, t.g, t.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
const leafBlade = (len, wid, bend, seg = 5) => { const g = new THREE.PlaneGeometry(wid, len, 2, seg), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / len + 0.5, w = Math.sin(Math.min(1, t * 1.1 + 0.08) * Math.PI) * (1 - t * 0.25), x = p.getX(i) * w; p.setXYZ(i, x, Math.sin(t * bend) * len / bend * 0.9, (1 - Math.cos(t * bend)) * len / bend - Math.abs(x) * 0.35); } g.computeVertexNormals(); return g; };

const fluted = (r, y0, y1, n = 24) => { const g = new THREE.CylinderGeometry(r * 0.88, r, y1 - y0, n, 4, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.055 * Math.pow(Math.abs(Math.cos(a * 6)), 0.7); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return T(g, 0, (y0 + y1) / 2, 0); };

export const PROPS = {
  tree: (rng, th) => {
    const lean = 0.5 + rng() * 0.5, trunk = [tube([[0, -0.4, 0], [0.1, 1.2, 0.05], [lean * 0.7, 2.9, 0.2], [lean * 0.9, 4.6, 0]], 0.42, 0.13, 12, 8)], leaf = [], glow = [];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; trunk.push(tube([[0, 0.5, 0], [Math.cos(a) * 0.5, 0.16, Math.sin(a) * 0.5], [Math.cos(a + 0.3) * 1.1, -0.2, Math.sin(a + 0.3) * 1.1]], 0.17, 0.05, 5, 5)); }
    const crown = (x, y, z, s) => { for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28 + ring * 0.35 + rng() * 0.2, g = leafBlade((1.9 - ring * 0.5) * s, 0.72 * s, 2.0 - ring * 0.5); T(g, 0, 0, 0, 0.42 - ring * 0.34 + rng() * 0.15, a, 0); leaf.push(T(grad(g, th.mats.leaf, th.mats.leafTip, -0.2, 0.75 * s), x, y, z)); } const b = new THREE.IcosahedronGeometry(0.16 * s, 1); glow.push(T(b, x, y - 0.06, z)); };
    crown(lean * 0.9, 4.55, 0, 1.25);
    for (const [t, a, l] of [[3.1, 0.6 + rng(), 1.5], [2.5, 3.4 + rng(), 1.7]]) { const x = lean * 0.6, ex = x + Math.cos(a) * l, ez = Math.sin(a) * l; trunk.push(tube([[x * 0.9, t, 0.15], [x + Math.cos(a) * l * 0.5, t + 0.15, Math.sin(a) * l * 0.5], [ex, t + 0.75, ez]], 0.12, 0.055, 6, 5)); crown(ex, t + 0.75, ez, 0.8); }
    return { trunk: tint(boxUV(join(trunk), 0.5)), leaf: join(leaf), glow: join(glow) };
  },
  fern: (rng, th) => { const l = []; for (let i = 0; i < 8; i++) l.push(grad(T(leafBlade(0.75 + rng() * 0.35, 0.2, 1.9, 4), 0, 0, 0, 0.25, (i / 8) * 6.28 + rng() * 0.4, 0), th.grass?.[0] || th.mats.leaf, th.mats.leafTip, 0, 0.6)); return { plant: join(l) }; },
  mushroom: (rng, th) => { const l = [], g = []; for (let i = 0; i < 4; i++) { const x = (rng() - 0.5) * 0.7, z = (rng() - 0.5) * 0.7, h = 0.22 + rng() * 0.4, r = 0.1 + rng() * 0.13; l.push(grad(T(new THREE.CylinderGeometry(0.02, 0.035, h, 6), x, h / 2, z), 0xcfc7b0, 0xeae4d2, 0, h)); l.push(grad(T(new THREE.SphereGeometry(r, 10, 5, 0, 6.283, 0, 1.6), x, h - 0.02, z, 0, 0, 0, 1, 0.7, 1), th.mats.leaf, 0xf2e8d0, h, h + r)); g.push(T(new THREE.CylinderGeometry(r * 0.86, r * 0.5, 0.025, 10), x, h - 0.02, z)); } return { plant: join(l), glow: join(g) }; },
  crystal: (rng) => { const l = []; for (let i = 0; i < 6; i++) { const h = 0.5 + rng() * 1.1, r = 0.08 + rng() * 0.1, a = rng() * 6.28, c = new THREE.CylinderGeometry(r * 0.75, r, h, 6), t = new THREE.ConeGeometry(r * 0.75, r * 2.4, 6); T(t, 0, h / 2 + r * 1.2, 0); const g = join([c, t]); T(g, 0, h / 2 - 0.1, 0); T(g, Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16, 0.45 * Math.sin(a) * rng() * 1.6, 0, -0.45 * Math.cos(a) * rng() * 1.6); l.push(grad(g, 0x5a6a78, 0xffffff, 0, h)); } return { crystal: join(l) }; },
  rock: (rng) => { const g = new THREE.IcosahedronGeometry(0.42, 1), p = g.attributes.position, m = new Map(); for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)}${p.getY(i).toFixed(3)}${p.getZ(i).toFixed(3)}`; if (!m.has(k)) m.set(k, 0.75 + rng() * 0.5); const s = m.get(k); p.setXYZ(i, p.getX(i) * s * 1.2, p.getY(i) * s * 0.75 + 0.08, p.getZ(i) * s); } g.deleteAttribute('uv'); return { rock: tint(boxUV(toCreasedNormals(g, 0.5), 0.5)) }; },
  column: () => ({ stone: tint(boxUV(join([T(slab(1.9, 0.4, 1.9, 0.08), 0, 0.12, 0), T(new THREE.CylinderGeometry(0.72, 0.82, 0.28, 20), 0, 0.45, 0), fluted(0.68, 0.55, 5.3), T(new THREE.CylinderGeometry(0.9, 0.62, 0.42, 20), 0, 5.45, 0), T(slab(2.0, 0.42, 2.0, 0.08), 0, 5.85, 0)]), 0.4)), glow: T(new THREE.TorusGeometry(0.66, 0.035, 5, 28), 0, 4.75, 0, Math.PI / 2) }),
  brokenColumn: (rng) => { const s = fluted(0.68, 0.55, 2.0), p = s.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.9) p.setY(i, 1.5 + 0.7 * Math.sin(p.getX(i) * 3 + 1) * 0.6 + p.getZ(i) * 0.5); s.computeVertexNormals(); return { stone: tint(boxUV(join([T(slab(1.9, 0.4, 1.9, 0.08), 0, 0.12, 0), T(new THREE.CylinderGeometry(0.72, 0.82, 0.28, 20), 0, 0.45, 0), s, T(new THREE.CylinderGeometry(0.55, 0.62, 0.1, 16), 0, 1.35, 0), T(fluted(0.62, 0, 1.7), 1.5, 0.45, 0.8 + rng() * 0.3, 0, 0.6, Math.PI / 2)]), 0.4)) }; },
  arch: () => { const st = [], gl = []; for (const k of [-1, 1]) { st.push(T(slab(1.9, 0.6, 1.9, 0.1), 3.2 * k, 0.2, 0), T(slab(1.35, 4.6, 1.35, 0.12), 3.2 * k, 2.7, 0), T(slab(1.75, 0.45, 1.75, 0.1), 3.2 * k, 5.1, 0)); gl.push(T(new THREE.BoxGeometry(0.08, 2.6, 0.08), 3.2 * k, 2.9, 0.68), T(new THREE.BoxGeometry(0.08, 2.6, 0.08), 3.2 * k, 2.9, -0.68)); } const n = 11; for (let i = 0; i < n; i++) { const a = Math.PI * ((i + 0.5) / n); st.push(T(slab(1.05, 1.25 + (i === 5 ? 0.35 : 0), 1.25 + (i === 5 ? 0.3 : 0), 0.08), Math.cos(a) * 3.25, 5.3 + Math.sin(a) * 2.5, 0, 0, 0, a - Math.PI / 2 + (i === 5 ? 0 : 0))); } gl.push(T(new THREE.TorusGeometry(0.32, 0.05, 6, 20), 0, 7.85, 0.82), T(new THREE.TorusGeometry(0.32, 0.05, 6, 20), 0, 7.85, -0.82)); return { stone: tint(boxUV(join(st), 0.4)), glow: join(gl) }; },
  statue: () => ({ stone: tint(boxUV(join([T(slab(2.0, 0.9, 2.0, 0.12), 0, 0.4, 0), lathe([[0, 0.8], [0.85, 0.85], [0.72, 1.4], [0.5, 2.6], [0.56, 3.2], [0.42, 3.6], [0.2, 3.75], [0, 3.8]], 18), T(new THREE.SphereGeometry(0.34, 14, 10), 0, 4.0, 0.05, 0, 0, 0, 1, 1.2, 1.05), T(lathe([[0.32, -0.3], [0.44, 0], [0.36, 0.35], [0.1, 0.62], [0, 0.66]], 14), 0, 4.0, -0.06, -0.16), tube([[0.5, 3.2, 0], [0.75, 2.6, 0.4], [0.3, 2.45, 0.85]], 0.17, 0.11, 8, 7), tube([[-0.5, 3.2, 0], [-0.75, 2.6, 0.4], [-0.3, 2.45, 0.85]], 0.17, 0.11, 8, 7), T(lathe([[0, 0], [0.2, 0.02], [0.4, 0.2], [0.44, 0.24], [0.36, 0.2], [0, 0.08]], 16), 0, 2.4, 0.95)]), 0.4)), glow: T(new THREE.IcosahedronGeometry(0.2, 1), 0, 2.75, 0.95) }),
  obelisk: () => ({ stone: tint(boxUV(join([T(slab(1.9, 0.5, 1.9, 0.1), 0, 0.2, 0), T(new THREE.CylinderGeometry(0.42, 0.85, 5.8, 4, 4), 0, 3.3, 0, 0, Math.PI / 4), T(new THREE.ConeGeometry(0.42, 0.9, 4), 0, 6.65, 0, 0, Math.PI / 4)]), 0.4)), glow: join([0, 1, 2, 3].map((i) => T(new THREE.BoxGeometry(0.06, 3.4, 0.05), 0, 0, 0)).map((g, i) => { T(g, 0, 3.2, 0.505, -0.052); return T(g, 0, 0, 0, 0, (i * Math.PI) / 2); })) }),
  boiler: () => ({ metal: tint(boxUV(join([T(new THREE.CylinderGeometry(1.45, 1.6, 0.6, 20), 0, 0.3, 0), T(new THREE.CylinderGeometry(1.3, 1.3, 2.9, 20, 3), 0, 2.0, 0), T(new THREE.SphereGeometry(1.3, 20, 8, 0, 6.283, 0, 1.571), 0, 3.45, 0, 0, 0, 0, 1, 0.55, 1), tube([[0.9, 3.6, 0], [1.3, 4.6, 0], [1.35, 6.5, 0]], 0.24, 0.24, 8, 9), tube([[-1.2, 1, 0.3], [-1.9, 1.2, 0.3], [-1.95, -0.5, 0.3]], 0.2, 0.2, 8, 8)]), 0.35)), gear: tint(boxUV(join([0.75, 1.9, 3.1].map((y) => T(new THREE.TorusGeometry(1.33, 0.09, 6, 28), 0, y, 0, Math.PI / 2))), 0.5)), glow: join([T(new THREE.TorusGeometry(0.34, 0.04, 6, 20), 0, 2.1, 1.32), T(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 18), 0, 2.1, 1.3, Math.PI / 2)]) }),
  pylon: () => ({ dark: tint(boxUV(join([T(slab(1.3, 0.5, 1.3, 0.1), 0, 0.2, 0), T(new THREE.CylinderGeometry(0.28, 0.5, 5.2, 8), 0, 2.9, 0), T(new THREE.CylinderGeometry(0.55, 0.3, 0.4, 8), 0, 5.6, 0)]), 0.5)), gear: tint(boxUV(join([1.6, 2.6, 3.6, 4.6].map((y) => T(new THREE.TorusGeometry(0.46, 0.07, 6, 18), 0, y, 0, Math.PI / 2))), 0.5)), glow: join([T(new THREE.SphereGeometry(0.34, 14, 10), 0, 6.0, 0), ...[2.1, 3.1, 4.1].map((y) => T(new THREE.TorusGeometry(0.38, 0.04, 5, 18), 0, y, 0, Math.PI / 2))]) }),
  pod: () => ({ metal: tint(boxUV(join([T(lathe([[0, -0.3], [1.35, 0.1], [1.6, 0.9], [1.35, 1.9], [0.75, 2.6], [0.3, 2.75], [0, 2.75]], 14), 0, 0, 0, 0.28, 0, 0.2), T(slab(1.1, 0.14, 1.6, 0.04), 1.5, 0.35, 1.6, 0.5, 0.7, 0), ...[0, 1, 2].map((i) => T(slab(0.16, 1.7, 0.7, 0.04), Math.cos(i * 2.1 + 0.6) * 1.75, 0.8, Math.sin(i * 2.1 + 0.6) * 1.75, 0, -(i * 2.1 + 0.6), 0.45))]), 0.5)), glow: T(new THREE.TorusGeometry(0.62, 0.06, 6, 24), 0.68, 1.45, 1.12, -0.35, 0.55, 0) }),
};

/** Machine-turned disc for gears, arena floors and round platforms. */
export function discGeometry(s) {
  const list = [], n = Math.round(24 + s.r * 2);
  if (s.mat === 'gear') { list.push(T(new THREE.CylinderGeometry(s.r * 0.93, s.r * 0.9, s.h, n, 1), 0, -s.h / 2, 0)); const teeth = Math.round(s.r * 2.6); for (let i = 0; i < teeth; i++) { const a = (i / teeth) * 6.283; list.push(T(slab(0.8, s.h * 0.8, 0.95, 0.1), Math.sin(a) * s.r * 0.94, -s.h / 2, Math.cos(a) * s.r * 0.94, 0, a, 0)); } return { gear: tint(boxUV(join(list), 0.25)), glow: join([T(new THREE.TorusGeometry(s.r * 0.62, 0.05, 5, 40), 0, 0.01, 0, Math.PI / 2)]) }; }
  const rings = Math.round(s.r / 1.6), pos = [0, 0, 0], idx = [];
  for (let k = 1; k <= rings; k++) for (let i = 0; i < n; i++) { const a = (i / n) * 6.28318; pos.push(Math.sin(a) * s.r * (k / rings), 0, Math.cos(a) * s.r * (k / rings)); }
  for (let i = 0; i < n; i++) idx.push(0, 1 + i, 1 + ((i + 1) % n));
  for (let k = 0; k < rings - 1; k++) for (let i = 0; i < n; i++) { const a = 1 + k * n + i, b = 1 + k * n + ((i + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
  const top = new THREE.BufferGeometry(); top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); top.setIndex(idx); top.computeVertexNormals(); top.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  const side = lathe([[s.r, 0], [s.r + 0.25, -0.25], [s.r + 0.25, -0.9], [s.r * 0.97, -1.2], [s.r * 0.9, -s.h * 0.55], [s.r * 0.55, -s.h], [0, -s.h * 1.25]].reverse(), n);
  const out = { [s.mat]: tint(boxUV(join([top, side]), 0.2)), glow: join([0.34, 0.68, 0.985].map((k) => T(new THREE.TorusGeometry(s.r * k, 0.045, 4, 72), 0, 0.015, 0, Math.PI / 2))) };
  return out;
}

export const mergeAll = join;
export { T as transform, lathe };
