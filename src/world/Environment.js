import * as THREE from 'three';
import { NOISE, shared } from '../render/Materials.js';
import { PROPS, islandGeometry, boxUV, slab, tint, transform, mergeAll } from '../render/Geo.js';
import { dotTexture } from '../render/Textures.js';
import { makeRng } from '../utils/math.js';

const C = (h) => new THREE.Color(h);

/** Sky, sun, air, clouds and the far world. Everything the player sees but never touches. */
export class Environment {
  constructor(scene, renderer, theme, kit, quality) {
    this.scene = scene; this.theme = theme; this.disposables = []; this.spinners = []; this.time = 0; this.flash = 0;
    this.sunDir = new THREE.Vector3(...theme.sun).normalize();
    scene.fog = new THREE.FogExp2(theme.fog, theme.fogDensity);
    this.root = new THREE.Group(); scene.add(this.root);

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), this.skyMaterial()); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.root.add(this.sky);
    // Image-based light comes from this very sky, rendered to a half-float cube.
    const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(this.sky.geometry, this.sky.material));
    const k = this.sky.material.uniforms.sunK, k0 = k.value; k.value = k0 * 0.25; // the sun lamp already supplies its highlight
    const pm = new THREE.PMREMGenerator(renderer); this.env = pm.fromScene(envScene, 0.02, 1, 1000); pm.dispose(); k.value = k0;
    scene.environment = this.env.texture; scene.environmentIntensity = theme.ambient;

    this.sun = new THREE.DirectionalLight(theme.sunColor, theme.sunPower);
    this.sun.castShadow = quality.shadows > 0;
    if (quality.shadows) { this.sun.shadow.mapSize.setScalar(quality.shadows); const r = (this.shadowR = quality.shadowRange), c = this.sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 140; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.045; this.sun.shadow.radius = 3; }
    this.root.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(theme.mid, theme.below, theme.hemi); this.root.add(this.hemi);

    this.clouds(quality); this.motes(quality); this.distance(kit, quality);
  }

  skyMaterial() {
    const t = this.theme, p = t.planet;
    return new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTime: shared.uTime, uFlash: shared.uFlash, sun: { value: this.sunDir }, zenith: { value: C(t.zenith) }, mid: { value: C(t.mid) }, horizon: { value: C(t.horizon) }, below: { value: C(t.below) }, haze: { value: C(t.haze) }, cl: { value: C(t.cloudLit) }, cd: { value: C(t.cloudDark) }, cover: { value: t.cloudCover }, stars: { value: t.stars }, pd: { value: new THREE.Vector4(...(p ? [...new THREE.Vector3(p[0], p[1], p[2]).normalize().toArray(), p[3]] : [0, -1, 0, 0])) }, pc: { value: C(p ? p[4] : 0) }, pe: { value: C(p ? p[5] : 0) }, sunCol: { value: C(t.sunColor) }, sunK: { value: t.planet ? 1 : 0.12 } },
      vertexShader: 'varying vec3 vD; void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `uniform float uTime,uFlash,cover,stars,sunK; uniform vec3 sun,zenith,mid,horizon,below,haze,cl,cd,pc,pe,sunCol; uniform vec4 pd; varying vec3 vD; ${NOISE}
        void main(){ vec3 d=normalize(vD); float y=d.y; float s=max(dot(d,sun),0.);
          vec3 c=y>0.?mix(mix(horizon,mid,smoothstep(0.,.24,y)),zenith,smoothstep(.16,.78,y)):mix(horizon,below,smoothstep(0.,-.3,y));
          float st=step(.9972,h21(floor(d.xz/(abs(y)+.35)*190.)))*smoothstep(.12,.5,y)*stars; c+=st*(.5+.5*sin(uTime*2.+d.x*900.));
          if(pd.w>0.){ vec3 u=normalize(cross(pd.xyz,vec3(.22,1.,.1))),v=cross(u,pd.xyz); vec2 q=vec2(dot(d,u),dot(d,v))/pd.w; float front=step(0.,dot(d,pd.xyz)); float r=length(q);
            vec3 ls=normalize(vec3(dot(sun,u),dot(sun,v),-dot(sun,pd.xyz)*.6+.35)); float z=sqrt(max(0.,1.-r*r)); float l=smoothstep(-.12,.75,dot(vec3(q,z),ls)); float band=fb(vec2(q.x*1.5+q.y*.6,q.y*6.+fb(q*3.)*1.5)); vec3 body=mix(pe,pc,band)*(.12+l*1.05); float disc=smoothstep(1.,.985,r)*front;
            c=mix(c,mix(c*.75+body*.6,body,.42),disc*smoothstep(-.02,.14,y)); vec2 rq=vec2(q.x*.94+q.y*.34,(q.y*.94-q.x*.34)*4.2); float rr=length(rq); float ring=smoothstep(1.32,1.36,rr)*smoothstep(2.15,2.05,rr)*(.35+.65*vn(vec2(rr*26.,1.)))*(1.-smoothstep(1.66,1.69,rr)*(1.-smoothstep(1.72,1.75,rr))); float behind=disc*step(0.,rq.y); c+=pc*ring*.42*front*(1.-behind)*smoothstep(0.,.14,y); }
          c+=haze*(pow(s,5.)*.42+pow(s,40.)*.6)*sunK; c+=sunCol*(smoothstep(.99945,.99985,s)*26.+pow(s,900.)*7.)*sunK;
          if(y>.015){ vec2 p=d.xz/(y+.16); float n=fb(p*1.15+vec2(uTime*.006,uTime*.002)+fb(p*2.3)*.55); float m=smoothstep(1.-cover,1.28-cover*.5,n+.12); float lit=clamp(fb(p*1.15+sun.xz*.16+vec2(uTime*.006,uTime*.002)+fb(p*2.3)*.55)*-1.7+n*1.7+.55,0.,1.); vec3 cc=mix(cd,cl,lit)+haze*pow(s,8.)*.8*sunK; c=mix(c,cc,m*smoothstep(.015,.2,y)*.88); }
          c+=vec3(.75,.7,1.)*uFlash*(.35+.65*fb(d.xz*4.));
          gl_FragColor=vec4(c,1.); }`,
    });
  }

  /** The cloud sea: two drifting layers the islands stand in. */
  clouds(q) {
    const t = this.theme, g = new THREE.RingGeometry(0.5, 640, 72, 10); g.rotateX(-Math.PI / 2);
    for (let i = 0; i < (q.level > 0 ? 3 : 2); i++) {
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uTime: shared.uTime, uFlash: shared.uFlash, cl: { value: C(t.cloudLit) }, cd: { value: C(t.cloudDark) }, fogC: { value: C(t.horizon).lerp(C(t.fog), 0.6) }, k: { value: i }, sun: { value: this.sunDir }, hot: { value: t.planet ? 0 : 1 } },
        vertexShader: 'varying vec3 vW; void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
        fragmentShader: `uniform float uTime,k,hot,uFlash; uniform vec3 cl,cd,fogC,sun; varying vec3 vW; ${NOISE}
          void main(){ vec2 p=vW.xz*(.016-.003*k)+vec2(uTime*.012*(1.+k*.4),uTime*.007)+k*31.; float w=fb(p*1.7); float n=fb(p+w*.9); float n2=fb(p+w*.9+sun.xz*.35); float a=smoothstep(.28+.09*k,.66+.05*k,n); float l=clamp(.5+(n-n2)*3.2+(n-.5)*.8,0.,1.); vec3 c=mix(cd,cl,l); c=mix(c,vec3(1.6,.42,.08),hot*smoothstep(.52,.3,n)*.8); float d=length(vW.xz-cameraPosition.xz); c=mix(c,fogC,smoothstep(60.,420.,d)*.8)+vec3(.5,.45,.8)*uFlash*n; gl_FragColor=vec4(c,a*(k<.5?1.:.8)*smoothstep(640.,380.,d)); }` });
      const mesh = new THREE.Mesh(g, m); mesh.position.y = -46 + i * 7; mesh.renderOrder = -5 + i; mesh.frustumCulled = false; this.root.add(mesh); (this.cloudMeshes ||= []).push(mesh); this.disposables.push(m);
    }
    this.disposables.push(g);
  }

  /** Pollen, embers or storm motes that wrap around the camera. */
  motes(q) {
    const [color, size, count] = this.theme.motes, n = Math.round(count * q.particles), g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), rng = makeRng(5), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { p.set([rng() * 40, rng() * 22, rng() * 40], i * 3); s[i] = rng(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
    const m = (this.moteMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, map: { value: dotTexture() }, col: { value: C(color) }, size: { value: size }, px: { value: 1 }, rise: { value: this.theme.planet ? 0.12 : 1.1 } },
      vertexShader: `uniform float uTime,size,px,rise; attribute float seed; varying float vA; void main(){ vec3 b=vec3(40.,22.,40.); vec3 w=position+vec3(sin(uTime*.4+seed*40.)*1.4+uTime*.35,uTime*rise*(.5+seed),cos(uTime*.33+seed*31.)*1.4); w=mod(w-cameraPosition+b*.5,b)-b*.5+cameraPosition; vec4 v=viewMatrix*vec4(w,1.); float d=-v.z; vA=smoothstep(20.,8.,d)*smoothstep(.6,2.5,d)*(.35+.65*pow(.5+.5*sin(uTime*(1.+seed*2.)+seed*60.),2.)); gl_PointSize=size*px*(.5+seed)*62./max(d,.5); gl_Position=projectionMatrix*v; }`,
      fragmentShader: 'uniform sampler2D map; uniform vec3 col; varying float vA; void main(){ float a=texture2D(map,gl_PointCoord).a*vA; gl_FragColor=vec4(col*a*1.6,a);} ' }));
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; this.root.add(pts); this.disposables.push(g, m);
  }

  /** Far silhouettes, different for each place. */
  distance(kit, q) {
    const rng = makeRng(77), far = new THREE.Group(); this.root.add(far); this.far = far;
    const id = this.theme.family || (this.theme.planet ? (this.theme.grass ? 'garden' : 'throne') : 'machine'), n = q.level > 0 ? 26 : 14;
    const add = (geo, mat, list) => { const im = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((l, i) => { o.position.set(l.x, l.y, l.z); o.rotation.set(l.rx || 0, l.ry || 0, l.rz || 0); o.scale.set(l.s, l.sy || l.s, l.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.computeBoundingSphere(); far.add(im); this.disposables.push(geo); return im; };
    const spots = (r0, r1, y0, y1, s0, s1, count = n) => Array.from({ length: count }, (_, i) => { const side = i % 2 ? 1 : -1, z = 60 - rng() * 420, x = side * (r0 + rng() * (r1 - r0)); return { x, z, y: y0 + rng() * (y1 - y0), s: s0 + rng() * (s1 - s0), ry: rng() * 6.28 }; });
    if (id === 'machine') {
      const gear = PROPS.pylon(); Object.values(gear).forEach((g) => g.dispose());
      const wheel = []; wheel.push(transform(new THREE.TorusGeometry(9, 1.1, 6, 48))); for (let i = 0; i < 30; i++) wheel.push(transform(slab(1.5, 2.2, 1.6, 0.1, 9), Math.cos(i * 0.2094) * 10.4, Math.sin(i * 0.2094) * 10.4, 0, 0, 0, i * 0.2094 - 1.57)); for (let i = 0; i < 6; i++) wheel.push(transform(slab(1.1, 17, 1.0, 0.1, 9), 0, 0, 0, 0, 0, i * 0.5236)); wheel.push(transform(new THREE.CylinderGeometry(2.2, 2.2, 2.4, 18), 0, 0, 0, Math.PI / 2));
      const wg = tint(boxUV(mergeAll(wheel), 0.12)); this.disposables.push(wg);
      for (let i = 0; i < (q.level > 0 ? 13 : 8); i++) { const m = new THREE.Mesh(wg, kit.gear), side = i % 2 ? 1 : -1; m.position.set(side * (34 + rng() * 26), -6 + rng() * 34, 20 - i * 24); m.rotation.y = side * (1.1 + rng() * 0.6); m.scale.setScalar(0.8 + rng() * 1.3); far.add(m); this.spinners.push([m, (rng() < 0.5 ? -1 : 1) * (0.08 + rng() * 0.16)]); }
      const tower = tint(boxUV(mergeAll([slab(9, 120, 9, 0.3, 6), transform(slab(11, 3, 11, 0.3, 6), 0, 18, 0), transform(slab(11, 3, 11, 0.3, 6), 0, -14, 0), transform(slab(12, 2, 12, 0.3, 6), 0, 40, 0)]), 0.08));
      const spotsT = spots(54, 120, -6, 6, 0.9, 1.7, n + 12); add(tower, kit.dark, spotsT);
      const strip = mergeAll([-1, 1].flatMap((s) => [transform(new THREE.BoxGeometry(0.25, 60, 0.25), 4.6 * s, 0, 4.6), transform(new THREE.BoxGeometry(5, 0.5, 0.2), 0, 8 * s, 4.65)])); add(strip, kit.glow, spotsT);
      const pipe = tint(boxUV(new THREE.CylinderGeometry(1.4, 1.4, 190, 14), 0.1)); add(pipe, kit.metal, Array.from({ length: 10 }, (_, i) => ({ x: 0, y: 30 + rng() * 20, z: 10 - i * 30, s: 0.7 + rng(), sy: 1, rz: Math.PI / 2 })));
    } else {
      const isl = islandGeometry({ x: 0, y: 0, z: 0, r: 10, h: 15, amp: 0.8, seed: 3.3 }), m = this.theme.mats;
      const list = spots(46, 210, -34, 40, 0.7, 3.2); const c = C(id === 'garden' ? m.ground : m.stone); tint(isl.top, c.r, c.g, c.b); tint(isl.side); add(isl.top, kit.ground, list); add(isl.side, kit.rock, list);
      if (id === 'garden') { const t = PROPS.tree(rng, this.theme), pick = list.flatMap((l) => Array.from({ length: 4 }, (_, k) => ({ x: l.x + Math.cos(k * 1.7 + l.ry) * 5.5 * l.s, z: l.z + Math.sin(k * 1.7 + l.ry) * 5.5 * l.s, y: l.y + 0.2, s: 1.3 + rng() * 1.6, ry: k }))); add(t.trunk, kit.trunk, pick); add(t.leaf, kit.leaf, pick); t.glow.dispose(); }
      const col = PROPS.column(), arch = PROPS.arch(), ruins = list.filter((_, i) => i % 3 === 0);
      add(col.stone, kit.stone, ruins.map((l) => ({ ...l, s: l.s * 2.2, x: l.x + 3 }))); add(col.glow, kit.glow, ruins.map((l) => ({ ...l, s: l.s * 2.2, x: l.x + 3 }))); add(arch.stone, kit.stone, list.filter((_, i) => i % 3 === 1).map((l) => ({ ...l, s: l.s * 1.7 }))); add(arch.glow, kit.glow, list.filter((_, i) => i % 3 === 1).map((l) => ({ ...l, s: l.s * 1.7 })));
      if (id === 'throne') {
        // The broken crown: a shattered ring hanging over the fortress.
        const seg = tint(boxUV(new THREE.TorusGeometry(70, 5, 8, 14, 0.42), 0.06)), ring = new THREE.Group(); this.disposables.push(seg);
        for (let i = 0; i < 9; i++) { if (i === 4 || i === 7) continue; const s = new THREE.Mesh(seg, kit.throne); s.rotation.z = i * 0.69 + rng() * 0.12; s.position.set(rng() * 6 - 3, rng() * 6 - 3, rng() * 8 - 4); ring.add(s); }
        ring.position.set(0, 86, -300); ring.rotation.x = 0.2; far.add(ring); this.spinners.push([ring, 0.012]);
        } if (id !== 'garden') { const shard = tint(boxUV(new THREE.OctahedronGeometry(1.6, 0), 0.2)); add(shard, kit.throne, spots(18, 90, -14, 60, 0.6, 3.2, 60).map((l) => ({ ...l, rx: rng() * 3, sy: l.s * 2.2 })));
      }
    }
  }

  lightning(power = 1) { this.flash = Math.max(this.flash, power); }

  update(dt, focus, camera, px) {
    this.time += dt;
    this.sky.position.copy(camera.position);
    this.cloudMeshes.forEach((c) => { c.position.x = camera.position.x; c.position.z = camera.position.z; });
    this.moteMat.uniforms.px.value = px;
    for (const [m, s] of this.spinners) m.rotation.z += s * dt;
    this.flash = Math.max(0, this.flash - dt * 3.2); shared.uFlash.value = this.flash * this.flash;
    this.hemi.intensity = this.theme.hemi + shared.uFlash.value * 1.6;
    // Snap the shadow frustum to whole texels so edges do not crawl as Kael runs.
    const L = this.sun; if (!this.right) { this.right = new THREE.Vector3().crossVectors(this.sunDir, new THREE.Vector3(0, 1, 0)).normalize(); this.up = new THREE.Vector3().crossVectors(this.right, this.sunDir); }
    if (L.castShadow) { const t = (2 * this.shadowR) / L.shadow.mapSize.x, a = Math.round(focus.dot(this.right) / t) * t, b = Math.round(focus.dot(this.up) / t) * t, c = focus.dot(this.sunDir); L.target.position.copy(this.right).multiplyScalar(a).addScaledVector(this.up, b).addScaledVector(this.sunDir, c); } else L.target.position.copy(focus);
    L.position.copy(L.target.position).addScaledVector(this.sunDir, 70);
  }

  dispose() {
    this.scene.remove(this.root); this.env.dispose(); this.scene.environment = null; this.sun.shadow.map?.dispose(); this.sky.geometry.dispose(); this.sky.material.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.root.traverse((o) => o.isInstancedMesh && o.dispose());
  }
}
