import * as THREE from 'three';
import { shared } from '../render/Materials.js';
import { damp, clamp, angleTo, dampAngle } from '../utils/math.js';
import { instance } from '../render/Models.js';

const LOWER = /^(hips|leg|shin|foot)/;
const STRIDE = { walk: 1.9, run: 4.5, sprint: 5.8 };
const ONE = new Set(['jump', 'doubleJump', 'land', 'dodge', 'dash', 'attack1', 'attack2', 'attack3', 'shoot', 'hurt', 'interact', 'victory', 'death']);

/**
 * Kael on screen. Every clip is split into a lower- and an upper-body half and
 * each half cross-fades on its own, so he can swing or shoot without breaking stride.
 */
export class PlayerAnimation {
  constructor(gltf, kit, scene) {
    this.inst = instance(gltf, kit, { armor: 'metal', slate: 'metal', trim: 'metal' });
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.tilt.add(this.inst.root); scene.add(this.root); this.scene = scene;
    this.mixer = new THREE.AnimationMixer(this.inst.root); this.layers = { lower: {}, upper: {} };
    for (const c of gltf.animations) for (const [k, keep] of [['lower', (n) => LOWER.test(n)], ['upper', (n) => !LOWER.test(n)]]) {
      const clip = new THREE.AnimationClip(`${c.name}_${k}`, c.duration, c.tracks.filter((t) => keep(t.name.split('.')[0]))), a = this.mixer.clipAction(clip);
      a.play(); a.setEffectiveWeight(0); a.timeScale = 0; this.layers[k][c.name] = { a, w: 0, dur: c.duration };
    }
    this.t = {}; this.phase = 0; this.oneLower = null; this.yaw = null; this.lean = 0; this.pitch = 0; this.bladeK = 0.12; this.drawn = 0;
    this.light = new THREE.PointLight(0x5ce9ff, 1.6, 7, 1.6); this.light.position.set(0, 1.1, -1.1); this.root.add(this.light);
    this.trail(); this.ribbons = [this.ribbon(0.11), this.ribbon(-0.11)];
  }

  play(name, layer = 'both') { this.t[name] = 0; if (layer !== 'upper') this.oneLower = name; this.oneUpper = name; }

  on(e) {
    const m = { jump: 'jump', doubleJump: 'doubleJump', dash: 'dash', dodge: 'dodge', playerHurt: 'hurt', playerDeath: 'death', coreRestored: 'victory' }[e.type];
    if (m) this.play(m);
    if (e.type === 'respawn' || e.type === 'fall') { this.oneLower = this.oneUpper = null; this.ribbons.forEach((r) => { r.init = false; }); this.yaw = null; }
    if (e.type === 'swing') { this.play(`attack${e.combo + 1}`); this.drawn = 1.6; }
    if (e.type === 'shoot') this.play('shoot', 'upper');
    if (e.type === 'land' && e.power > 0.32) this.play('land');
    if (['switch', 'prism', 'pillar', 'vent', 'lore'].includes(e.type) && this.lastState === 'move') this.play('interact', 'upper');
  }

  /** Which clips each half of the body wants right now. */
  targets(p) {
    const s = p.speed, low = {}, loco = {};
    if (s < 0.3) loco.idle = 1; else if (s < 3.2) { const k = clamp(s / 3, 0, 1); loco.idle = 1 - k; loco.walk = k; } else if (s < 7.2) { const k = clamp((s - 3.2) / 3.4, 0, 1); loco.walk = 1 - k; loco.run = k; } else { const k = clamp((s - 7.6) / 2.6, 0, 1); loco.run = 1 - k; loco.sprint = k; }
    const done = (n, f = 1) => this.t[n] >= this.layers.lower[n].dur * f;
    if (this.oneLower && !['victory', 'death'].includes(this.oneLower) && done(this.oneLower, this.oneLower === 'land' ? (s > 2 ? 0.3 : 0.95) : 0.98)) this.oneLower = null;
    if (this.oneUpper && !['victory', 'death'].includes(this.oneUpper) && done(this.oneUpper, this.oneUpper === 'land' ? (s > 2 ? 0.3 : 0.95) : 0.98)) this.oneUpper = null;
    if (p.grounded && ['jump', 'doubleJump'].includes(this.oneLower) && this.t[this.oneLower] > 0.08) this.oneLower = this.oneUpper = null;
    if (this.oneLower?.startsWith('attack') && (s > 3.5 || !p.grounded) && this.t[this.oneLower] > 0.2) this.oneLower = null;
    const air = !p.grounded && !this.floaty;
    if (this.oneLower) low[this.oneLower] = 1; else if (air) low.fall = 1; else Object.assign(low, loco);
    let up = {}; if (this.oneUpper) up[this.oneUpper] = 1; else if (p.aiming) up.aim = 1; else if (air) up.fall = 1; else up = { ...loco };
    return [low, up];
  }

  update(dt, p, pos, alpha) {
    this.lastState = p.state; if (this.yaw === null) this.yaw = p.yaw;
    this.airT = p.grounded ? 0 : (this.airT || 0) + dt; this.floaty = this.airT < 0.09 && p.vy <= 0; // small steps should not flicker into a fall
    const turn = angleTo(this.yaw, p.yaw); this.yaw = dampAngle(this.yaw, p.yaw, 22, dt);
    this.root.position.set(pos.x, pos.y, pos.z); this.root.rotation.y = this.yaw;
    this.lean = damp(this.lean, p.grounded && p.state === 'move' ? clamp(-turn * p.speed * 0.13, -0.32, 0.32) : 0, 8, dt); this.tilt.rotation.z = this.lean;

    const [low, up] = this.targets(p), s = p.speed, stride = STRIDE.walk + (STRIDE.run - STRIDE.walk) * clamp((s - 3) / 4, 0, 1) + (STRIDE.sprint - STRIDE.run) * clamp((s - 7.6) / 3, 0, 1), before = this.phase;
    this.phase = (this.phase + (s / stride) * dt) % 1;
    if (p.grounded && s > 1.5 && Math.floor(before * 2) !== Math.floor(this.phase * 2)) this.onStep?.(s);
    for (const k in this.t) this.t[k] += dt;
    for (const [L, want] of [[this.layers.lower, low], [this.layers.upper, up]]) {
      const rate = Object.keys(want).some((n) => ONE.has(n)) ? 26 : 13; let sum = 0;
      for (const n in L) { const l = L[n]; l.w = damp(l.w, want[n] || 0, rate, dt); if (l.w < 0.002) l.w = 0; sum += l.w; }
      for (const n in L) { const l = L[n]; l.a.setEffectiveWeight(l.w / (sum || 1)); l.a.time = STRIDE[n] ? this.phase * l.dur : ONE.has(n) ? Math.min(this.t[n] ?? l.dur, l.dur - 1e-3) : (shared.uTime.value % l.dur); }
    }
    this.mixer.update(0);

    // Blade: a stub at rest, full length while fighting.
    this.drawn = Math.max(0, this.drawn - dt); const want = p.attacking ? 1 : this.drawn > 0 ? 0.62 : 0.14; this.bladeK = damp(this.bladeK, want, p.attacking ? 40 : 7, dt);
    const b = this.inst.bones.blade; b.scale.set(1, this.bladeK * 1.12, 0.5 + 0.5 * this.bladeK); this.inst.mats.blade.emissiveIntensity = 2.6 + 3 * this.bladeK;
    const low1 = p.hp / p.maxHp < 0.3 ? 0.55 + 0.45 * Math.sin(shared.uTime.value * 7) : 1; this.inst.mats.energy.emissiveIntensity = 3.2 * low1 * (0.55 + 0.45 * (p.energy / p.maxEnergy)); this.light.intensity = 1.6 * low1 + (p.attacking ? 7 : 0);
    this.inst.root.visible = !(p.invuln > 0 && !['dodge', 'dash'].includes(p.state) && p.hurtT <= 0 && !p.dead && Math.floor(shared.uTime.value * 18) % 3 === 0);
    this.root.updateMatrixWorld(true);
    this.updateTrail(p); this.ribbons.forEach((r) => this.updateRibbon(r, dt, p));
  }

  trail() {
    const n = (this.tn = 36), g = (this.tg = new THREE.BufferGeometry()), idx = []; for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)); const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([i / (n - 1), 0, i / (n - 1), 1], i * 4); g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); g.setIndex(idx);
    this.tm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float k; varying vec2 vUv; void main(){ float a=pow(max(vUv.x,0.),1.6)*pow(max(vUv.y,0.),1.4)*k; gl_FragColor=vec4(mix(vec3(.05,.5,1.),vec3(.75,1.,1.),vUv.y*vUv.x)*a*3.4,a);}' });
    this.tmesh = new THREE.Mesh(g, this.tm); this.tmesh.frustumCulled = false; this.tmesh.renderOrder = 5; this.scene.add(this.tmesh); this.hist = [];
  }
  updateTrail(p) {
    const b = this.inst.bones.blade, base = b.localToWorld(new THREE.Vector3(0, -0.12, 0)), tip = b.localToWorld(new THREE.Vector3(0, -1.18, 0)), live = p.attacking && p.t > 0.03 && p.t < 0.32, H = this.hist, K = this.tm.uniforms.k;
    if (this.trailSwing !== p.swing) { this.trailSwing = p.swing; H.length = 0; }
    if (live || !H.length) { // fill in the arc between frames so fast swings stay round
      const l = H[H.length - 1]; if (l) { const d0 = l[1].clone().sub(l[0]), d1 = tip.clone().sub(base), r0 = d0.length(), r1 = d1.length(); for (let i = 1; i < 4; i++) { const k = i / 4, q = l[0].clone().lerp(base, k); H.push([q, q.clone().add(d0.clone().lerp(d1, k).setLength(r0 + (r1 - r0) * k))]); } }
      H.push([base, tip]);
    } else if (K.value > 0.02) H.splice(0, 3); while (H.length > this.tn) H.shift(); if (!H.length) H.push([base, tip]);
    K.value = damp(K.value, live ? 1 : 0, live ? 40 : 14, 1 / 60); this.tmesh.visible = K.value > 0.02 && H.length > 2;
    const a = this.tg.attributes.position; for (let i = 0; i < this.tn; i++) { const h = H[Math.max(0, i - (this.tn - H.length))]; a.setXYZ(i * 2, h[0].x, h[0].y, h[0].z); a.setXYZ(i * 2 + 1, h[1].x, h[1].y, h[1].z); } a.needsUpdate = true;
  }

  /** Two light-woven streamers from the reactor: simple rope physics, and they read motion beautifully. */
  ribbon(side) {
    const n = 12, g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)); const uv = new Float32Array(n * 4); for (let i = 0; i < n; i++) uv.set([0, i / (n - 1), 1, i / (n - 1)], i * 4); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { uTime: shared.uTime }, vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float e=abs(vUv.x-.5)*2.; float edge=smoothstep(.62,.95,e); float w=.5+.5*sin(vUv.y*22.-uTime*5.); vec3 c=mix(vec3(.05,.16,.2),vec3(.35,1.9,2.4),edge*.9+w*.16); gl_FragColor=vec4(c,(.55+edge*.45)*smoothstep(1.,.6,vUv.y)); }' });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; this.scene.add(mesh); return { side, n, g, m, mesh, p: Array.from({ length: n }, () => new THREE.Vector3()), q: Array.from({ length: n }, () => new THREE.Vector3()), init: false };
  }
  updateRibbon(r, dt) {
    const L = 0.115, chest = this.inst.bones.chest, a = chest.localToWorld(new THREE.Vector3(r.side, 0.2, -0.2)), right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), back = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), t = shared.uTime.value;
    if (!r.init || r.p[0].distanceTo(a) > 4) { r.p.forEach((v, i) => { v.copy(a).addScaledVector(back, i * L * 0.4); v.y -= i * L * 0.9; r.q[i].copy(v); }); r.init = true; }
    const h = Math.min(dt, 1 / 30); r.p[0].copy(a);
    for (let i = 1; i < r.n; i++) { const v = r.p[i], q = r.q[i], x = v.x, y = v.y, z = v.z, k = i / r.n; v.x += (v.x - q.x) * 0.92 + (back.x * 1.6 + Math.sin(t * 2.1 + i * 0.6 + r.side * 9) * 1.5 * k) * h * h * 6; v.y += (v.y - q.y) * 0.92 - 5.5 * h * h; v.z += (v.z - q.z) * 0.92 + (back.z * 1.6 + Math.cos(t * 1.7 + i * 0.5 + r.side * 7) * 1.5 * k) * h * h * 6; q.set(x, y, z); }
    const c = this.root.position; for (let it = 0; it < 4; it++) for (let i = 1; i < r.n; i++) { const v = r.p[i], u = r.p[i - 1], d = v.distanceTo(u) || 1e-4; v.lerp(u, (d - L) / d); const dx = v.x - c.x, dz = v.z - c.z, o = dx * back.x + dz * back.z; if (o < 0.17) { v.x += back.x * (0.17 - o); v.z += back.z * (0.17 - o); } if (v.y < c.y + 0.05) v.y = c.y + 0.05; }
    const pos = r.g.attributes.position; for (let i = 0; i < r.n; i++) { const w = 0.05 * (1 - (i / r.n) * 0.35), v = r.p[i]; pos.setXYZ(i * 2, v.x - right.x * w, v.y, v.z - right.z * w); pos.setXYZ(i * 2 + 1, v.x + right.x * w, v.y, v.z + right.z * w); } pos.needsUpdate = true; r.mesh.visible = this.inst.root.visible;
  }

  dispose() { this.root.removeFromParent(); this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.inst.root); for (const o of [this.tmesh, ...this.ribbons.map((r) => r.mesh)]) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } this.inst.root.traverse((o) => o.isSkinnedMesh && o.skeleton.dispose()); }
}
