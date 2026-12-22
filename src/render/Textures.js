import * as THREE from 'three';

/** Original surface textures, computed at load: nothing to download, nothing to license. */
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, p, s) { // tileable value noise with period p
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = (n) => ((n % p) + p) % p;
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, p, s, o = 4) { let r = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { r += a * noise(x, y, p, s + i); n += a; x *= 2; y *= 2; p *= 2; a *= 0.5; } return r / n; }
function cells(x, y, p, s) { // Voronoi: [distance to edge, cell id]
  const xi = Math.floor(x), yi = Math.floor(y), w = (n) => ((n % p) + p) % p; let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = xi + i, cy = yi + j, dx = cx + hash(w(cx), w(cy), s) - x, dy = cy + hash(w(cx), w(cy), s + 9) - y, d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; d1 = d; id = hash(w(cx), w(cy), s + 17); } else if (d < d2) d2 = d; }
  return [d2 - d1, id];
}
const st = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

/** Each recipe returns [height, shade, roughness] for u,v in 0..1. */
const RECIPES = {
  stone: (u, v) => { const [e, id] = cells(u * 5 + 0.25 * fbm(u * 6, v * 6, 6, 3), v * 5 + 0.25 * fbm(u * 6, v * 6, 6, 5), 5, 1), c = st(0.0, 0.07, e), f = fbm(u * 8, v * 8, 8, 21, 5); return [c * 0.6 + f * 0.4 + id * 0.12, 0.66 + 0.16 * id + 0.26 * f - 0.3 * (1 - c), 0.72 + 0.24 * f]; },
  tile: (u, v) => { const n = 2, x = u * n, y = v * n, fx = Math.abs((x % 1) - 0.5), fy = Math.abs((y % 1) - 0.5), id = hash(Math.floor(x), Math.floor(y), 4), m = Math.max(fx, fy), g = 1 - st(0.465, 0.49, m), ring = st(0.02, 0.0, Math.abs(Math.hypot(fx, fy) - 0.3)) * (id > 0.5 ? 1 : 0), inl = st(0.012, 0, Math.abs(m - 0.4)), f = fbm(u * 8, v * 8, 8, 33, 5), w = st(0.55, 0.75, fbm(u * 4, v * 4, 4, 40)); return [g * 0.7 + f * 0.24 - ring * 0.2 - inl * 0.16, 0.7 + 0.12 * id + 0.24 * f - 0.36 * (1 - g) - 0.2 * ring - 0.16 * inl - 0.12 * w, 0.5 + 0.34 * f + 0.1 * w]; },
  ground: (u, v) => { const f = fbm(u * 10, v * 10, 10, 51, 5), g = fbm(u * 40, v * 40, 40, 57, 2), p = st(0.52, 0.72, fbm(u * 5, v * 5, 5, 60)); return [f * 0.6 + g * 0.4, 0.66 + 0.36 * f + 0.22 * (g - 0.5) - 0.12 * p, 0.92]; },
  metal: (u, v) => { const x = u * 2, y = v * 2, ix = Math.floor(x), iy = Math.floor(y), split = hash(ix, iy, 71) > 0.5; let fx = x % 1, fy = y % 1; if (split) fy = (fy * 2) % 1; const ex = Math.min(fx, 1 - fx), ey = Math.min(fy, 1 - fy) * (split ? 0.5 : 1), e = Math.min(ex, ey), seam = 1 - st(0.008, 0.02, e), riv = st(0.017, 0.01, Math.hypot(((fx * 6) % 1 - 0.5) / 6, ey - 0.045)) * (ey < 0.06 ? 1 : 0), s = fbm(u * 3, v * 60, 60, 80, 3), f = fbm(u * 6, v * 6, 6, 84, 5), w = st(0.5, 0.75, f), id = hash(ix, iy * 2 + (split && y % 1 > 0.5 ? 1 : 0), 90); return [0.6 - seam * 0.6 + riv * 0.35 + s * 0.05, 0.72 + 0.14 * id + 0.14 * s - 0.5 * seam - 0.24 * w, 0.32 + 0.2 * s + 0.42 * w]; },
  bark: (u, v) => { const r = fbm(u * 14 + 2 * fbm(u * 3, v * 3, 3, 91), v * 3, 14, 95, 4), f = fbm(u * 12, v * 12, 12, 97, 3); return [r, 0.5 + 0.5 * r + 0.14 * f, 0.9]; },
  marble: (u, v) => { const n = 2, fx = Math.abs(((u * n) % 1) - 0.5), fy = Math.abs(((v * n) % 1) - 0.5), g = 1 - st(0.482, 0.495, Math.max(fx, fy)), w = fbm(u * 4, v * 4, 4, 101, 5), vein = st(0.035, 0, Math.abs(fbm(u * 3 + w * 0.8, v * 3, 3, 105, 4) - 0.5)); return [g * 0.7 + w * 0.05, 0.84 + 0.14 * w - 0.3 * vein - 0.34 * (1 - g), 0.46 + 0.26 * w + 0.12 * vein]; },
};

const cache = new Map();
export function textureSet(name, size = 512, strength = 2.2) {
  const key = `${name}${size}`;
  if (cache.has(key)) return cache.get(key);
  const f = RECIPES[name], N = size, H = new Float32Array(N * N), col = new Uint8Array(N * N * 4), orm = new Uint8Array(N * N * 4), nor = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [h, s, r] = f(x / N, y / N), i = y * N + x, c = Math.max(0, Math.min(255, s * 255));
    H[i] = h; col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = c; col[i * 4 + 3] = 255;
    orm[i * 4] = 255; orm[i * 4 + 1] = Math.min(255, r * 255); orm[i * 4 + 2] = 255; orm[i * 4 + 3] = 255;
  }
  const k = (strength * N) / 256;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (H[y * N + ((x + 1) % N)] - H[y * N + ((x + N - 1) % N)]) * k, dy = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * k, l = 1 / Math.hypot(dx, dy, 1);
    nor[i * 4] = (-dx * l * 0.5 + 0.5) * 255; nor[i * 4 + 1] = (-dy * l * 0.5 + 0.5) * 255; nor[i * 4 + 2] = (l * 0.5 + 0.5) * 255; nor[i * 4 + 3] = 255;
  }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const set = { map: tex(col, true), normalMap: tex(nor), roughnessMap: tex(orm) };
  cache.set(key, set);
  return set;
}

/** Soft round sprite shared by every particle. */
let dot;
export function dotTexture() {
  if (dot) return dot;
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { const r = Math.hypot((i % N) - 31.5, Math.floor(i / N) - 31.5) / 31.5, a = Math.max(0, 1 - r); d.set([255, 255, 255, 255 * a * a * (0.6 + 0.4 * a)], i * 4); }
  dot = new THREE.DataTexture(d, N, N); dot.magFilter = dot.minFilter = THREE.LinearFilter; dot.needsUpdate = true;
  return dot;
}
