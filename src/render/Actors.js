import * as THREE from 'three';
import { instance, release } from './Models.js';
import { fx, shared } from './Materials.js';
import { boxUV, tint, slab, transform, mergeAll, PROPS } from './Geo.js';
import { stretch } from './LevelView.js';
import { damp, dampAngle, clamp, smooth } from '../utils/math.js';

const S = Math.sin, C = Math.cos;
const DETAIL = { shell: 'metal', metal: 'metal', marble: 'marble', bark: 'bark' };
/** Ease a bone toward an offset from its rest pose. */
const pose = (b, x = 0, y = 0, z = 0, k = 1) => { const r = b.userData.rest.r; b.rotation.x += (r.x + x - b.rotation.x) * k; b.rotation.y += (r.y + y - b.rotation.y) * k; b.rotation.z += (r.z + z - b.rotation.z) * k; };

export class EnemyView {
  constructor(e, gltf, kit, scene) {
    this.e = e; this.kit = kit; this.inst = instance(gltf, kit, DETAIL); this.root = new THREE.Group(); this.root.add(this.inst.root); scene.add(this.root); this.root.position.set(e.x, e.y, e.z); this.yaw = e.yaw; this.age = 0; this.dead = 0; this.phase = Math.random() * 6; this.base = this.inst.mats.glow.emissiveIntensity;
    this.root.scale.setScalar({ skitter: 1.05, sentry: 1, bulwark: 1.02, revenant: 1.05 }[e.type]);
  }
  update(dt) {
    const e = this.e, t = shared.uTime.value + this.phase, b = this.inst.bones, r = this.root; this.age += dt;
    r.position.x = damp(r.position.x, e.x, 30, dt); r.position.y = damp(r.position.y, e.y, 30, dt); r.position.z = damp(r.position.z, e.z, 30, dt); this.yaw = dampAngle(this.yaw, e.yaw, 18, dt); r.rotation.y = this.yaw;
    const k = 1 - Math.exp(-14 * dt), sp = Math.hypot(e.vx, e.vz), wind = e.state === 'wind' ? clamp(e.t / 0.5, 0, 1) : 0, flash = e.flash > 0 ? 9 : 0;
    this.inst.mats.glow.emissiveIntensity = this.base * (1 + wind * 2.2) + flash; for (const n of ['shell', 'metal', 'cloth']) { const m = this.inst.mats[n]; if (m) { m.emissive.setRGB(1, 0.8, 0.6); m.emissiveIntensity = e.flash > 0 ? 0.9 : 0; } }
    let s = smooth(this.age / 0.6); if (!e.alive) { this.dead += dt; s = Math.max(0, 1 - this.dead / 0.28); } r.scale.setScalar(Math.max(0.001, s) * { skitter: 1.05, sentry: 1, bulwark: 1.02, revenant: 1.05 }[e.type]);
    if (e.type === 'skitter') {
      const crouch = wind * 0.24, leap = e.state === 'pounce' ? 1 : 0; b.body.position.y = damp(b.body.position.y, 0.55 - crouch + leap * 0.15 + S(t * 3) * 0.02, 14, dt); pose(b.body, -wind * 0.35 + leap * 0.3 + (e.state === 'flinch' ? -0.5 : 0), 0, 0, k); pose(b.head, S(t * 2) * 0.1, S(t * 1.3) * 0.15, 0, k);
      for (let i = 0; i < 3; i++) for (const [q, sgn] of [['L', 1], ['R', -1]]) { const ph = t * (4 + sp * 2.2) + i * 2.1 + (sgn > 0 ? 0 : 3.14), a = Math.min(1, sp / 3); pose(b[`up${q}${i}`], 0, (S(ph) * 0.42 * a + leap * (i - 1) * 0.5) * sgn, (Math.max(0, C(ph)) * 0.4 * a + leap * 0.5 - crouch * 0.6) * sgn, k * 1.5 > 1 ? 1 : k * 1.5); pose(b[`lo${q}${i}`], 0, 0, (leap * 0.7 + crouch * 0.8) * sgn, k); }
    } else if (e.type === 'sentry') {
      b.ring.rotation.z += dt * (0.7 + wind * 9); b.eye.scale.setScalar(1 + wind * 0.5 + flash * 0.02); for (let i = 0; i < 3; i++) { const p = b[`petal${i}`], a = (i / 3) * 6.283 + 1.571; p.position.set(C(a) * wind * 0.16, S(a) * wind * 0.16, wind * 0.2); } pose(b.body, clamp((this.kit.look?.y - e.y) * -0.04 || 0, -0.4, 0.4), 0, S(t * 1.6) * 0.08, k); b.body.position.y = 0.7 + S(t * 2.1) * 0.06;
    } else if (e.type === 'bulwark') {
      const c = e.state === 'charge', st = e.state === 'stunned', ph = t * (c ? 13 : 4.2), a = c ? 0.6 : Math.min(0.4, sp * 0.16); b.hips.position.y = damp(b.hips.position.y, st ? 0.72 : 1.0 - wind * 0.18 + Math.abs(S(ph)) * 0.06 * a * 3, 10, dt); pose(b.torso, c ? 0.5 : wind * 0.35 + (st ? 0.6 + S(t * 5) * 0.05 : 0), 0, st ? S(t * 3) * 0.08 : 0, k); pose(b.head, st ? 0.5 : -(c ? 0.4 : 0), 0, 0, k);
      for (const [q, sg] of [['L', 1], ['R', -1]]) { pose(b[`leg${q}`], S(ph) * a * sg, 0, 0, k * 1.6 > 1 ? 1 : k * 1.6); pose(b[`shin${q}`], Math.max(0, C(ph) * sg) * a * 1.2 + (st ? 0.5 : 0), 0, 0, k); } pose(b.armL, st ? 0.5 : -0.35 - wind * 0.3, st ? 0.9 : -0.1, st ? 0.5 : 0, k); pose(b.foreL, st ? 0 : -0.35, 0, 0, k); pose(b.armR, st ? 0.3 : 0.2 + wind * 0.9 - (c ? 0.8 : 0), 0, -0.1, k); pose(b.foreR, -0.5 - wind * 0.5, 0, 0, k); this.inst.mats.glow.emissiveIntensity *= st ? 2.4 : 1;
    } else {
      const fade = e.state === 'fade' ? Math.max(0.02, 1 - e.t / 0.3) : 1, w = wind, sl = e.state === 'slash' || (e.state === 'rest' && e.t < 0.35) ? 1 : 0; r.scale.x *= fade; r.scale.z *= fade; r.scale.y *= 2 - fade; b.hips.position.y = 1.02 + S(t * 1.8) * 0.07; pose(b.hips, clamp(sp * 0.05, 0, 0.3), 0, S(t * 1.2) * 0.05, k); pose(b.chest, 0.05 + sl * 0.3, -w * 0.9 + sl * 1.0, 0, sl ? 0.5 : k); pose(b.head, 0.05, w * 0.7 - sl * 0.6, 0, k); pose(b.armR, -0.25 - w * 1.0 - sl * 1.2, -w * 0.5 + sl * 0.6, -0.22 - w * 1.3 + sl * 1.0, sl ? 0.5 : k); pose(b.foreR, -0.4 - w * 0.5 + sl * 0.4, 0, 0, k); pose(b.armL, -0.3, 0, 0.35 + S(t) * 0.05, k); pose(b.foreL, -0.7, 0, 0, k);
    }
    return this.dead < 0.3;
  }
  dispose() { release(this.kit, this.inst); this.root.removeFromParent(); }
}

export class BossView {
  constructor(b, gltf, kit, scene) {
    this.b = b; this.kit = kit; this.inst = instance(gltf, kit, { ...DETAIL, shell: b.kind === 'orrum' ? 'stone' : 'metal', cloth: undefined }); this.root = new THREE.Group(); this.root.add(this.inst.root); this.world = new THREE.Group(); scene.add(this.root, this.world); this.yaw = b.yaw; this.k = 0; this.owned = []; this.die = 0; this.root.position.set(b.x, b.kind === 'vael' ? b.y : b.floorY, b.z); this.open = 0;
    this[`${b.kind}Init`]?.();
  }
  own(o) { this.owned.push(o); return o; }
  mesh(g, m, parent = this.world, cast = true) { const x = new THREE.Mesh(this.own(g), m); x.castShadow = cast; x.receiveShadow = cast; parent.add(x); return x; }
  glow(i = 1) { const m = this.kit.own(this.kit.glow.clone()); m.emissiveIntensity = i; return this.own(m); }

  update(dt) {
    const b = this.b, t = shared.uTime.value, k = 1 - Math.exp(-7 * dt), r = this.root; this.yaw = dampAngle(this.yaw, b.yaw, 14, dt);
    r.position.x = damp(r.position.x, b.x, 26, dt); r.position.z = damp(r.position.z, b.z, 26, dt); r.rotation.y = this.yaw; this.open = damp(this.open, b.exposed || b.state === 'dying' ? 1 : 0, 6, dt); this.wake = damp(this.wake || 0, b.state === 'dormant' ? 0 : b.state === 'intro' ? smooth((b.t - 0.8) / 2.6) : 1, 3, dt);
    const flash = b.flash > 0 ? 1 : 0; this.inst.mats.glow.emissiveIntensity = (0.25 + 3.4 * this.wake) * (b.state === 'dying' ? Math.max(0, 1 - b.t / 3) : 1) + flash * 5; if (this.inst.mats.core) this.inst.mats.core.emissiveIntensity = 1 + this.open * (6 + 2 * S(t * 12)) + flash * 14;
    for (const n of ['shell', 'marble', 'metal']) { const m = this.inst.mats[n]; if (m) { m.emissive.setRGB(1, 0.75, 0.5); m.emissiveIntensity = flash * 0.5; } }
    if (b.state === 'dying') this.die = Math.min(1, b.t / 4);
    this[b.kind](dt, b, t, k); r.visible = !(b.state === 'dying' && b.t > 4.2 && b.kind !== 'orrum'); return true;
  }

  // ---- ORRUM ----
  orrumInit() {
    const { b, kit } = this, col = PROPS.obelisk();
    this.pill = b.pillars.map((p) => { const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.scale.set(1.15, 0.8, 1.15); this.world.add(g); this.mesh(col.stone.clone(), kit.tile, g); const m = this.glow(0.5); this.mesh(col.glow.clone(), m, g, false); const c = this.mesh(new THREE.OctahedronGeometry(0.55, 0), m, g, false); c.position.y = 7.9; const ring = this.mesh(new THREE.TorusGeometry(1.5, 0.05, 5, 48), m, g, false); ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; return { p, m, c, ring }; });
    Object.values(col).forEach((g) => g.dispose());
    const cy = this.own(new THREE.CylinderGeometry(0.75, 0.75, 1, 20, 1, true)); this.beam = new THREE.Mesh(cy, this.own(fx.beam(0xffb84a, 1.5))); this.beam.renderOrder = 4; this.back = new THREE.Mesh(cy, this.own(fx.beam(0x8ff4ff, 1.7))); this.back.renderOrder = 4; this.world.add(this.beam, this.back); this.beam.visible = this.back.visible = false; this.beam.frustumCulled = this.back.frustumCulled = false;
  }
  orrum(dt, b, t, k) {
    const B = this.inst.bones, w = this.wake, r = this.root, sm = b.state === 'smash' ? b.t : -1, wv = b.state === 'wave' ? b.t : -1, ex = this.open, br = S(t * 1.2) * 0.03; r.position.y = b.floorY - this.die * this.die * 7;
    const up = sm >= 0 ? (sm < 0.8 ? smooth(sm / 0.75) : Math.max(0, 1 - (sm - 0.8) * 7)) : wv >= 0 ? (wv % 0.75 < 0.95 && wv < 1 ? smooth(wv / 0.85) * (wv < 0.9 ? 1 : 0) : 0) : 0, down = sm > 0.85 ? Math.max(0, 1 - (sm - 0.95) * 2.4) : wv > 0.92 ? Math.max(0, 1 - (wv - 1) * 1.4) : 0, ch = b.state === 'beamCharge' ? clamp(b.t, 0, 1) : b.state === 'beamFire' ? 1 : 0;
    pose(B.torso, 0.42 * (1 - w) + br - up * 0.22 + down * 0.45 + ex * 0.55 - ch * 0.12 + this.die * 0.3, 0, S(t * 0.7) * 0.02 + this.die * 0.2, k); B.torso.position.y = damp(B.torso.position.y, 2.6 - ex * 1.5 - (1 - w) * 0.6, 5, dt); pose(B.head, 0.5 * (1 - w) - up * 0.3 + ex * 0.35 - (b.state === 'intro' && b.t > 2.6 && b.t < 4.4 ? 0.7 : 0), 0, S(t * 0.9) * 0.04, k);
    for (const [q, s] of [['L', 1], ['R', -1]]) { const mine = sm < 0 || s > 0 ? 1 : 0.35; pose(B[`arm${q}`], -up * 2.5 * mine - down * 1.0 * mine - ex * 0.3 + ch * 0.5, 0, (0.12 + br + up * 0.25 + ex * 0.3 + ch * 0.35) * s, sm > 0.8 && sm < 1 ? 0.45 : k); pose(B[`fore${q}`], -0.25 - up * 0.7 + down * 0.1 - ch * 0.5 - (b.state === 'mortar' ? 1.1 * Math.abs(S(b.t * 9)) : 0), 0, 0, k); pose(B[`door${q}`], 0, (ch * 0.9 + ex * 2.1) * s, 0, k); }
    B.core.scale.setScalar(0.85 + ex * 0.4 + ch * 0.5 + 0.05 * S(t * 9) * (ex + ch)); this.inst.mats.core.emissiveIntensity += ch * 9;
    for (const q of this.pill) { q.m.emissiveIntensity = damp(q.m.emissiveIntensity, q.p.on ? 4.5 + S(t * 5) : 0.45, 6, dt) + q.p.flash * 1.5; q.c.rotation.y = t * (q.p.on ? 2.5 : 0.4); q.c.position.y = 7.9 + S(t * 1.5 + q.p.i) * 0.1; q.ring.scale.setScalar(q.p.on ? 1 + 0.06 * S(t * 4) : 0.8); }
    const a = { x: b.x + S(this.yaw) * 2.6, y: b.floorY + 4.0, z: b.z + C(this.yaw) * 2.6 }; this.beam.visible = !!b.beam || (b.state === 'beamCharge' && b.t > 0.9); if (this.beam.visible) { const len = b.beam?.len ?? 28, yw = b.beam?.yaw ?? this.yaw, w2 = b.beam ? 1 : 0.1; this.beam.scale.x = this.beam.scale.z = w2 * (1 + 0.1 * S(t * 40)); stretch(this.beam, a, { x: b.x + S(yw) * len, y: b.floorY + 1.0, z: b.z + C(yw) * len }); }
    const rf = b.reflect, since = rf ? b.world.time - rf.t : 9; this.back.visible = since < 0.7; if (this.back.visible) { this.back.scale.x = this.back.scale.z = 1.1 * (1 - since / 0.7); stretch(this.back, rf.from, a); }
  }

  // ---- KARRION ----
  karrionInit() {
    const { b, kit } = this;
    this.vv = b.vents.map((v) => { const g = new THREE.Group(); g.position.set(v.x, v.y, v.z); this.world.add(g); const m = this.glow(0.4); m.emissive.set(0x7fd8ff); this.mesh(tint(boxUV(mergeAll([transform(new THREE.TorusGeometry(2.5, 0.2, 6, 40), 0, 0.05, 0, Math.PI / 2), ...[-2, -1, 0, 1, 2].map((i) => transform(slab(0.18, 0.12, 4.8 * Math.sqrt(1 - (i / 2.6) ** 2), 0.03, 9), i * 0.9, 0.05, 0))]))), kit.metal, g); const d = this.mesh(new THREE.CircleGeometry(2.4, 32), m, g, false); d.rotation.x = -Math.PI / 2; d.position.y = 0.03; const s = new THREE.Group(); s.position.set(v.vx, v.y, v.vz); s.rotation.y = Math.atan2(b.cx - v.vx, b.cz - v.vz); this.world.add(s); this.mesh(tint(boxUV(mergeAll([transform(new THREE.CylinderGeometry(0.4, 0.55, 1.1, 10), 0, 0.55, 0), transform(slab(0.7, 0.3, 0.5, 0.06, 9), 0, 1.2, 0)]))), kit.metal, s); const wh = this.mesh(tint(mergeAll([new THREE.TorusGeometry(0.5, 0.07, 6, 24), transform(new THREE.BoxGeometry(0.95, 0.08, 0.08)), transform(new THREE.BoxGeometry(0.08, 0.95, 0.08))])), m, s, false); wh.position.set(0, 1.45, 0.35); return { v, m, wh }; });
  }
  karrion(dt, b, t, k) {
    const B = this.inst.bones, r = this.root, ex = this.open, rev = b.state === 'aim' ? clamp(b.t, 0, 1) : 0, go = b.state === 'charge' ? 1 : 0, w = this.wake, st = b.state === 'stomp' ? b.t : -1, up = st >= 0 && st < 0.85 ? smooth(st / 0.7) : 0; r.position.y = b.floorY + up * 0.9 + (rev + go + (1 - w) * 0) * 0.03 * S(t * 60) - this.die * 1.2; r.rotation.x = damp(r.rotation.x, -up * 0.5 + go * 0.04 - rev * 0.06 + this.die * 0.15, 12, dt);
    this.roll = (this.roll || 0) + (Math.hypot(b.vx, b.vz) + rev * 14) * dt * 0.8; B.drum.rotation.x = this.roll; B.wheelL.rotation.x = B.wheelR.rotation.x = this.roll * 1.1; B.body.position.y = damp(B.body.position.y, 2.2 - (1 - w) * 0.5 + 0.05 * S(t * 7) * w - ex * 0.4, 6, dt); pose(B.body, rev * 0.08 - go * 0.05 + ex * 0.1, 0, ex * 0.06 * S(t * 3), k); pose(B.head, (1 - w) * 0.5 - rev * 0.2 + (b.state === 'spit' ? -0.4 : 0) + ex * 0.45, 0, 0, k);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.785, p = B[`plate${i}`], q = p.userData.rest.p; p.position.set(q.x + S(a) * ex * 0.75, q.y - ex * 0.15, q.z + C(a) * ex * 0.75); pose(p, C(a) * ex * 1.0, 0, -S(a) * ex * 1.0, k); } B.core.scale.setScalar(0.8 + ex * 0.7); this.inst.mats.glow.emissiveIntensity *= 1 + rev * 1.6 + go;
    if (ex > 0.5) this.inst.mats.glow.emissive.setHex(0x86d4ff); else this.inst.mats.glow.emissive.setHex(0xff5a14);
    for (const q of this.vv) { q.m.emissiveIntensity = damp(q.m.emissiveIntensity, q.v.on > 0 ? 5 : q.v.spent > 0 ? 0.02 : 0.16 + 0.05 * S(t * 3), 6, dt); q.wh.rotation.z += dt * (q.v.on > 0 ? 6 : 0); }
  }

  // ---- VAEL ----
  vaelInit() {
    const { b, kit } = this, col = PROPS.column(); this.inst.root.scale.setScalar(1.22);
    this.anc = b.anchors.map((a) => { const g = new THREE.Group(); g.position.set(a.x, b.floorY, a.z); this.world.add(g); this.mesh(tint(boxUV(mergeAll([transform(new THREE.CylinderGeometry(2.45, 2.7, 9, 12, 3), 0, 2.5, 0), transform(new THREE.CylinderGeometry(2.75, 2.3, 0.7, 12), 0, 6.65, 0), transform(new THREE.CylinderGeometry(2.9, 2.9, 0.5, 12), 0, 0.2, 0)]), 0.3)), kit.throne, g); const m = this.glow(0.4); this.mesh(mergeAll([1.6, 3.4, 5.2].map((y) => transform(new THREE.TorusGeometry(2.56, 0.05, 5, 40), 0, y, 0, Math.PI / 2))), m, g, false); const c = this.mesh(new THREE.OctahedronGeometry(0.85, 0), m, g, false); c.position.y = 8.3; const l = new THREE.Mesh(this.own(new THREE.CylinderGeometry(0.1, 0.1, 1, 8, 1, true)), this.own(fx.beam(0xcfa8ff, 1.1))); l.renderOrder = 4; l.frustumCulled = false; this.world.add(l); return { a, m, c, l }; }); Object.values(col).forEach((g) => g.dispose());
    // The throne itself
    const T = new THREE.Group(); T.position.set(b.cx, b.floorY, b.cz - 21); this.world.add(T); this.mesh(tint(boxUV(mergeAll([transform(slab(8, 1, 6, 0.15, 3), 0, 0.5, 0), transform(slab(6, 1, 5, 0.15, 3), 0, 1.4, -0.3), transform(slab(3, 1.2, 2.6, 0.15, 3), 0, 2.4, -0.4), transform(slab(3.2, 9, 0.8, 0.15, 3), 0, 6.4, -1.8), transform(slab(0.7, 1.4, 2.6, 0.1, 3), 1.5, 3.4, -0.4), transform(slab(0.7, 1.4, 2.6, 0.1, 3), -1.5, 3.4, -0.4), transform(slab(1.2, 6.4, 0.7, 0.12, 3), 2.5, 5.0, -2.0, 0, 0, -0.18), transform(slab(1.2, 6.4, 0.7, 0.12, 3), -2.5, 5.0, -2.0, 0, 0, 0.18)]), 0.3)), kit.throne, T); this.mesh(mergeAll([transform(new THREE.TorusGeometry(2.6, 0.09, 6, 60, 5.2), 0, 11.2, -1.8, 0, 0, 2.1), transform(new THREE.TorusGeometry(3.4, 0.05, 6, 60, 4.6), 0, 11.2, -1.9, 0, 0, 2.4)]), kit.gold, T); this.mesh(transform(new THREE.BoxGeometry(0.08, 6, 0.05), 0, 7, -1.37), kit.glow, T, false);
  }
  vael(dt, b, t, k) {
    const B = this.inst.bones, r = this.root, ex = this.open, w = this.wake, cast = b.state === 'cast' ? 1 : 0, wl = b.state === 'windLunge' ? clamp(b.t / 0.6, 0, 1) : 0, lu = b.state === 'lunge' ? 1 : 0, sg = b.state === 'stagger' ? 1 : 0; r.position.y = damp(r.position.y, b.y + S(t * 1.5) * 0.12 * (1 - ex) + (b.state === 'dying' ? this.die * 5 : 0), 12, dt); if (b.state === 'dying') r.scale.setScalar(Math.max(0.01, 1 - Math.pow(this.die, 4)));
    B.hips.position.y = damp(B.hips.position.y, 1.35 - ex * 0.55, 8, dt); pose(B.hips, lu * 0.6 - wl * 0.15 + ex * 0.25, 0, 0, k); pose(B.chest, S(t * 1.3) * 0.02 - cast * 0.18 + ex * 0.45 + sg * 0.3, -wl * 0.7 + lu * 0.6, 0, lu ? 0.5 : k); pose(B.head, (1 - w) * 0.6 + ex * 0.5 - cast * 0.15, wl * 0.5 - lu * 0.5, 0, k);
    const duel = b.phase === 3 ? 1 : 0; pose(B.armR, -0.15 - cast * 2.4 - wl * 0.7 - lu * 1.5, -wl * 0.4, -0.25 - cast * 0.35 - wl * 1.3, lu ? 0.55 : k); pose(B.foreR, -0.3 - wl * 0.5 + lu * 0.3, 0, 0, k); pose(B.armL, -0.15 - cast * 2.2 - duel * 0.2, 0, 0.25 + cast * 0.45 + S(t) * 0.04, k); pose(B.foreL, -0.35 - duel * 0.5, 0, 0, k); const sw = damp(B.sword.scale.x, duel && !ex ? 1 : 0.01, 5, dt); B.sword.scale.setScalar(sw);
    for (let i = 0; i < 8; i++) pose(B[`robe${i}`], S(t * 1.7 + i) * 0.07 + lu * 0.7 + 0.12, 0, C(t * 1.3 + i * 1.7) * 0.05, k); B.crown.rotation.z += dt * (0.25 + cast * 1.6) * (1 - ex); const left = b.phase === 1 ? b.shards : b.phase === 3 ? b.guard : b.anchors.filter((a) => a.on).length; for (let i = 0; i < 3; i++) B[`shard${i}`].scale.setScalar(damp(B[`shard${i}`].scale.x, i < left && b.alive ? 1 : 0.01, 9, dt));
    for (const q of this.anc) { q.m.emissiveIntensity = damp(q.m.emissiveIntensity, q.a.on ? 5 + S(t * 6) : 0.25, 6, dt); q.c.rotation.y = t * (q.a.on ? 3 : 0.3); q.c.scale.setScalar(damp(q.c.scale.x, q.a.on ? 1 : 0.4, 6, dt)); q.l.visible = q.a.on; if (q.a.on) stretch(q.l, { x: q.a.x, y: q.a.y, z: q.a.z }, { x: r.position.x, y: r.position.y + 2, z: r.position.z }); }
  }

  dispose() { release(this.kit, this.inst); this.root.removeFromParent(); this.world.removeFromParent(); this.owned.forEach((o) => o.dispose()); }
}
