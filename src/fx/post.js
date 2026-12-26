import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U } from '../world/shared.js';
const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', S = new THREE.Vector3();
// Picture finish: light shafts through the trees, a little bloom, film-like colour, vignette and grain.
export class Post {
  constructor(renderer) {
    this.r = renderer; this.samples = 4; this.scale = 1; this.shafts = true; this.quad = new FullScreenQuad(); const half = { type: THREE.HalfFloatType, depthBuffer: false }; this.a = new THREE.WebGLRenderTarget(1, 1, half); this.b = new THREE.WebGLRenderTarget(1, 1, half); this.c = new THREE.WebGLRenderTarget(1, 1, half); this.d = new THREE.WebGLRenderTarget(1, 1, half);
    const sm = (u, f) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.bright = sm({ t: { value: null }, uE: { value: 1 }, px: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t; uniform float uE; uniform vec2 px; void main(){ vec3 s=vec3(0.); for(int y=0;y<2;y++)for(int x=0;x<2;x++){ vec3 c=min(texture2D(t,vUv+(vec2(x,y)-.5)*px*2.).rgb*uE,vec3(12.)); s+=c*smoothstep(.85,2.2,max(c.r,max(c.g,c.b))); } gl_FragColor=vec4(s*.25,1.); }`);
    this.mask = sm({ t: { value: null }, tZ: { value: null }, uS: { value: new THREE.Vector2() }, uA: { value: 1 } }, `varying vec2 vUv; uniform sampler2D t,tZ; uniform vec2 uS; uniform float uA; void main(){ float z=texture2D(tZ,vUv).r; vec2 d=(vUv-uS)*vec2(uA,1.); float s=step(.99999,z)*exp(-dot(d,d)*2.6); gl_FragColor=vec4(min(texture2D(t,vUv).rgb,vec3(4.))*s,1.); }`);
    this.radial = sm({ t: { value: null }, uS: { value: new THREE.Vector2() }, uL: { value: 0.9 } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 uS; uniform float uL; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); } void main(){ vec2 d=(uS-vUv)*uL/22.; vec2 p=vUv+d*h(gl_FragCoord.xy); vec3 s=vec3(0.); float w=1.; for(int i=0;i<22;i++){ s+=texture2D(t,p).rgb*w; p+=d; w*=.945; } gl_FragColor=vec4(s/13.,1.); }`);
    this.blur = sm({ t: { value: null }, d: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec3 s=texture2D(t,vUv).rgb*.227; s+=(texture2D(t,vUv+d*1.38).rgb+texture2D(t,vUv-d*1.38).rgb)*.316; s+=(texture2D(t,vUv+d*3.23).rgb+texture2D(t,vUv-d*3.23).rgb)*.0703; gl_FragColor=vec4(s,1.); }`);
    this.final = sm({ t: { value: null }, tB: { value: null }, tS: { value: null }, uE: { value: 1 }, uSh: { value: new THREE.Color(0, 0, 0) }, uB: { value: 0.5 }, uTime: U.uTime, uFade: { value: 0 }, uWarm: { value: 0 } }, `varying vec2 vUv; uniform sampler2D t,tB,tS; uniform float uE,uB,uTime,uFade,uWarm; uniform vec3 uSh;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      void main(){ vec3 c=texture2D(t,vUv).rgb*uE; c+=texture2D(tB,vUv).rgb*uB; c+=texture2D(tS,vUv).rgb*uSh*uE; vec2 q=vUv-.5; c*=1.-dot(q,q)*.62; c=aces(c*1.35);
        float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.14); c=mix(c,c*vec3(1.03,1.,.95)+vec3(.0,.002,.008)*(1.-l),.8); c=pow(c,vec3(1./2.2)); c+=(h(gl_FragCoord.xy+floor(fract(uTime*7.)*24.)*vec2(37.,17.))-.5)*.018; gl_FragColor=vec4(c*(1.-uFade),1.); }`);
  }
  size(w, h, pr) { const W = Math.max(2, Math.round(w * pr * this.scale)), H = Math.max(2, Math.round(h * pr * this.scale)); this.r.setPixelRatio(pr); this.r.setSize(w, h, false); if (this.rt && this.rt.width === W && this.rt.height === H && this.rt.samples === this.samples) return; this.rt?.dispose(); this.rt?.depthTexture?.dispose(); this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) }); this.a.setSize(W >> 2, H >> 2); this.b.setSize(W >> 2, H >> 2); this.c.setSize(W >> 2, H >> 2); this.d.setSize(W >> 2, H >> 2); this.aspect = W / H; }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.quad.render(this.r); }
  render(scene, camera, sky) {
    const r = this.r; r.setRenderTarget(this.rt); r.render(scene, camera); const t = this.rt.texture, W = this.a.width, H = this.a.height, bl = this.blur.uniforms;
    this.bright.uniforms.t.value = t; this.bright.uniforms.uE.value = sky.exposure; this.bright.uniforms.px.value.set(1 / this.rt.width, 1 / this.rt.height); this.pass(this.bright, this.a);
    for (const k of [1, 2.6]) { bl.t.value = this.a.texture; bl.d.value.set(k / W, 0); this.pass(this.blur, this.b); bl.t.value = this.b.texture; bl.d.value.set(0, k / H); this.pass(this.blur, this.a); }
    // The sun's place on the screen decides where the shafts come from.
    S.copy(U.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera); const f = this.final.uniforms, front = S.z < 1 && Math.abs(S.x) < 1.9 && Math.abs(S.y) < 1.9, vis = sky.cur.vis; let on = this.shafts && front && vis > 0.05 && sky.time !== 'night';
    if (on) { const x = S.x / 2 + 0.5, y = S.y / 2 + 0.5; this.mask.uniforms.t.value = t; this.mask.uniforms.tZ.value = this.rt.depthTexture; this.mask.uniforms.uS.value.set(x, y); this.mask.uniforms.uA.value = this.aspect; this.pass(this.mask, this.b); this.radial.uniforms.uS.value.set(x, y); this.radial.uniforms.t.value = this.b.texture; this.pass(this.radial, this.c); this.radial.uniforms.t.value = this.c.texture; this.radial.uniforms.uL.value = 0.4; this.pass(this.radial, this.d); this.radial.uniforms.uL.value = 0.9; const e = Math.max(0, 1 - Math.max(0, Math.abs(S.x) - 0.9)) * Math.max(0, 1 - Math.max(0, Math.abs(S.y) - 0.9)); f.uSh.value.setScalar(0.85 * vis * e); } else f.uSh.value.setScalar(0);
    f.t.value = t; f.tB.value = this.a.texture; f.tS.value = this.d.texture; f.uE.value = sky.exposure; this.pass(this.final, null);
  }
}
