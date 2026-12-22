import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** Screen-space contact shadows from depth alone. Ultra quality only; other levels rely on the baked occlusion. */
export class AmbientOcclusionPass extends Pass {
  constructor(camera) {
    super(); this.camera = camera;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null }, tDepth: { value: null }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, res: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D tColor,tDepth; uniform mat4 inv,proj; uniform vec2 res; varying vec2 vUv;
        vec3 P(vec2 u){ vec4 p=inv*vec4(vec3(u,texture2D(tDepth,u).r)*2.-1.,1.); return p.xyz/p.w; }
        void main(){ vec4 c=texture2D(tColor,vUv); float d=texture2D(tDepth,vUv).r; if(d>.99999){gl_FragColor=c;return;}
          vec3 p=P(vUv), px=dFdx(p), py=dFdy(p), n=normalize(cross(px,py)); float far=smoothstep(60.,25.,-p.z);
          float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, R=.55*proj[1][1]/max(-p.z,.5)*.5, o=0.;
          for(int i=0;i<14;i++){ float a=j+float(i)*2.39996, r=R*sqrt((float(i)+.5)/14.); vec3 v=P(vUv+vec2(cos(a)*res.y/res.x,sin(a))*r)-p; float l=length(v); o+=max(0.,dot(n,v)/max(l,1e-4)-.12)*smoothstep(1.1,.15,l); }
          float ao=1.-clamp(o/14.*2.1,0.,.8)*far; ao=mix(ao,1.,smoothstep(.9,2.2,dot(c.rgb,vec3(.33)))); gl_FragColor=vec4(c.rgb*ao,c.a); }`,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  setSize(w, h) { this.mat.uniforms.res.value.set(w, h); }
  render(gl, write, read) { const u = this.mat.uniforms; u.tColor.value = read.texture; u.tDepth.value = read.depthTexture; u.inv.value.copy(this.camera.projectionMatrixInverse); u.proj.value.copy(this.camera.projectionMatrix); gl.setRenderTarget(this.renderToScreen ? null : write); this.quad.render(gl); }
  dispose() { this.mat.dispose(); this.quad.dispose(); }
}
