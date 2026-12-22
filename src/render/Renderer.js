import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { AmbientOcclusionPass } from './AmbientOcclusionPass.js';
import { clamp } from '../utils/math.js';

export const QUALITY = {
  low: { level: 0, pr: 1, base: 0.8, shadows: 1024, shadowRange: 20, msaa: 2, bloom: 0.34, shafts: 0, ao: false, grass: 0.9, grassFar: 14, particles: 0.45, tex: 256, target: 1 / 32 },
  medium: { level: 1, pr: 1.25, base: 1, shadows: 1024, shadowRange: 24, msaa: 2, bloom: 0.5, shafts: 8, ao: false, grass: 2.4, grassFar: 30, particles: 0.75, tex: 256, target: 1 / 50 },
  high: { level: 2, pr: 1.5, base: 1, shadows: 2048, shadowRange: 32, msaa: 4, bloom: 0.5, shafts: 16, ao: false, grass: 5, grassFar: 55, particles: 1, tex: 512, target: 1 / 55 },
  ultra: { level: 3, pr: 2, base: 1, shadows: 4096, shadowRange: 38, msaa: 4, bloom: 0.5, shafts: 24, ao: true, grass: 8, grassFar: 80, particles: 1.3, tex: 512, target: 1 / 55 },
};

/** First guess from the device; adaptive resolution corrects it from measured frame times. */
export function detectQuality(nav = navigator, touch = matchMedia('(pointer: coarse)').matches) {
  const cores = nav.hardwareConcurrency || 4, mem = nav.deviceMemory || (touch ? 4 : 8);
  if (touch) return cores >= 6 && mem >= 4 ? 'medium' : 'low';
  return cores >= 8 && mem >= 8 ? 'high' : cores >= 4 ? 'medium' : 'low';
}

/** Pure controller: takes frame times, returns a resolution scale that holds the target rate. */
export class AdaptiveResolution {
  constructor(target = 1 / 55, min = 0.5) { this.target = target; this.min = min; this.scale = 1; this.avg = target; this.t = 0; this.good = 0; this.hitch = 0; }
  /** Already as small as allowed and still far off the target. */
  get struggling() { return this.scale <= this.min && this.avg > this.target * 1.5; }
  sample(dt) {
    if (dt > 0.25) { if (++this.hitch < 4) return this.scale; dt = 0.25; } else this.hitch = 0; // one long frame is a tab switch; several in a row is a slow machine
    this.avg += (dt - this.avg) * 0.06; this.t += dt;
    if (this.t < 0.9) return this.scale;
    this.t = 0;
    if (this.avg > this.target * 1.12) { this.scale = Math.max(this.min, this.scale - (this.avg > this.target * 1.6 ? 0.15 : 0.07)); this.good = 0; } else if (this.avg < this.target * 1.02 && this.scale < 1 && ++this.good >= 4) { this.scale = Math.min(1, this.scale + 0.05); this.good = 0; }
    return this.scale;
  }
}

const Final = (samples) => ({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uExp: { value: 1 }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 }, uCon: { value: 1 }, uHurt: { value: 0 }, uLow: { value: 0 }, uSpeed: { value: 0 }, uFade: { value: 0 }, uFadeCol: { value: new THREE.Color(0, 0, 0) }, uSun: { value: new THREE.Vector3(0, 0, 0) }, uShaft: { value: new THREE.Color(1, 1, 1) }, uAspect: { value: 1.7 }, uBright: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uExp,uSat,uCon,uHurt,uLow,uSpeed,uFade,uAspect,uBright; uniform vec3 uLift,uGain,uSun,uFadeCol,uShaft; varying vec2 vUv;
    float r(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 aces(vec3 v){ const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); v=a*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(b*v,0.,1.); }
    void main(){ vec2 c=vUv-.5; float d=length(c*vec2(uAspect*.62,1.)); vec2 o=c*d*(.0022+uSpeed*.011+uHurt*.012); vec3 col=vec3(texture2D(tDiffuse,vUv+o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-o).b);
      if(uSpeed>.02){ vec3 b=vec3(0.); for(int i=1;i<5;i++) b+=texture2D(tDiffuse,vUv-c*float(i)*.012*uSpeed*smoothstep(.12,.6,d)).rgb; col=mix(col,(col+b)/5.,min(1.,uSpeed)); }
      ${samples ? `if(uSun.z>0.){ vec2 st=(uSun.xy-vUv)/${samples}.*.72; vec2 p=vUv+st*r(vUv*917.+uTime); vec3 s=vec3(0.); float w=1.; for(int i=0;i<${samples};i++){ vec3 q=min(texture2D(tDiffuse,clamp(p,.001,.999)).rgb,vec3(6.)); s+=max(q-vec3(1.05),0.)*w; w*=.93; p+=st; } col+=s*uShaft*uSun.z*${(2.1 / samples).toFixed(4)}; }` : ''}
      col=aces(col*uExp*1.35*uBright); col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,uSat*(1.-uLow*.55)); col=(col-.5)*uCon+.5; col=col*uGain+uLift*(1.-col);
      col*=1.-smoothstep(.36,1.05,d)*.5; col=mix(col,vec3(.62,.04,.03),smoothstep(.28,.85,d)*(uHurt*.8+uLow*(.26+.12*sin(uTime*5.)))); col+=(r(vUv*vec2(1.3,1.7)+fract(uTime))-.5)*.022; col=mix(col,uFadeCol,uFade);
      col=clamp(col,0.,1.); gl_FragColor=vec4(mix(col*12.92,1.055*pow(col,vec3(1./2.4))-.055,step(.0031308,col)),1.); }`,
});

export class Renderer {
  constructor(canvas) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
    this.gl.toneMapping = THREE.NoToneMapping; this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.info.autoReset = false;
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.12, 1000); this.camera.userData.base = 58; this.fx = { hurt: 0, speed: 0, fade: 1, low: 0 }; this.fadeTo = 0; this.fadeRate = 1.4; this.bright = 1; this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onLost?.(); }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.onRestored?.(); });
    this.v = new THREE.Vector3();
  }

  /** True when the browser is drawing on the processor because it is not using a graphics card. */
  get software() { const g = this.gl.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|basic render|llvmpipe|software/i.test(String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER))); }

  setQuality(name) { this.name = name; this.q = QUALITY[name]; this.adapt = new AdaptiveResolution(this.q.target); this.applied = 0; if (this.software) { this.adapt.min = 0.3; this.adapt.scale = 0.5; } if (this.scene) this.compose(this.scene, this.theme); }

  compose(scene, theme) {
    this.scene = scene; this.theme = theme; this.composer?.passes.forEach((p) => p.dispose?.()); this.composer?.dispose();
    const q = this.q, rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa });
    if (q.ao) rt.depthTexture = new THREE.DepthTexture(4, 4);
    const c = (this.composer = new EffectComposer(this.gl, rt)); c.addPass(new RenderPass(scene, this.camera)); 
    if (q.ao) c.addPass(new AmbientOcclusionPass(this.camera));
    const [s, r, t] = theme.bloom; this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), s, r, t); c.addPass(this.bloom);
    this.final = new ShaderPass(Final(q.shafts)); c.addPass(this.final); const u = this.final.uniforms, g = theme.grade; u.uExp.value = theme.exposure; u.uSat.value = g.sat; u.uCon.value = g.contrast; u.uLift.value.set(...g.lift); u.uGain.value.set(...g.gain); u.uShaft.value.set(theme.sunColor);
    this.sun = new THREE.Vector3(...theme.sun).normalize(); this.applied = 0; this.resize();
  }

  resize(w = this.gl.domElement.clientWidth || innerWidth, h = this.gl.domElement.clientHeight || innerHeight) {
    if (!this.q) return; // the window can change shape before settings have loaded
    this.w = Math.max(1, w); this.h = Math.max(1, h); const pr = Math.min(devicePixelRatio || 1, this.q.pr) * this.q.base * this.adapt.scale; this.applied = this.adapt.scale; this.pr = pr;
    this.gl.setPixelRatio(pr); this.gl.setSize(this.w, this.h, false); this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(this.w, this.h); this.bloom.setSize(Math.max(8, this.w * pr * this.q.bloom), Math.max(8, this.h * pr * this.q.bloom)); this.final.uniforms.uAspect.value = this.w / this.h; }
  }

  /** Resizing blanks the canvas. Draw the same moment again so a turn of the phone never flashes dark. */
  redraw() { if (this.composer && !this.lost) this.composer.render(0); }

  /** Size factor particles use so they look the same at any resolution and field of view. */
  get px() { return ((this.h * this.pr) / 900) * (0.55 / Math.tan((this.camera.fov * Math.PI) / 360)); }

  render(dt, real, time) {
    if (this.lost || !this.composer) return;
    if (this.adaptive !== false) { this.adapt.sample(real); if (this.adapt.struggling && this.q.level > 0) this.onStruggle?.(); if (Math.abs(this.adapt.scale - this.applied) > 0.01) this.resize(this.w, this.h); }
    const f = this.fx, u = this.final.uniforms; f.fade = clamp(f.fade + Math.sign(this.fadeTo - f.fade) * Math.min(Math.abs(this.fadeTo - f.fade), real * this.fadeRate), 0, 1); f.hurt = Math.max(0, f.hurt - dt * 2.4); f.speed = Math.max(0, f.speed - dt * 4);
    u.uTime.value = time % 100; u.uHurt.value = f.hurt * f.hurt; u.uSpeed.value = f.speed; u.uFade.value = f.fade * f.fade * (3 - 2 * f.fade); u.uLow.value = f.low; u.uBright.value = this.bright;
    this.v.copy(this.camera.position).addScaledVector(this.sun, 100).project(this.camera); this.camera.getWorldDirection(this.dir ||= new THREE.Vector3()); const facing = this.dir.dot(this.sun), edge = Math.max(Math.abs(this.v.x), Math.abs(this.v.y)); u.uSun.value.set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5, facing > 0 && this.theme.planet ? clamp((1.7 - edge) * 1.6, 0, 1) * 0.36 : 0);
    this.gl.info.reset(); this.composer.render(dt);
  }
}
