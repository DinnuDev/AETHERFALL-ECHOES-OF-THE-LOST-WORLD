import * as THREE from 'three';
import { PROPS, boxUV, tint, slab, rampBox, islandGeometry, discGeometry, transform, mergeAll, clean } from './Geo.js';
import { fx, shared } from './Materials.js';
import { pointInside } from '../physics/shapes.js';
import { makeRng, smooth, damp } from '../utils/math.js';

const CHUNK = 64;
const V = new THREE.Vector3(), O = new THREE.Object3D(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

/** Draws the static level, its mechanisms and its pickups from simulation state. */
export class LevelView {
  constructor(world, kit, quality) {
    Object.assign(this, { world, kit, quality, theme: kit.theme, root: new THREE.Group(), dynamic: [], tick: [], owned: [], chunks: new Map(), lastBeam: new Map() });
    this.rng = makeRng(world.level.seed * 31);
    this.solids(); this.flush(); this.props(); if (this.theme.grass) this.grass();
    this.mechanisms(); this.pickups();
  }

  keep(x) { this.owned.push(x); return x; }
  mesh(geo, mat, o = {}) { const m = new THREE.Mesh(geo, mat); m.castShadow = o.cast ?? true; m.receiveShadow = o.receive ?? true; (o.parent || this.root).add(m); this.keep(geo); return m; }
  effect(geo, mat, o = {}) { const m = new THREE.Mesh(geo, mat); m.renderOrder = o.order ?? 3; (o.parent || this.root).add(m); this.keep(geo); this.keep(mat); return m; }

  /** Queue world-space geometry to be merged with its neighbours. */
  stat(key, geo, x, z) { const id = `${key}|${Math.floor(z / CHUNK)}`; if (!this.chunks.has(id)) this.chunks.set(id, []); this.chunks.get(id).push(clean(geo)); }

  /** Baked occlusion: probe the collision world around every vertex and store the result in its colour. */
  bake(geo) {
    geo.computeBoundingBox(); const b = geo.boundingBox, near = this.world.level.solids.filter((s) => !s.barrier && !s.motion && s.mat !== 'bridge' && s.mat !== 'crusher' && s.x + s.bound > b.min.x - 2 && s.x - s.bound < b.max.x + 2 && s.z + s.bound > b.min.z - 2 && s.z - s.bound < b.max.z + 2);
    const p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color, dirs = [[0.8, 0.5, 0], [-0.8, 0.5, 0], [0, 0.5, 0.8], [0, 0.5, -0.8], [0.4, 0.8, 0.4], [-0.4, 0.8, -0.4]];
    for (let i = 0; i < p.count; i++) {
      let occ = 0; const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), x = p.getX(i) + nx * 0.12, y = p.getY(i) + ny * 0.12, z = p.getZ(i) + nz * 0.12;
      for (const d of dirs) for (const [r, w] of [[0.45, 0.6], [1.5, 0.4]]) { const X = x + (d[0] + nx * 0.6) * r, Y = y + (d[1] * Math.max(0.2, ny) + ny * 0.4) * r, Z = z + (d[2] + nz * 0.6) * r; if (near.some((s) => pointInside(s, X, Y, Z))) occ += w; }
      const k = (1 - 0.62 * (occ / 6)) * (ny < -0.3 ? 0.62 : 0.86 + 0.14 * Math.max(0, ny)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
    }
    return geo;
  }

  flush() {
    for (const [id, list] of this.chunks) {
      const key = id.split('|')[0], g = mergeAll(list); list.forEach((x) => x.dispose());
      const m = this.mesh(g, this.kit[key], { cast: key !== 'glow' && key !== 'strip', receive: key !== 'glow' && key !== 'strip' }); m.matrixAutoUpdate = false;
    }
    this.chunks.clear();
  }

  solids() {
    const { kit, world } = this;
    for (const s of world.level.solids) {
      if (s.mat === 'none') continue;
      if (s.barrier) { this.barrier(s); continue; }
      const moving = s.motion || s.liftTo !== undefined || s.crumble || s.mat === 'bridge' || s.mat === 'crusher';
      if (s.kind === 'island') { this.island(s); continue; }
      if (moving) { this.moving(s); continue; }
      const parts = this.shape(s);
      for (const [key, g] of Object.entries(parts)) { transform(g, s.x, s.y, s.z, 0, s.yaw || 0); if (key !== 'glow' && key !== 'strip') this.bake(g); this.stat(key, g, s.x, s.z); }
    }
  }

  /** Geometry for a solid in its own frame, origin on its top face. */
  shape(s) {
    if (s.kind === 'cyl') return discGeometry(s);
    const w = s.hx * 2, d = s.hz * 2, key = { grate: 'metal' }[s.mat] || s.mat, out = {};
    if (s.ramp) { const g = rampBox(w, s.h, d, s.ramp); out[key] = tint(boxUV(g)); return out; }
    const body = [transform(slab(w, s.h, d), 0, -s.h / 2, 0)];
    if (key === 'metal' && w > 9) { // keel, ribs and a lit kerb make plates read as machinery
      for (let i = -1; i <= 1; i++) body.push(transform(slab(1.2, 2.4, d * 0.86, 0.1, 4), i * w * 0.32, -s.h - 1.1, 0));
      body.push(transform(slab(w * 0.7, 1.1, 1.4, 0.1, 4), 0, -s.h - 0.6, d * 0.25), transform(slab(w * 0.7, 1.1, 1.4, 0.1, 4), 0, -s.h - 0.6, -d * 0.25));
    }
    if ((key === 'marble' || key === 'tile') && Math.min(w, d) > 4) { body.push(transform(slab(w * 0.82, 1.3, d * 0.82, 0.2, 4), 0, -s.h - 0.6, 0)); body.push(transform(new THREE.ConeGeometry(Math.min(w, d) * 0.42, Math.min(w, d) * 0.85, 6, 2), 0, -s.h - 1.1 - Math.min(w, d) * 0.42, 0, Math.PI, 0.4, 0, w / Math.min(w, d), 1, d / Math.min(w, d))); }
    out[key] = tint(boxUV(mergeAll(body)));
    if (key === 'metal' || key === 'marble') { const e = 0.07, gl = [], X = w / 2 - 0.35, Z = d / 2 - 0.35; for (const k of [-1, 1]) gl.push(transform(new THREE.BoxGeometry(e, 0.03, d - 1.2), X * k, 0.012, 0), transform(new THREE.BoxGeometry(w - 1.2, 0.03, e), 0, 0.012, Z * k)); out.strip = mergeAll(gl); }
    return out;
  }

  island(s) {
    const { top, side } = islandGeometry(s), th = this.theme.mats, a = new THREE.Color(th.ground), b = new THREE.Color(th.groundEdge), c = new THREE.Color(), p = top.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i) - s.x, p.getZ(i) - s.z) / s.r, n = 0.5 + 0.5 * Math.sin(p.getX(i) * 0.7 + s.seed) * Math.cos(p.getZ(i) * 0.6 - s.seed); c.copy(a).lerp(b, smooth((d - 0.78 + n * 0.12) / 0.24) * 0.85 + n * 0.16); col.set([c.r, c.g, c.b], i * 3); }
    top.setAttribute('color', new THREE.BufferAttribute(col, 3)); this.stat('ground', this.bake(top.toNonIndexed()), s.x, s.z);
    const n = side.attributes.position.count, cs = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const t = Math.min(1, (s.y - side.attributes.position.getY(i)) / s.h), k = 1.05 - 0.5 * t; cs.set([k, k, k], i * 3); } side.setAttribute('color', new THREE.BufferAttribute(cs, 3)); this.stat('rock', side, s.x, s.z);
  }

  moving(s) {
    const g = new THREE.Group(); this.root.add(g); let extra = null;
    if (s.mat === 'crusher') {
      const w = s.hx * 2, d = s.hz * 2, warn = this.keep(this.kit.glow.clone());
      this.mesh(tint(boxUV(mergeAll([transform(slab(w, s.h, d, 0.2), 0, -s.h / 2, 0), transform(slab(w * 0.5, 14, d * 0.6, 0.1, 5), 0, 7, 0), ...[-1, 0, 1].map((k) => transform(slab(w * 0.24, 0.5, d * 0.9, 0.08), k * w * 0.32, -s.h - 0.02, 0))]))), this.kit.dark, { parent: g });
      this.mesh(mergeAll([1, -1].flatMap((k) => [transform(new THREE.BoxGeometry(w * 0.9, 0.14, 0.05), 0, -s.h + 0.7, (d / 2 + 0.02) * k), transform(new THREE.BoxGeometry(w * 0.9, 0.06, 0.05), 0, -s.h + 1.1, (d / 2 + 0.02) * k)])), warn, { parent: g, cast: false });
      const h = this.world.level.hazards.find((q) => q.solid === s.id);
      for (const k of [-1, 1]) { const post = tint(boxUV(slab(0.9, 11, d + 0.8, 0.12, 5))); this.mesh(transform(post, s.x + (s.hx + 0.55) * k, h.floor + 4, s.z), this.kit.metal); }
      extra = () => { warn.emissiveIntensity = h.warn ? 5 + 4 * Math.sin(shared.uTime.value * 40) : 1.6; if (h.warn) g.position.y += Math.sin(shared.uTime.value * 70) * 0.03; };
    } else {
      for (const [key, geo] of Object.entries(this.shape(s))) this.mesh(geo, this.kit[key], { parent: g, cast: key !== 'glow' && key !== 'strip' });
      if (s.crumble) extra = (dt, v) => { if (s.crack) g.position.x += Math.sin(shared.uTime.value * 60) * 0.05 * (s.crack / s.crumble), g.position.y -= 0.12 * (s.crack / s.crumble); if (!s.active) { v.fall = (v.fall || 0) + dt; g.position.y -= 14 * v.fall * v.fall; g.rotation.z = v.fall * 0.5; } else { v.fall = 0; g.rotation.z = 0; } };
    }
    this.dynamic.push({ s, g, extra, k: s.active ? 1 : 0 });
  }

  barrier(s) {
    const mat = fx.barrier(this.theme.mats.glow), g = new THREE.PlaneGeometry(s.hx * 2, 6, 1, 1); g.translate(0, 3, 0);
    const m = this.effect(g, mat); m.position.set(s.x, s.y - 7, s.z); m.rotation.y = s.yaw || 0; mat.uniforms.uSize.value.set(s.hx * 2, 6);
    this.tick.push((dt) => { const u = mat.uniforms.uOn; u.value = damp(u.value, s.active ? 1 : 0, 6, dt); m.visible = u.value > 0.02; });
  }

  props() {
    const groups = new Map();
    for (const p of this.world.level.props) { if (!PROPS[p.type]) { this[p.type]?.(p); continue; } const v = Math.floor(this.rng() * (p.type === 'tree' ? 3 : 2)), k = `${p.type}|${v}|${Math.floor(p.z / CHUNK)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
    const geo = new Map(), skip = this.quality.level === 0 ? 0.5 : 0;
    for (const [k, list0] of groups) {
      const [type, v] = k.split('|'), gk = `${type}|${v}`;
      if (!geo.has(gk)) { geo.set(gk, PROPS[type](makeRng(100 + v * 13 + type.length), this.theme)); Object.values(geo.get(gk)).forEach((g) => this.keep(g)); }
      const small = type === 'fern' || type === 'mushroom' || type === 'rock', list = small && skip ? list0.filter((_, i) => i % 2) : list0; if (!list.length) continue;
      for (const [key, g] of Object.entries(geo.get(gk))) {
        const im = new THREE.InstancedMesh(g, this.kit[key], list.length);
        list.forEach((p, i) => { O.position.set(p.x, p.y - 0.03, p.z); O.rotation.set(0, p.yaw, 0); O.scale.setScalar(p.s); O.updateMatrix(); im.setMatrixAt(i, O.matrix); });
        im.computeBoundingSphere(); im.castShadow = !small && key !== 'glow'; im.receiveShadow = key !== 'glow'; this.root.add(im); this.keep(im);
      }
    }
  }

  waterfall(p) {
    const g = new THREE.PlaneGeometry(p.w, 1, 6, 24), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const t = 0.5 - a.getY(i), x = a.getX(i); a.setXYZ(i, x * (1 + t * 0.4), t < 0.06 ? 0.1 : 0.1 - Math.pow((t - 0.06) / 0.94, 1.15) * p.len, -0.9 + Math.min(1, t / 0.06) * 0.9 + 2.4 * Math.sqrt(Math.max(0, t - 0.06)) + 0.25 * Math.cos(x * 1.4)); g.attributes.uv.setY(i, t); }
    const m = this.effect(g, (this.waterMat ||= fx.water()), { order: 1 }); m.position.set(p.x, p.y, p.z); m.rotation.y = p.yaw; (this.falls ||= []).push(p);
  }

  glyphwall(p) {
    const u = this.world.puzzles.find((q) => q.id === p.puzzle); this.mesh(tint(boxUV(transform(slab(10, 5, 0.7, 0.15), p.x, p.y + 2.5, p.z))), this.kit.dark);
    const mats = [0, 1, 2, 3].map((i) => { const m = this.keep(this.kit.glow.clone()); this.mesh(transform(glyph(i, 0.62), -3.45 + i * 2.3 + p.x, p.y + 2.7, p.z + 0.4), m, { cast: false }); return m; });
    this.tick.push(() => { const t = shared.uTime.value % 5.2, step = Math.floor(t / 0.85), on = t % 0.85 < 0.62 && step < 4 ? Number(u.order[step].slice(1)) : -1; mats.forEach((m, i) => { m.emissiveIntensity = u.solved ? 3 : i === on ? 7 : 0.35; }); });
  }

  grass() {
    const g = bladeTuft(this.theme.grass), per = this.quality.grass; if (!per) return; this.keep(g);
    for (const s of this.world.level.solids) {
      if (s.kind !== 'island') continue;
      const boss = Math.hypot(s.x - this.world.level.boss.x, s.z - this.world.level.boss.z) < 5, n = Math.round(Math.PI * s.r * s.r * per * (boss ? 0.45 : 1)), im = new THREE.InstancedMesh(g, this.kit.grass, n); let i = 0;
      for (let k = 0; k < n; k++) { const a = this.rng() * 6.283, r = s.r * Math.sqrt(this.rng()) * 0.95, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, patch = Math.sin(x * 0.45 + s.seed) + Math.sin(z * 0.5 - s.seed) + Math.sin((x + z) * 0.23); if (patch < (boss ? 0.5 : -0.7)) continue; const y = this.world.physics.groundAt(x, z, s.y + 1.2); if (!y || y.solid !== s || this.world.level.checkpoints.some((c) => Math.hypot(c.x - x, c.z - z) < 1.75)) continue; const h = (0.55 + this.rng() * 0.6) * (0.8 + 0.18 * patch) * (1.15 - (r / s.r) * 0.35); O.position.set(x, y.y - 0.02, z); O.rotation.set(0, this.rng() * 6.28, 0); O.scale.set(0.9 + this.rng() * 0.5, h, 0.9 + this.rng() * 0.5); O.updateMatrix(); im.setMatrixAt(i++, O.matrix); }
      im.count = i; im.computeBoundingSphere(); im.receiveShadow = true; this.root.add(im); this.keep(im); im.userData.at = s;
      this.tick.push((dt, cam) => { im.visible = Math.hypot(cam.x - s.x, cam.z - s.z) < s.r + this.quality.grassFar; });
    }
  }

  mechanisms() {
    const { world, kit } = this, glow = () => this.keep(kit.glow.clone());
    for (const s of world.switches) {
      const g = new THREE.Group(); g.position.set(s.x, s.y, s.z); this.root.add(g); const m = glow();
      if (s.kind === 'crystal') { this.mesh(tint(boxUV(mergeAll([transform(slab(1.3, 0.35, 1.3, 0.08), 0, 0.12, 0), transform(new THREE.CylinderGeometry(0.4, 0.55, 0.4, 8), 0, 0.45, 0)]))), kit[world.level.id === 'throne' ? 'gold' : 'stone'], { parent: g }); const c = this.mesh(new THREE.OctahedronGeometry(0.5, 0), m, { parent: g, cast: false }); c.scale.set(0.8, 1.5, 0.8); const r = this.mesh(new THREE.TorusGeometry(0.75, 0.03, 5, 32), m, { parent: g, cast: false }); this.tick.push(() => { const t = shared.uTime.value; c.position.y = 1.45 + Math.sin(t * 1.6 + s.x) * 0.08; c.rotation.y = t * (s.on ? 2.4 : 0.5); r.position.y = c.position.y; r.rotation.set(1.2 + Math.sin(t * 0.7) * 0.3, t * (s.on ? 2 : 0.4), 0); }); } else if (s.kind === 'conduit') { this.mesh(tint(boxUV(mergeAll([transform(slab(1.2, 0.5, 1.2, 0.1), 0, 0.2, 0), transform(new THREE.CylinderGeometry(0.22, 0.38, 1.2, 10), 0, 0.9, 0), transform(slab(0.9, 0.18, 0.7, 0.05), 0, 1.5, 0.1, 0.4)]))), kit.metal, { parent: g }); this.mesh(mergeAll([transform(new THREE.TorusGeometry(0.62, 0.08, 6, 28), 0, 2.4, 0), transform(new THREE.IcosahedronGeometry(0.26, 1), 0, 2.4, 0), transform(new THREE.BoxGeometry(0.6, 0.04, 0.3), 0, 1.62, 0.13, 0.4)]), m, { parent: g, cast: false }); } else { this.mesh(tint(boxUV(mergeAll([transform(new THREE.CylinderGeometry(0.42, 0.6, 1.0, 8), 0, 0.5, 0), transform(slab(1.1, 0.2, 1.0, 0.06), 0, 1.06, 0, 0.35)]))), kit.metal, { parent: g }); this.mesh(transform(glyph(s.glyph, 0.3), 0, 1.2, 0.03, -Math.PI / 2 + 0.35), m, { parent: g, cast: false }); }
      this.tick.push(() => { const p = s.t > 0 && s.t < 3 ? 0.5 + 0.5 * Math.sin(shared.uTime.value * 16) : 1; m.emissiveIntensity = (s.on ? 5 * p : 0.7 + 0.25 * Math.sin(shared.uTime.value * 2)) + s.flash * 14; });
    }
    for (const p of world.puzzles) if (p.type === 'beam') this.prismPuzzle(p);

    for (const c of world.level.checkpoints) {
      const i = world.level.checkpoints.indexOf(c), m = glow(), g = new THREE.Group(); g.position.set(c.x, c.y, c.z); this.root.add(g);
      this.mesh(tint(boxUV(mergeAll([transform(new THREE.CylinderGeometry(1.5, 1.62, 0.08, 32), 0, 0.02, 0)]))), kit[this.theme.plate || { garden: 'tile', machine: 'metal', throne: 'marble' }[world.level.id]], { parent: g, cast: false }); this.mesh(mergeAll([transform(new THREE.TorusGeometry(1.3, 0.03, 4, 48), 0, 0.07, 0, Math.PI / 2), transform(new THREE.TorusGeometry(0.7, 0.02, 4, 40), 0, 0.07, 0, Math.PI / 2), ...[0, 1, 2, 3].map((k) => transform(new THREE.BoxGeometry(0.04, 0.02, 0.5), Math.sin(k * 1.571) * 1.0, 0.07, Math.cos(k * 1.571) * 1.0, 0, k * 1.571))]), m, { parent: g, cast: false });
      const bm = fx.updraft(this.theme.mats.glow); bm.uniforms.uLen.value = 5; const col = this.effect(transform(new THREE.CylinderGeometry(1.3, 1.3, 3, 28, 1, true), 0, 1.5, 0), bm, { parent: g }); let k = 0;
      this.tick.push((dt) => { const on = world.checkpoint === i; k = damp(k, on ? 1 : 0, 3, dt); m.emissiveIntensity = 0.7 + k * 3; bm.uniforms.uOn.value = k * 0.22; col.visible = k > 0.02; });
    }

    const holo = fx.beam(this.theme.mats.glow, 0.85); holo.uniforms.uLen.value = 3; this.keep(holo);
    const fig = this.keep(new THREE.LatheGeometry([[0, 0], [0.4, 0], [0.33, 0.5], [0.22, 1.0], [0.27, 1.32], [0.1, 1.48], [0.14, 1.6], [0.15, 1.72], [0.08, 1.86], [0, 1.88]].map(([x, y]) => new THREE.Vector2(x, y)), 18));
    for (const l of world.level.lore) { const m = new THREE.Mesh(fig, holo); m.position.set(l.x, l.y + 0.12, l.z); m.renderOrder = 3; this.root.add(m); this.mesh(transform(new THREE.TorusGeometry(0.55, 0.025, 4, 32), l.x, l.y + 0.06, l.z, Math.PI / 2), kit.glow, { cast: false }); this.tick.push((dt, cam) => { m.rotation.y = Math.sin(shared.uTime.value * 0.4 + l.x) * 0.6; m.position.y = l.y + 0.14 + Math.sin(shared.uTime.value * 1.2 + l.z) * 0.05; m.visible = Math.hypot(cam.x - l.x, cam.z - l.z) < 60; }); }

    for (const h of world.level.hazards) {
      if (h.type === 'zone') { const list = []; for (let i = 0; i < 26; i++) { const a = this.rng() * 6.28, r = Math.sqrt(this.rng()) * h.r * 0.92, H = 0.5 + this.rng() * 0.8; list.push(transform(new THREE.ConeGeometry(0.09, H, 5), Math.cos(a) * r, H / 2 - 0.05, Math.sin(a) * r, (this.rng() - 0.5) * 0.9, 0, (this.rng() - 0.5) * 0.9)); } const g = mergeAll(list), n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const t = Math.min(1, Math.max(0, g.attributes.position.getY(i))); c.set([0.16 + t * 0.9, 0.05 + t * 0.1, 0.12 + t * 0.2], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = this.mesh(g, kit.plant); m.position.set(h.x, h.y, h.z); }
      if (h.type === 'laser') { const g = new THREE.Group(); g.position.set(h.x, h.y, h.z); this.root.add(g); this.mesh(tint(boxUV(mergeAll([transform(new THREE.CylinderGeometry(0.4, 0.55, 0.75, 12), 0, -0.2, 0), transform(new THREE.SphereGeometry(0.42, 14, 8, 0, 6.283, 0, 1.571), 0, 0.16, 0)]))), kit.dark, { parent: g }); const bm = this.keep(fx.beam(0xff3d2a, 0.8)); bm.uniforms.uLen.value = h.len; for (let i = 0; i < h.arms; i++) { const a = (i / h.arms) * Math.PI * 2, b = this.effect(transform(new THREE.CylinderGeometry(0.11, 0.11, h.len, 8, 1, true), 0, 0, 0, Math.PI / 2), bm, { parent: g }); b.position.set((Math.sin(a) * h.len) / 2, 0, (Math.cos(a) * h.len) / 2); b.rotation.y = a; } this.tick.push(() => { g.rotation.y = h.angle || 0; }); }
    }
    this.draftViews = new Map();
    this.coreView();
  }

  prismPuzzle(p) {
    const { kit } = this, stone = (x, y, z) => this.mesh(tint(boxUV(transform(mergeAll([transform(slab(1.2, 0.4, 1.2, 0.1), 0, 0.15, 0), transform(new THREE.CylinderGeometry(0.28, 0.42, 0.9, 8), 0, 0.7, 0)]), x, y, z))), kit.stone);
    for (const m of p.prisms) { stone(m.x, m.y, m.z); const c = this.mesh(transform(new THREE.CylinderGeometry(0.42, 0.42, 0.75, 3), 0, 0, 0, 0, Math.PI / 6 + Math.PI / 2), kit.crystal, { cast: false }); tint(c.geometry); const arrow = this.mesh(transform(new THREE.ConeGeometry(0.12, 0.4, 4), 0, 0, 0.72, Math.PI / 2), kit.glow, { parent: c, cast: false }); arrow.renderOrder = 1; let yaw = m.dir * 0.7854; this.tick.push((dt) => { let t = m.dir * 0.7854; while (t < yaw - 0.4) t += 6.28318; yaw = damp(yaw, t, 9, dt); c.position.set(m.x, p.y, m.z); c.rotation.y = yaw; }); }
    stone(p.emitter.x, p.emitter.y, p.emitter.z); this.mesh(transform(new THREE.IcosahedronGeometry(0.4, 1), p.emitter.x, p.y, p.emitter.z), kit.glow, { cast: false });
    stone(p.receptor.x, p.receptor.y, p.receptor.z); const rm = this.keep(kit.glow.clone()); this.mesh(mergeAll([transform(new THREE.TorusGeometry(0.62, 0.09, 8, 30), p.receptor.x, p.y + 0.1, p.receptor.z, 0, Math.PI / 2), transform(new THREE.IcosahedronGeometry(0.22, 1), p.receptor.x, p.y + 0.1, p.receptor.z)]), rm, { cast: false });
    const bm = this.keep(fx.beam(this.theme.mats.glow, 0.95)), geo = this.keep(new THREE.CylinderGeometry(0.1, 0.1, 1, 10, 1, true)), segs = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(geo, bm); m.renderOrder = 3; m.visible = false; this.root.add(m); return m; });
    this.tick.push(() => { rm.emissiveIntensity = p.solved ? 6 : 0.5; if (this.lastBeam.get(p) === p.pathVersion) return; this.lastBeam.set(p, p.pathVersion); segs.forEach((m, i) => { const a = p.path[i], b = p.path[i + 1]; m.visible = !!b; if (b) stretch(m, a, b); }); });
  }

  /** The restored core, revealed when a boss falls. */
  coreView() {
    const { world, kit } = this, g = new THREE.Group(), m = this.keep(kit.glow.clone()); g.visible = false; this.root.add(g);
    const orb = this.mesh(new THREE.IcosahedronGeometry(0.75, 3), m, { parent: g, cast: false }), rings = [1.25, 1.6, 1.95].map((r) => this.mesh(new THREE.TorusGeometry(r, 0.05, 6, 56), kit.gold || kit.stone, { parent: g })); tint(orb.geometry); rings.forEach((r) => tint(r.geometry));
    const bm = this.keep(fx.beam(this.theme.mats.glow, 1.3)); bm.uniforms.uLen.value = 60; const beam = this.effect(transform(new THREE.CylinderGeometry(0.9, 0.9, 90, 18, 1, true), 0, 45, 0), bm, { parent: g }); let k = 0, lit = 0;
    this.tick.push((dt) => { g.visible = world.coreReady; if (!g.visible) return; const b = world.boss, t = shared.uTime.value; k = damp(k, 1, 1.4, dt); lit = damp(lit, world.complete ? 1 : 0, 1.6, dt); g.position.set(b.cx, b.floorY + 1.7 + 0.12 * Math.sin(t * 1.4) + lit * 1.6, b.cz); g.scale.setScalar(k); m.emissiveIntensity = 1.4 + lit * 9; rings.forEach((r, i) => r.rotation.set(t * (0.4 + i * 0.2) * (1 + lit * 3), t * (0.3 - i * 0.25) * (1 + lit * 3), i)); beam.scale.set(lit, 1, lit); beam.visible = lit > 0.01; });
  }

  pickups() {
    const { world } = this, max = world.fragments.length + 60; const g = mergeAll([transform(new THREE.OctahedronGeometry(0.17, 0), 0, 0, 0, 0, 0, 0.2, 0.75, 1.6, 0.75), transform(new THREE.OctahedronGeometry(0.075, 0), 0.24, 0.12, 0), transform(new THREE.OctahedronGeometry(0.06, 0), -0.2, -0.14, 0.1)]);
    const mat = this.keep(new THREE.MeshStandardMaterial({ color: 0x0a2a30, emissive: 0x4fe6ff, emissiveIntensity: 3.4, roughness: 0.2 })); mat.customProgramCacheKey = () => `${this.kit.id}|`;
    const im = (this.frags = new THREE.InstancedMesh(g, mat, max)); im.frustumCulled = false; this.keep(g); this.keep(im); this.root.add(im);
    const hm = this.keep(new THREE.MeshStandardMaterial({ color: 0x06200f, emissive: 0x4dff8a, emissiveIntensity: 3, roughness: 0.3 })); hm.customProgramCacheKey = mat.customProgramCacheKey; const hg = this.keep(mergeAll([new THREE.BoxGeometry(0.44, 0.15, 0.15), new THREE.BoxGeometry(0.15, 0.44, 0.15), new THREE.BoxGeometry(0.15, 0.15, 0.44)])); this.orbs = this.keep(new THREE.InstancedMesh(hg, hm, 48)); this.orbs.frustumCulled = false; this.orbs.count = 0; this.root.add(this.orbs);
    const colors = { lens: 0x9ffbe8, hearth: 0xff9a7a, stride: 0xffd27a, vital: 0x7dffb0, capacitor: 0x5fd4ff, resonance: 0xffc46a };
    for (const u of world.upgradeItems) { const m = this.keep(new THREE.MeshStandardMaterial({ color: 0x101010, emissive: colors[u.kind], emissiveIntensity: 3 })), o = new THREE.Group(); o.position.set(u.x, u.y + 1.2, u.z); this.root.add(o); this.mesh(new THREE.IcosahedronGeometry(0.34, 0), m, { parent: o, cast: false }); const r = this.mesh(new THREE.TorusGeometry(0.62, 0.04, 6, 36), m, { parent: o, cast: false }), r2 = this.mesh(new THREE.TorusGeometry(0.8, 0.025, 6, 36), m, { parent: o, cast: false }); this.tick.push(() => { o.visible = !u.taken; const t = shared.uTime.value; o.rotation.y = t; r.rotation.x = t * 1.4; r2.rotation.x = -t; o.position.y = u.y + 1.2 + Math.sin(t * 1.5) * 0.12; }); }
  }

  update(dt, camera, focus) {
    const { world } = this, t = shared.uTime.value;
    for (const v of this.dynamic) {
      const { s, g } = v, appear = s.mat === 'bridge' || s.crumble; v.k = damp(v.k, s.active ? 1 : 0, s.mat === 'bridge' ? 3.2 : 8, dt);
      g.visible = !appear || v.k > 0.01 || (s.crumble && v.fall < 1.4); g.position.set(s.x - (s.delta?.x || 0) * (1 - shared.alpha), s.y - (s.delta?.y || 0) * (1 - shared.alpha), s.z - (s.delta?.z || 0) * (1 - shared.alpha)); g.rotation.y = (s.yaw || 0) - (s.delta?.rot || 0) * (1 - shared.alpha); if (s.mat === 'bridge') { g.scale.set(1, 1, Math.max(0.001, v.k)); g.position.y -= (1 - v.k) * 1.5; } v.extra?.(dt, v);
    }
    for (const f of this.tick) f(dt, camera, focus);
    for (const u of world.updrafts) { let v = this.draftViews.get(u); if (!v) { const len = u.y1 - u.y0 + 3, m = fx.updraft(this.theme.mats.glow); m.uniforms.uLen.value = len; const mesh = this.effect(transform(new THREE.CylinderGeometry(u.r, u.r * 0.8, len, 28, 1, true), u.x, u.y0 + len / 2, u.z), m); v = { m, mesh }; this.draftViews.set(u, v); } const q = v.m.uniforms.uOn; q.value = damp(q.value, u.active && world.updrafts.includes(u) ? 1 : 0, 3, dt); v.mesh.visible = q.value > 0.02; }
    let n = 0, h = 0; const orb = (f, i) => { if (h >= 48) return; O.position.set(f.x, f.y + Math.sin(t * 2.6 + i) * 0.08, f.z); O.rotation.set(0, t * 1.8 + i, 0); O.scale.setScalar(1 + 0.1 * Math.sin(t * 5 + i)); O.updateMatrix(); this.orbs.setMatrixAt(h++, O.matrix); }; const put = (f, i) => { V.set(f.x, f.y + Math.sin(t * 2.2 + i) * 0.1, f.z); Q.setFromAxisAngle(UP, t * 2 + i); O.position.copy(V); O.quaternion.copy(Q); O.scale.setScalar(1); O.updateMatrix(); this.frags.setMatrixAt(n++, O.matrix); };
    world.fragments.forEach((f, i) => { if (!f.taken && Math.abs(f.z - focus.z) < 90) put(f, i); }); world.drops.forEach((f, i) => f.kind === 'health' ? orb(f, i) : n < this.frags.instanceMatrix.count && put(f, i));
    this.orbs.count = h; this.orbs.visible = h > 0; if (h) this.orbs.instanceMatrix.needsUpdate = true;
    this.frags.count = n; this.frags.instanceMatrix.needsUpdate = true;
  }

  dispose() { this.root.removeFromParent(); this.owned.forEach((o) => o.dispose?.()); }
}

/** Point a unit cylinder from a to b. */
export function stretch(m, a, b) { V.set(b.x - a.x, b.y - a.y, b.z - a.z); const l = V.length() || 1e-3; m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); m.quaternion.setFromUnitVectors(UP, V.divideScalar(l)); m.scale.set(m.scale.x, l, m.scale.z); if (m.material.uniforms?.uLen) m.material.uniforms.uLen.value = l; }

/** Four original glyphs built from bars and rings. */
function glyph(i, s) {
  const b = (x, y, w, h, r = 0) => transform(new THREE.BoxGeometry(w * s, h * s, 0.06), x * s, y * s, 0, 0, 0, r), t = (r, a = 6.283, z = 0) => transform(new THREE.TorusGeometry(r * s, 0.07 * s, 4, 30, a), 0, 0, 0, 0, 0, z);
  return mergeAll([[t(0.8), b(0, 0, 0.14, 0.9)], [t(0.8, 3.14, 0), b(0, -0.05, 1.6, 0.14), b(0, -0.5, 0.14, 0.8)], [b(0, 0.35, 1.3, 0.14, 0.7), b(0, -0.35, 1.3, 0.14, -0.7), b(0.62, 0, 0.14, 1.0)], [t(0.42), b(0, 0.75, 0.14, 0.5), b(0.65, -0.4, 0.14, 0.5, 1.05), b(-0.65, -0.4, 0.14, 0.5, -1.05)]][i]);
}

function bladeTuft([c0, c1]) {
  const a = new THREE.Color(c0).multiplyScalar(0.62), b = new THREE.Color(c1), pos = [], col = [], nor = [], rng = makeRng(9);
  for (let i = 0; i < 6; i++) { const t = rng() * 6.28, r = rng() * 0.24, x = Math.cos(t) * r, z = Math.sin(t) * r, f = rng() * 6.28, w = 0.022 + rng() * 0.014, h = 0.4 + rng() * 0.35, l = 0.12 + rng() * 0.16, dx = Math.cos(f), dz = Math.sin(f), P = (k, u) => [x + dx * w * k * (1 - u * 0.4) - dz * l * u * u, h * u, z + dz * w * k * (1 - u * 0.4) + dx * l * u * u], tri = (...v) => v.forEach(([k, u]) => { pos.push(...P(k, u)); const m = a.clone().lerp(b, u * (0.7 + 0.3 * rng())); col.push(m.r, m.g, m.b); nor.push(0, 1, 0); }); tri([-1, 0], [1, 0], [1, 0.55]); tri([-1, 0], [1, 0.55], [-1, 0.55]); tri([-1, 0.55], [1, 0.55], [0, 1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
