import * as THREE from 'three';
import { fx, shared } from './Materials.js';
import { dotTexture } from './Textures.js';

const col = new THREE.Color(), dustOf = 0xd8a06a;

/** Pooled particles, ground warnings, shockwaves and projectile glow. */
export class Effects {
  constructor(scene, theme, quality) {
    this.root = new THREE.Group(); scene.add(this.root); this.theme = theme; this.max = quality.level > 1 ? 4096 : quality.level > 0 ? 2600 : 1400; this.scale = quality.particles; this.head = 0; this.owned = [];
    const own = (x) => { this.owned.push(x); return x; };
    // Particles live on the GPU: a spawn writes one slot, the vertex shader does the rest.
    const g = own(new THREE.BufferGeometry()), N = this.max; this.attr = {};
    for (const [k, n] of [['position', 3], ['vel', 3], ['tint', 3], ['data', 4]]) { const a = new THREE.BufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.attr[k] = a; }
    this.attr.data.array.fill(-100);
    this.pm = own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, map: { value: dotTexture() }, px: { value: 1 } },
      vertexShader: 'uniform float uTime,px; attribute vec3 vel,tint; attribute vec4 data; varying vec4 vC; void main(){ float t=uTime-data.x,k=t/max(data.y,.001); if(k<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;} float dr=(1.-exp(-t*2.2))/2.2; vec3 p=position+vel*dr+vec3(0.,-.5*data.w*t*t,0.); vec4 v=viewMatrix*vec4(p,1.); gl_PointSize=min(data.z*px*(1.-k*.65)*(620./max(-v.z,.4)),220.); vC=vec4(tint,(1.-k)*(1.-k)*smoothstep(0.,.05,k+.02)); gl_Position=projectionMatrix*v; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ float a=texture2D(map,gl_PointCoord).a*vC.a; gl_FragColor=vec4(vC.rgb*a*2.2,a); }' }));
    this.points = new THREE.Points(g, this.pm); this.points.frustumCulled = false; this.points.renderOrder = 6; this.root.add(this.points); this.dirty = [Infinity, -1];

    const plane = own(new THREE.PlaneGeometry(1, 1)); plane.rotateX(-Math.PI / 2);
    const pool = (n, geo, mk, order = 2) => Array.from({ length: n }, () => { const m = new THREE.Mesh(geo, own(mk())); m.visible = false; m.renderOrder = order; m.frustumCulled = false; this.root.add(m); return m; });
    this.tele = pool(12, plane, fx.telegraph); this.pools = pool(10, plane, () => fx.pool(0xff5a14));
    const ring = own(new THREE.CylinderGeometry(1, 1, 1, 72, 1, true)); ring.translate(0, 0.5, 0); this.rings = pool(7, ring, fx.wave, 4); this.fades = [];
    // Projectiles: glowing cores drawn instanced.
    this.shotMat = own(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false })); this.shots = new THREE.InstancedMesh(own(new THREE.IcosahedronGeometry(1, 2)), this.shotMat, 96); this.shots.frustumCulled = false; this.shots.setColorAt(0, col.set(0xffffff)); this.root.add(this.shots); this.o = new THREE.Object3D();
    this.bolts = pool(6, own(new THREE.CylinderGeometry(0.09, 0.22, 1, 6, 1, true)), () => fx.beam(0xc9c0ff, 5), 5); this.boltT = 0;
    this.light = new THREE.PointLight(0xffffff, 0, 16, 1.8); this.root.add(this.light); this.lightT = 0;
    this.blob = new THREE.Mesh(plane, own(new THREE.MeshBasicMaterial({ map: dotTexture(), color: 0x000000, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))); this.blob.renderOrder = 1; this.root.add(this.blob);
  }

  spawn(x, y, z, vx, vy, vz, color, size, life, gravity = 0, delay = 0) {
    const i = this.head, a = this.attr; this.head = (i + 1) % this.max;
    a.position.array.set([x, y, z], i * 3); a.vel.array.set([vx, vy, vz], i * 3); col.set(color); a.tint.array.set([col.r, col.g, col.b], i * 3); a.data.array.set([shared.uTime.value + delay, life, size, gravity], i * 4);
    this.dirty[0] = Math.min(this.dirty[0], i); this.dirty[1] = Math.max(this.dirty[1], i);
  }
  burst(x, y, z, { n = 14, color = 0x5ce9ff, speed = 5, up = 0, size = 0.16, life = 0.6, gravity = 0, spread = 0, flat = false, delay = 0 } = {}) {
    n = Math.max(1, Math.round(n * this.scale));
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, c = flat ? 0.1 * (Math.random() - 0.5) : Math.random() * 2 - 1, s = Math.sqrt(1 - c * c), v = speed * (0.35 + Math.random() * 0.8); this.spawn(x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread * (flat ? 0.1 : 1), z + (Math.random() - 0.5) * spread, Math.cos(a) * s * v, c * v + up, Math.sin(a) * s * v, color, size * (0.5 + Math.random()), life * (0.6 + Math.random() * 0.6), gravity, delay * Math.random()); }
  }
  flashLight(x, y, z, color, power = 40, t = 0.25) { this.light.position.set(x, y, z); this.light.color.set(color); this.lightP = power; this.lightT = this.lightD = t; }
  shock(x, y, z, r, color, h = 0.8, t = 0.45) { this.fades.push({ x, y, z, r, color, h, t: 0, d: t }); if (this.fades.length > 3) this.fades.shift(); }
  strike(x, y, z) { const m = this.bolts[(this.bi = ((this.bi || 0) + 1) % 6)]; m.position.set(x, y + 20, z); m.scale.set(3, 40, 3); m.material.uniforms.uLen.value = 40; m.userData.t = 0.28; m.visible = true; this.burst(x, y + 0.2, z, { n: 26, color: 0xd6ccff, speed: 9, up: 3, gravity: 12, size: 0.2 }); this.flashLight(x, y + 2, z, 0xd6ccff, 160, 0.3); }

  /** Visual response to a simulation event. */
  on(e, w) {
    const { x, y, z } = e, cyan = 0x5ce9ff, g = this.theme.mats.glow, dust = { garden: 0xbcae88, archive: 0x8fb8b4, machine: 0x8f7a66, frost: 0xeaf4fb, ember: 0xd8a06a, throne: 0xa69abb }[w.level.id];
    switch (e.type) {
      case 'jump': this.burst(x, y + 0.1, z, { n: 7, color: dust, speed: 2.2, flat: true, size: 0.22, life: 0.45 }); break;
      case 'doubleJump': this.burst(x, y + 0.1, z, { n: 22, color: cyan, speed: 5, flat: true, life: 0.42 }); this.shock(x, y, z, 1.8, cyan, 0.35, 0.3); break;
      case 'land': this.burst(x, y + 0.1, z, { n: 6 + 16 * e.power, color: dust, speed: 2 + 4 * e.power, flat: true, size: 0.26, life: 0.55 }); break;
      case 'dash': this.burst(x, y + 1, z, { n: 26, color: cyan, speed: 3, spread: 1, life: 0.5, size: 0.14 }); break;
      case 'enemyHit': case 'bossHit': this.burst(x, y, z, { n: e.heavy ? 30 : 16, color: 0xfff0c8, speed: e.heavy ? 10 : 7, gravity: 14, size: 0.13, life: 0.4 }); this.burst(x, y, z, { n: 8, color: cyan, speed: 4, size: 0.24, life: 0.3 }); this.flashLight(x, y, z, cyan, 26, 0.14); break;
      case 'bossChip': this.burst(x, y, z, { n: 12, color: 0xffd9a0, speed: 8, gravity: 16, size: 0.11, life: 0.4 }); break;
      case 'heal': this.burst(x, y, z, { n: 18, color: 0x5dff9a, speed: 2.4, up: 2.5, size: 0.16, life: 0.8 }); break;
      case 'secondWind': this.burst(x, y + 1, z, { n: 70, color: 0x9affc0, speed: 7, up: 3, size: 0.22, life: 1.1 }); this.shock(x, y, z, 6, 0x9affc0, 1.6, 0.7); this.flashLight(x, y + 1, z, 0x9affc0, 120, 0.4); break;
      case 'geyser': this.burst(x, y + 0.2, z, { n: 34, color: 0xaef8f0, speed: 3, up: 11, gravity: 16, size: 0.24, life: 1 }); break;
      case 'lob': this.burst(x, y, z, { n: 16, color: 0xff9a3a, speed: 2, up: 9, size: 0.18, life: 0.5 }); break;
      case 'bellLit': this.burst(x, y, z, { n: 26, color: g, speed: 3, up: 2, size: 0.18, life: 0.9 }); break;
      case 'clang': this.burst(x, y, z, { n: 14, color: 0xffc070, speed: 8, gravity: 20, size: 0.09, life: 0.45 }); break;
      case 'enemyDeath': this.burst(x, y, z, { n: 46, color: 0xffa050, speed: 7, up: 2, gravity: 5, size: 0.22, life: 0.9 }); this.burst(x, y, z, { n: 24, color: cyan, speed: 3, up: 3, size: 0.18, life: 1.1 }); this.shock(x, y - 0.8, z, 3, 0xffa050, 0.8); this.flashLight(x, y, z, 0xffb060, 60, 0.3); break;
      case 'enemySpawn': this.burst(x, y + 0.8, z, { n: 30, color: g, speed: 2, up: 3, spread: 1.4, life: 0.8 }); this.shock(x, y, z, 2, g, 2.2, 0.7); break;
      case 'blink': this.burst(x, y, z, { n: 28, color: 0xb58bff, speed: 3.5, spread: 0.8, life: 0.5 }); break;
      case 'shotPop': this.burst(x, y, z, { n: 12, color: e.team === 'player' ? cyan : e.kind === 'echo' ? 0xdcefff : 0xff5a6a, speed: 5, size: 0.13, life: 0.32 }); break;
      case 'shoot': this.burst(x + Math.sin(e.yaw) * 0.8, y, z + Math.cos(e.yaw) * 0.8, { n: 8, color: cyan, speed: 3, life: 0.2 }); this.flashLight(x, y, z, cyan, 20, 0.1); break;
      case 'deflect': case 'clash': this.burst(x, y, z, { n: 40, color: 0xeaffff, speed: 12, size: 0.13, life: 0.35 }); this.shock(x, y - 0.6, z, 2.6, cyan, 1.2, 0.28); this.flashLight(x, y, z, 0xbdf6ff, 110, 0.2); break;
      case 'fragment': this.burst(x, y, z, { n: 12, color: cyan, speed: 3, up: 1, size: 0.12, life: 0.5 }); break;
      case 'upgrade': case 'checkpoint': this.burst(x, y + 1, z, { n: 60, color: g, speed: 4, up: 4, spread: 1.4, life: 1.3 }); this.shock(x, y, z, 5, g, 1.4, 0.8); break;
      case 'switch': case 'pillar': case 'prism': case 'vent': this.burst(x, y, z, { n: 24, color: g, speed: 4, up: 1, life: 0.6 }); this.flashLight(x, y, z, g, 40, 0.25); break;
      case 'blast': if (!e.silent) { const c = e.hot ? 0xff7a2a : this.theme.burst ? this.theme.burst : this.theme.planet && this.theme.grass ? 0xffc060 : g; this.burst(x, y + 0.2, z, { n: e.boss ? 60 : 26, color: c, speed: e.boss ? 13 : 8, up: 3, gravity: 14, size: 0.24, life: 0.7 }); this.burst(x, y + 0.2, z, { n: 26, color: dust, speed: e.r * 2, flat: true, size: 0.5, life: 0.9 }); this.shock(x, y, z, e.r * 1.3, c, 1.4); this.flashLight(x, y + 1, z, c, 90, 0.25); } break;
      case 'lightning': this.strike(x, y, z); break;
      case 'lance': for (let i = 0; i < 26; i++) { const d = (i / 26) * e.len; this.burst(x + Math.sin(e.yaw) * d, y + 0.3, z + Math.cos(e.yaw) * d, { n: 3, color: 0xcfa8ff, speed: 1.5, up: 7, size: 0.26, life: 0.45 }); } this.flashLight(w.player.x, y + 1, w.player.z, 0xcfa8ff, 60, 0.2); break;
      case 'crusher': this.burst(x, y + 0.2, z, { n: 24, color: 0xffa050, speed: 7, flat: true, size: 0.16, life: 0.5 }); break;
      case 'beamReflect': case 'shock': case 'crownBreak': case 'anchorCut': this.burst(x, y, z, { n: 90, color: e.type === 'shock' ? 0xbfeaff : g, speed: 11, up: 2, size: 0.26, life: 1 }); this.shock(x, y - 1, z, 7, e.type === 'shock' ? 0xbfeaff : g, 2, 0.6); this.flashLight(x, y, z, 0xffffff, 200, 0.35); break;
      case 'bossDefeat': { const b = e.boss; for (let i = 0; i < 9; i++) this.burst(b.x, b.floorY + 1.5 + Math.random() * 3, b.z, { n: 40, color: i % 2 ? 0xffd090 : g, speed: 8 + i, up: 2, spread: 4, size: 0.34, life: 1.5, delay: 3.4 }); this.shock(b.x, b.floorY, b.z, 20, g, 3, 1.2); break; }
      case 'coreRestored': for (let i = 0; i < 4; i++) this.burst(x, y + 2, z, { n: 90, color: i % 2 ? 0xffffff : cyan, speed: 6 + i * 3, up: 6, size: 0.26, life: 2.4, delay: 1.5 }); this.shock(x, y, z, 26, cyan, 3, 1.6); break;
      case 'crumble': this.burst(x, y, z, { n: 14, color: dust, speed: 3, flat: true, spread: 3, gravity: 6, life: 0.7 }); break;
      case 'playerHurt': this.burst(x, y + 1, z, { n: 18, color: 0xff5a50, speed: 6, gravity: 8, size: 0.14, life: 0.45 }); break;
      default:
    }
  }

  update(dt, w, px) {
    this.pm.uniforms.px.value = px;
    if (this.dirty[1] >= 0) { for (const a of Object.values(this.attr)) { a.clearUpdateRanges(); a.addUpdateRange(this.dirty[0] * a.itemSize, (this.dirty[1] - this.dirty[0] + 1) * a.itemSize); a.needsUpdate = true; } this.dirty = [Infinity, -1]; }
    this.lightT = Math.max(0, this.lightT - dt); this.light.intensity = this.lightT > 0 ? this.lightP * (this.lightT / this.lightD) : 0;
    for (const b of this.bolts) if (b.visible) { b.userData.t -= dt; b.visible = b.userData.t > 0; b.material.uniforms.uPower.value = b.userData.t * 22 * (Math.random() * 0.5 + 0.6); }
    if (!w) return;
    const c = w.combat;
    this.tele.forEach((m, i) => {
      const g = c.telegraphs[i]; m.visible = !!g; if (!g) return; const u = m.material.uniforms, x = g.follow ? g.follow.x : g.x, z = g.follow ? g.follow.z : g.z; u.uK.value = Math.min(1, g.t / g.dur); u.uLine.value = g.shape === 'line' ? 1 : 0; u.uColor.value.set(g.hot ? 0xff7a1e : 0xff4a3a);
      if (g.clip) u.uClip.value.set(g.clip.x, g.clip.z, g.clip.r, 0); else u.uClip.value.z = 0;
      if (g.shape === 'line') { m.scale.set(g.width, 1, g.len); m.rotation.y = g.yaw + Math.PI; m.position.set(x + Math.sin(g.yaw) * g.len * 0.5, g.y + 0.06 + i * 0.004, z + Math.cos(g.yaw) * g.len * 0.5); u.uAspect.value = g.len / g.width * 2; } else { m.scale.set(g.r * 2, 1, g.r * 2); m.rotation.y = 0; m.position.set(x, g.y + 0.06 + i * 0.004, z); }
      if (g.fall && Math.random() < 0.6) { const h = (1 - g.t / g.dur) * 14; this.spawn(x, g.y + h + 0.5, z, 0, 0, 0, g.hot ? 0xff8a3a : 0xffc060, 0.6, 0.25); }
    });
    this.fades = this.fades.filter((f) => (f.t += dt) < f.d);
    this.rings.forEach((m, i) => {
      const v = c.waves[i], f = v ? null : this.fades[i - c.waves.length], u = m.material.uniforms; m.visible = !!(v || f); if (!m.visible) return;
      if (v) { m.position.set(v.x, v.y, v.z); m.scale.set(v.r, 1.5, v.r); u.uR.value = v.r; u.uFade.value = Math.min(1, (v.max - v.r) / 4); u.uColor.value.set(this.theme.burst ? this.theme.burst : this.theme.planet ? this.theme.grass ? 0xffb040 : 0xc49bff : 0xff7a2a); } else { const k = f.t / f.d, r = f.r * (1 - (1 - k) * (1 - k)) + 0.1; m.position.set(f.x, f.y, f.z); m.scale.set(r, f.h * (1 - k * 0.5), r); u.uR.value = r; u.uFade.value = 1 - k; u.uColor.value.set(f.color); }
    });
    this.pools.forEach((m, i) => { const q = c.pools[i]; m.visible = !!q; if (!q) return; const k = Math.min(1, q.t * 4) * Math.min(1, (q.life - q.t) * 1.5); m.position.set(q.x, q.y + 0.05 + i * 0.003, q.z); m.scale.set(q.r * 2.3 * k, 1, q.r * 2.3 * k); m.material.uniforms.uK.value = k; });
    let n = 0; const t = shared.uTime.value;
    for (const s of c.shots) { if (!s.live) continue; const mine = s.team === 'player', color = mine ? 0x8ff4ff : s.kind === 'echo' ? 0xe6f4ff : 0xff6a78, pulse = 1 + Math.sin(t * 24 + n) * 0.12, r = s.r * (s.wait > 0 ? 0.6 + 0.4 * Math.sin(t * 9) : 1) * pulse; this.o.position.set(s.x, s.y, s.z); if (s.kind === 'bolt') { this.o.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz); this.o.scale.set(r * 0.34, r * 0.34, r * 3.4); } else { this.o.rotation.set(0, 0, 0); this.o.scale.setScalar(r); } this.o.updateMatrix(); this.shots.setMatrixAt(n, this.o.matrix); this.shots.setColorAt(n, col.set(color).multiplyScalar(3.2)); n++; this.spawn(s.x, s.y, s.z, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, mine ? 0x4fe0ff : s.kind === 'echo' ? 0xbfd8ff : 0xff4058, s.r * 1.1, 0.34); }
    this.shots.count = n; this.shots.instanceMatrix.needsUpdate = true; if (this.shots.instanceColor) this.shots.instanceColor.needsUpdate = true;
    // Landing marker: always shows where Kael will come down.
    const p = w.player, gr = w.physics.groundAt(p.x, p.z, p.y + 0.4); this.blob.visible = !!gr && !p.grounded; if (gr) { const h = p.y - gr.y; this.blob.position.set(p.x, gr.y + 0.05, p.z); this.blob.scale.setScalar(1.5 + h * 0.08); this.blob.material.opacity = 0.75 * Math.max(0.35, 1 - h / 26); }
    for (const v of w.boss.vents || []) if (v.on > 0 && Math.random() < 0.9) this.spawn(v.x + (Math.random() - 0.5) * 3, v.y + 0.1, v.z + (Math.random() - 0.5) * 3, 0, 7 + Math.random() * 6, 0, 0xbfeaff, 0.7, 0.8, -1);
    if (w.boss.kind === 'tharn' && w.boss.active && w.boss.buried && Math.random() < 0.8) this.burst(w.boss.x, w.boss.floorY + 0.3, w.boss.z, { n: 3, color: dustOf, speed: 3, up: 2, gravity: 8, size: 0.4, spread: 2.4, life: 0.6 });
    for (const u of w.updrafts) if (u.active && Math.random() < 0.7) { const a = Math.random() * 6.28, r = Math.random() * u.r; this.spawn(u.x + Math.cos(a) * r, u.y0 + 1 + Math.random() * (u.y1 - u.y0) * 0.6, u.z + Math.sin(a) * r, 0, 9, 0, this.theme.mats.glow, 0.16, 0.9); }
  }

  dispose() { this.root.removeFromParent(); this.owned.forEach((o) => o.dispose()); this.shots.dispose(); }
}
