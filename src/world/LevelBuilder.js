import { topAt, islandRadius } from '../physics/shapes.js';
import { makeRng } from '../utils/math.js';

/** Footprints for props that block movement: [radius, height] at scale 1. */
const PROP_SOLID = {
  tree: [0.38, 5], column: [0.75, 6], brokenColumn: [0.75, 2.2], statue: [1.0, 5], obelisk: [0.8, 7],
  crystalBig: [0.9, 2.6], boiler: [1.6, 4.5], pylon: [0.6, 6], pod: [1.7, 2.2], brazier: [0.5, 1.4],
};

/** Small declarative helper the three level files are written with. */
export class LevelBuilder {
  constructor(meta) {
    Object.assign(this, meta);
    for (const k of ['solids', 'props', 'fragments', 'upgrades', 'lore', 'switches', 'puzzles', 'arenas', 'hazards', 'updrafts', 'checkpoints', 'triggers']) this[k] = [];
    this.rng = makeRng(meta.seed || 1);
    this.keepClear = [];
  }

  ground(x, z, max = Infinity) {
    let y = null;
    for (const s of this.solids) { if (s.barrier || s.prop) continue; const t = topAt(s, x, z); if (t !== null && t <= max && (y === null || t > y)) y = t; }
    if (y === null) throw new Error(`${this.id}: nothing to stand on at ${x}, ${z}`);
    return y;
  }
  solid(s) { this.solids.push(s); return s; }

  island(id, x, z, r, y, o = {}) { return this.solid({ id, kind: 'island', x, z, r, y, h: o.h || r * 1.15, amp: o.amp ?? 0.22, seed: o.seed ?? this.solids.length * 1.7 + 0.5, mat: 'grass', ...o }); }
  /** w along x, d along z, y is the top. */
  box(id, x, z, w, d, y, o = {}) { return this.solid({ id, kind: 'box', x, z, hx: w / 2, hz: d / 2, y, h: o.h ?? 1, yaw: o.yaw || 0, mat: 'stone', ...o }); }
  cyl(id, x, z, r, y, o = {}) { return this.solid({ id, kind: 'cyl', x, z, r, y, h: o.h ?? 1, mat: 'stone', ...o }); }

  /** Light wall that holds a fight in, or a path shut. */
  barrier(id, x, z, w, y, o = {}) { return this.solid({ id, kind: 'box', x, z, hx: w / 2, hz: 0.3, y: y + 7, h: 9, yaw: o.yaw || 0, mat: 'barrier', barrier: true, active: !!o.active, noStand: true, seeThrough: true }); }

  prop(type, x, z, o = {}) {
    const s = o.s || 1, y = o.y ?? this.ground(x, z, o.max);
    const p = { type, x, y, z, s, yaw: o.yaw ?? 0, ...o, y };
    this.props.push(p);
    const f = PROP_SOLID[type];
    if (f && !o.ghost) this.solid({ kind: 'cyl', x, z, r: f[0] * s, y: y + f[1] * s, h: f[1] * s + 0.5, mat: 'none', prop: true, unsafe: true });
    return p;
  }
  arch(x, z, o = {}) {
    const s = o.s || 1, yaw = o.yaw || 0, y = o.y ?? this.ground(x, z), w = 3.2 * s;
    this.props.push({ type: 'arch', x, y, z, s, yaw });
    for (const k of [-1, 1]) this.solid({ kind: 'cyl', x: x + Math.cos(yaw) * w * k, z: z - Math.sin(yaw) * w * k, r: 0.8 * s, y: y + 6 * s, h: 7 * s, mat: 'none', prop: true, unsafe: true });
  }
  wall(x, z, w, h, o = {}) { const y = o.y ?? this.ground(x, z); return this.box(null, x, z, w, o.d || 0.9, y + h, { h: h + 0.4, yaw: o.yaw || 0, mat: o.mat || 'ruin', unsafe: true }); }

  /** Scatter props over an island, away from anything that matters. */
  scatter(isl, type, n, o = {}) {
    const [r0, r1] = o.band || [0.45, 0.88];
    for (let i = 0, tries = 0; i < n && tries < n * 14; tries++) {
      const a = this.rng() * Math.PI * 2, r = islandRadius(isl, a) * (r0 + (r1 - r0) * Math.sqrt(this.rng()));
      const x = isl.x + Math.cos(a) * r, z = isl.z + Math.sin(a) * r;
      if (this.keepClear.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + (o.pad || 0))) continue;
      if (this.solids.some((q) => q.prop && Math.hypot(q.x - x, q.z - z) < q.r + 0.5)) continue; // nothing grows inside a statue
      this.prop(type, x, z, { s: (o.s || 1) * (0.75 + this.rng() * 0.55), yaw: this.rng() * 6.28, ghost: o.ghost });
      if (!o.ghost) this.clear(x, z, o.gap || 2);
      i++;
    }
  }
  clear(x, z, r) { this.keepClear.push({ x, z, r }); }
  /** Keep a walkable lane free of scattered props. */
  lane(points, r = 2.4) {
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, az] = points[i], [bx, bz] = points[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
      for (let k = 0; k <= n; k++) this.clear(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, r);
    }
  }

  frag(x, z, y) { this.fragments.push({ id: `${this.id}-f${this.fragments.length}`, x, z, y: y ?? this.ground(x, z) + 1 }); }
  /** A line (or jump arc, with `hop`) of fragments that doubles as a breadcrumb trail. */
  trail(ax, az, bx, bz, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1), x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      this.frag(x, z, o.y0 !== undefined ? o.y0 + ((o.y1 ?? o.y0) - o.y0) * t + (o.hop || 0) * 4 * t * (1 - t) + 1 : undefined);
    }
  }
  upgrade(kind, x, z, y) { this.upgrades.push({ id: `${this.id}-u${this.upgrades.length}`, kind, x, z, y: y ?? this.ground(x, z) }); this.clear(x, z, 2); }
  echo(x, z, title, text) { this.lore.push({ id: `${this.id}-l${this.lore.length}`, x, z, y: this.ground(x, z), title, text }); this.clear(x, z, 2); }
  sw(id, x, z, kind, o = {}) { this.switches.push({ id, x, z, y: o.y ?? this.ground(x, z), kind, ...o }); this.clear(x, z, 2); }
  puzzle(p) { this.puzzles.push(p); }
  beam(p) { const y = this.ground(p.emitter.x, p.emitter.z); [...p.prisms, p.receptor, p.emitter].forEach((o) => { o.y = this.ground(o.x, o.z); this.clear(o.x, o.z, 2); }); this.puzzles.push({ type: 'beam', y: y + 1.5, ...p }); }
  arena(a) { this.arenas.push({ y: this.ground(a.x, a.z), ...a }); }
  hazard(h) { this.hazards.push({ y: h.y ?? this.ground(h.x, h.z), ...h }); }
  crusher(x, z, w, d, floor, o) { const id = `crush${this.hazards.length}`; this.box(id, x, z, w, d, floor + 9, { h: 4, mat: 'crusher', noStand: true, seeThrough: true }); this.hazards.push({ type: 'crusher', solid: id, x, z, floor, lift: 5, ...o }); }
  updraft(id, x, z, r, y0, y1, o = {}) { this.updrafts.push({ id, x, z, r, y0, y1, speed: 12, ...o }); }
  checkpoint(x, z, yaw = Math.PI) { this.checkpoints.push({ x, z, yaw, y: this.ground(x, z) }); this.clear(x, z, 3); }
  on(x, z, r, o) { this.triggers.push({ id: `${this.id}-t${this.triggers.length}`, x, z, r, ...o }); }
}
