import * as THREE from 'three';
import { textureSet } from './Textures.js';

/** One clock and wind value shared by every animated material. */
export const shared = { uTime: { value: 0 }, uFlash: { value: 0 }, alpha: 1 };

const vec = (hex) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(5)},${c.g.toFixed(5)},${c.b.toFixed(5)})`; };
const f = (n) => Number(n).toFixed(6);

/**
 * Replaces Three's distance fog with air that has depth: thicker toward the
 * cloud sea and warmer in the direction of the sun.
 */
export function installFog(theme) {
  const s = new THREE.Vector3(...theme.sun).normalize();
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogRay;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogRay;\n#endif';
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
    float fogD = length(vFogRay); vec3 fogDir = vFogRay / max(fogD, 1e-3);
    float fogY = cameraPosition.y + vFogRay.y;
    float fogH = 1.0 + 5.0 * exp(-max(fogY - ${f(theme.fogBase)}, 0.0) * ${f(theme.fogHeight * 3)});
    float fogF = 1.0 - exp(-pow(fogD * ${f(theme.fogDensity)}, 1.5) * fogH);
    vec3 fogC = mix(${vec(theme.fog)}, ${vec(theme.fogSun)}, pow(max(dot(fogDir, vec3(${f(s.x)},${f(s.y)},${f(s.z)})), 0.0), 4.0) * 0.85);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, clamp(fogF, 0.0, 1.0));
  #endif`;
}

/** Everything a level draws with. Built once per level and disposed with it. */
export class MaterialKit {
  constructor(theme, themeId, texSize = 512) {
    this.theme = theme; this.id = themeId; this.size = texSize; this.all = [];
    installFog(theme);
    const m = theme.mats;
    const std = (tex, color, o = {}) => {
      const { uv, normal = 1, ...rest } = o, t = tex ? textureSet(tex, texSize) : {};
      return this.own(new THREE.MeshStandardMaterial({ color, ...t, vertexColors: true, normalScale: new THREE.Vector2(normal, normal), ...rest }));
    };
    this.ground = std('ground', 0xffffff, { normal: 0.9 });
    this.rock = std('stone', m.rock, { normal: 1.4 });
    this.stone = std('stone', m.stone); this.ruin = std('stone', m.ruin, { normal: 1.2 });
    this.tile = std('tile', m.tile);
    this.metal = std('metal', m.metal || 0x7a828c, { metalness: 0.5, roughness: 1.2 });
    this.gear = std('metal', m.brass || 0xa8773f, { metalness: 0.65, roughness: 1.1 });
    this.foundry = std('metal', 0x5c5f66, { metalness: 0.45, roughness: 1.3 });
    this.marble = std('marble', m.marble || 0xd6cfe0, { metalness: 0.05 });
    this.throne = std('marble', 0xbfb6d2, { metalness: 0.1 });
    this.crumble = std('stone', 0xd9cfe2, { normal: 1.3 });
    this.gold = std('metal', m.gold || 0xcaa052, { metalness: 1, roughness: 0.75 });
    this.trunk = std('bark', m.trunk, { normal: 1.6 });
    this.glow = this.own(new THREE.MeshStandardMaterial({ color: 0x0a0f12, emissive: m.glow, emissiveIntensity: themeId === 'garden' ? 2.6 : 1.9, roughness: 0.3 }));
    this.strip = this.own(new THREE.MeshStandardMaterial({ color: 0x0a0f12, emissive: m.glow, emissiveIntensity: 0.95, roughness: 0.4 }));
    this.dark = std('metal', 0x4a5058, { metalness: 0.5, roughness: 1.15 });
    this.leaf = this.wind(std(null, 0xffffff, { roughness: 0.72, side: THREE.DoubleSide, emissive: m.leaf, emissiveIntensity: 0.16 }), 0.10);
    this.plant = this.wind(std(null, 0xffffff, { roughness: 0.75, side: THREE.DoubleSide }), 0.16);
    this.grass = this.wind(std(null, 0xffffff, { roughness: 0.85, side: THREE.DoubleSide }), 0.3, true);
    this.crystal = this.own(new THREE.MeshPhysicalMaterial({ color: m.glow, emissive: m.glow, emissiveIntensity: 0.55, roughness: 0.12, metalness: 0.1, clearcoat: 1, flatShading: true, vertexColors: true }));
    this.bridge = this.own(new THREE.MeshStandardMaterial({ color: 0x33454c, emissive: m.bridge, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.4, ...pick(textureSet('tile', texSize), 'normalMap'), emissiveMap: textureSet('tile', texSize).map }));
  }

  own(m) { m.customProgramCacheKey = () => `${this.id}|${m.userData.key || ''}`; this.all.push(m); return m; }

  /** Vertex sway, stronger toward the tip of whatever it is applied to. */
  wind(m, amount, push = false) {
    m.userData.key = `wind${amount}${push}`;
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = shared.uTime; s.uniforms.uKael = shared.uKael ||= { value: new THREE.Vector3() };
      s.vertexShader = `uniform float uTime; uniform vec3 uKael;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 wp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        #else
          vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
        #endif
        float sway = sin(uTime * 1.3 + wp.x * 0.35 + wp.z * 0.28) + 0.5 * sin(uTime * 2.7 + wp.x * 0.9 - wp.z * 0.7);
        float hgt = max(position.y, 0.0);
        transformed.x += sway * ${f(amount)} * hgt * 0.35; transformed.z += sway * ${f(amount)} * hgt * 0.22;
        ${push ? 'vec3 away = wp - uKael; float near = 1.0 - smoothstep(0.2, 1.3, length(away.xz)); if (abs(away.y) < 1.5) { transformed.xz += normalize(away.xz + 0.001) * near * hgt * 0.8; transformed.y *= 1.0 - near * 0.45; } transformed.y *= smoothstep(1.0, 3.0, distance(wp, cameraPosition));' : ''}`);
    };
    return m;
  }

  /** Re-skin a GLB material so character surfaces carry the same grain and air as the world. */
  adopt(mat, detail) {
    const c = mat.clone();
    if (detail) {
      const t = textureSet(detail, this.size);
      c.userData.key = `tri${detail}`;
      c.onBeforeCompile = (s) => {
        s.uniforms.tDetail = { value: t.map }; s.uniforms.tNor = { value: t.normalMap }; s.uniforms.uScale = { value: detail === 'stone' ? 0.32 : 0.45 };
        s.vertexShader = `varying vec3 vObj; varying vec3 vObjN;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vObj = position; vObjN = normal;');
        s.fragmentShader = `uniform sampler2D tDetail; uniform sampler2D tNor; uniform float uScale; varying vec3 vObj; varying vec3 vObjN;\n${s.fragmentShader}`
          .replace('#include <color_fragment>', `#include <color_fragment>
            vec3 tw = pow(abs(normalize(vObjN)), vec3(6.0)); tw /= tw.x + tw.y + tw.z;
            float det = texture2D(tDetail, vObj.zy * uScale).r * tw.x + texture2D(tDetail, vObj.xz * uScale).r * tw.y + texture2D(tDetail, vObj.xy * uScale).r * tw.z;
            diffuseColor.rgb *= 0.45 + det * 0.85;`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            vec2 dn = (texture2D(tNor, vObj.zy * uScale).xy * tw.x + texture2D(tNor, vObj.xz * uScale).xy * tw.y + texture2D(tNor, vObj.xy * uScale).xy * tw.z) * 2.0 - 1.0;
            normal = normalize(normal + vec3(dn, 0.0) * 0.7);`);
      };
    }
    return this.own(c);
  }

  dispose() { this.all.forEach((m) => m.dispose()); }
}
const pick = (o, ...k) => Object.fromEntries(k.map((x) => [x, o[x]]));

const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){float r=0.,a=.5;for(int i=0;i<4;i++){r+=a*vn(p);p=p*2.03+17.1;a*=.5;}return r;}`;
export { NOISE };

/** Unlit effect surfaces. */
export const fx = {
  barrier: (color) => new THREE.ShaderMaterial({
    ...ADD, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uColor: { value: new THREE.Color(color) }, uOn: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uTime,uOn; uniform vec3 uColor; uniform vec2 uSize; varying vec2 vUv; ${NOISE}
      void main(){ vec2 p=vUv*uSize; float n=fb(p*vec2(.7,.35)+vec2(0.,-uTime*.6)); float lines=smoothstep(.94,1.,sin(p.y*7.-uTime*3.+n*5.)); vec2 q=abs(fract(p*.8)-.5); float rune=smoothstep(.47,.5,max(q.x,q.y))*.5;
        float fade=pow(max(1.-vUv.y,0.),1.5); float edge=smoothstep(.06,0.,min(vUv.x,1.-vUv.x)); float a=(n*n*.55+lines*.4+rune*.35+edge*.7)*fade+smoothstep(.03,0.,vUv.y)*1.5; a*=smoothstep(vUv.y-.1,vUv.y+.1,uOn*1.2-.1);
        gl_FragColor=vec4(uColor*a*1.3,a);}`,
  }),
  beam: (color, power = 1.6) => new THREE.ShaderMaterial({
    ...ADD, uniforms: { uTime: shared.uTime, uColor: { value: new THREE.Color(color) }, uPower: { value: power }, uLen: { value: 1 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN,vV; void main(){vUv=uv;vec4 m=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
    fragmentShader: `uniform float uTime,uPower,uLen; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN,vV; ${NOISE}
      void main(){ float c=abs(dot(normalize(vN),normalize(vV))); float n=.75+.45*vn(vec2(vUv.y*uLen*1.6-uTime*9.,vUv.x*5.)); float a=(pow(c,2.2)*.8+pow(c,9.)*2.)*n; gl_FragColor=vec4(mix(uColor,vec3(1.),pow(c,8.)*.75)*a*uPower,a);}`,
  }),
  telegraph: () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uK: { value: 0 }, uColor: { value: new THREE.Color(0xff5a3a) }, uLine: { value: 0 }, uAspect: { value: 1 }, uClip: { value: new THREE.Vector4(0, 0, 0, 0) } }, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform float uTime,uK,uLine,uAspect; uniform vec3 uColor; uniform vec4 uClip; varying vec2 vUv; varying vec3 vW;
      void main(){ if(uClip.z>0. && distance(vW.xz,uClip.xy)>uClip.z) discard; float a;
        if(uLine>.5){ float x=abs(vUv.x-.5)*2.; a=smoothstep(.9,1.,x)*step(x,1.)*.9+step(vUv.y,uK)*.26*(1.-x*.4)+smoothstep(.93,1.,fract(vUv.y*uAspect*.5-uTime*2.))*.35*(1.-x); }
        else { float r=length(vUv-.5)*2.; if(r>1.) discard; a=smoothstep(.93,.985,r)*1.1+step(r,uK)*(.14+.22*r)+smoothstep(.05,0.,abs(r-uK))*.7; }
        a*=smoothstep(0.,.12,uK)*(.8+.35*step(.82,uK)*sin(uTime*50.)); gl_FragColor=vec4(uColor*(1.1+a*.9),clamp(a*1.15,0.,.92));}`,
  }),
  wave: () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uColor: { value: new THREE.Color(0xffa040) }, uFade: { value: 1 }, uR: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uTime,uFade,uR; uniform vec3 uColor; varying vec2 vUv; ${NOISE}
      void main(){ float n=vn(vec2(vUv.x*uR*8.,vUv.y*3.-uTime*5.)); float a=pow(max(1.-vUv.y,0.),1.6)*(.5+n)+smoothstep(.14,0.,vUv.y)*1.4; a*=uFade*smoothstep(1.,.7,vUv.y+n*.3); gl_FragColor=vec4(mix(uColor*1.5,vec3(2.2),smoothstep(.12,0.,vUv.y)*.5),clamp(a*1.1,0.,.95));}`,
  }),
  pool: (color) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uColor: { value: new THREE.Color(color) }, uK: { value: 1 } }, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uTime,uK; uniform vec3 uColor; varying vec2 vUv; ${NOISE}
      void main(){ vec2 p=vUv-.5; float r=length(p)*2.; float n=fb(p*6.+vec2(uTime*.25,-uTime*.2)); float e=smoothstep(1.,.8,r+n*.35); float c=smoothstep(.35,.7,n); gl_FragColor=vec4(mix(uColor*2.6,vec3(.12,.03,.01),c*.75)+uColor*smoothstep(.2,0.,abs(r+n*.35-.85))*1.4,e*uK);}`,
  }),
  water: () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uTime; varying vec2 vUv; ${NOISE}
      void main(){ float y=vUv.y, x=vUv.x; float s=fb(vec2(x*14.,y*5.-uTime*1.9)); float t=fb(vec2(x*32.+3.,y*9.-uTime*3.2)); float e=smoothstep(0.,.16+.1*s,x)*smoothstep(1.,.84-.1*s,x); float foam=smoothstep(.42,.72,s*.6+t*.5);
        float a=e*(.42+foam*.5)*smoothstep(1.,.35+.3*s,y); vec3 c=mix(vec3(.24,.62,.72),vec3(.95,1.,1.),foam); gl_FragColor=vec4(c*1.05,a);}`,
  }),
  updraft: (color) => new THREE.ShaderMaterial({
    ...ADD, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uColor: { value: new THREE.Color(color) }, uOn: { value: 0 }, uLen: { value: 10 } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uTime,uOn,uLen; uniform vec3 uColor; varying vec2 vUv; ${NOISE}
      void main(){ float s=vn(vec2(vUv.x*18.+vUv.y*uLen*.5,vUv.y*uLen*.35-uTime*2.6)); float a=smoothstep(.55,.95,s)*smoothstep(0.,.1,vUv.y)*smoothstep(1.,.6,vUv.y)*uOn; gl_FragColor=vec4(uColor*a*1.5,a);}`,
  }),
};
