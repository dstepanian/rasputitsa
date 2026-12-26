import * as THREE from 'three';
import { Post } from './post.js';
import { U } from '../world/shared.js';
const S = new THREE.Vector3(), vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
// The same finish as on a computer in four short passes instead of nine: glow and light shafts share one small picture.
export class PhonePost extends Post {
  constructor(renderer) {
    super(renderer); const x = renderer.extensions, half = x.has('EXT_color_buffer_float') || x.has('EXT_color_buffer_half_float'); this.kind = x.has('EXT_color_buffer_float') ? 'small' : half ? 'half' : 'bytes';
    const o = { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false }; this.a = new THREE.WebGLRenderTarget(1, 1, o); this.b = new THREE.WebGLRenderTarget(1, 1, o); const sm = (u, f) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false }), sun = { value: new THREE.Vector2() }, wide = { value: 1 }, on = { value: 0 }, px = { value: new THREE.Vector2() };
    this.gather = sm({ t: { value: null }, tZ: { value: null }, uE: { value: 1 }, px, uS: sun, uA: wide, uOn: on }, `varying vec2 vUv; uniform sampler2D t; uniform highp sampler2D tZ; uniform float uE,uA,uOn; uniform vec2 px,uS; void main(){ vec3 s=vec3(0.); for(int y=0;y<2;y++)for(int x=0;x<2;x++){ vec3 c=min(texture2D(t,vUv+(vec2(x,y)-.5)*px*2.).rgb*uE,vec3(12.)); s+=c*smoothstep(.85,2.2,max(c.r,max(c.g,c.b))); }
      float m=0.; if(uOn>0.){ vec2 d=(vUv-uS)*vec2(uA,1.); m=step(.99999,texture2D(tZ,vUv).r)*exp(-dot(d,d)*2.6)*min(dot(texture2D(t,vUv).rgb,vec3(.33)),4.); } gl_FragColor=vec4(s*.25,m); }`);
    this.across = sm({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec4 s=texture2D(t,vUv)*.227; s+=(texture2D(t,vUv+d*1.38)+texture2D(t,vUv-d*1.38))*.316; s+=(texture2D(t,vUv+d*3.23)+texture2D(t,vUv-d*3.23))*.0703; gl_FragColor=s; }');
    this.along = sm({ t: { value: null }, d: { value: new THREE.Vector2() }, uS: sun, uOn: on }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 d,uS; uniform float uOn; void main(){ vec3 s=texture2D(t,vUv).rgb*.227; s+=(texture2D(t,vUv+d*1.38).rgb+texture2D(t,vUv-d*1.38).rgb)*.316; s+=(texture2D(t,vUv+d*3.23).rgb+texture2D(t,vUv-d*3.23).rgb)*.0703;
      float m=0.; if(uOn>0.){ vec2 v=(uS-vUv)*.94/14.,p=vUv+v*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))); float w=1.; for(int i=0;i<14;i++){ m+=texture2D(t,p).a*w; p+=v; w*=.93; } m/=9.1; } gl_FragColor=vec4(s,m); }`);
    // Edges are smoothed here, which costs a phone far less than drawing every edge four times.
    const f = this.final; f.uniforms.px = px; f.uniforms.uAA = { value: 1 }; f.fragmentShader = f.fragmentShader.replace('uniform vec3 uSh;', `uniform vec3 uSh; uniform vec2 px; uniform float uAA; vec3 T(vec2 u){ vec3 c=texture2D(t,u).rgb*uE; return c/(1.+max(c.r,max(c.g,c.b))); } float Y(vec3 c){ return sqrt(dot(c,vec3(.299,.587,.114))); }
      vec3 soft(vec2 u){ vec3 M=T(u); if(uAA>.5){ float a=Y(T(u+px*vec2(-1.,-1.))),b=Y(T(u+px*vec2(1.,-1.))),c=Y(T(u+px*vec2(-1.,1.))),d=Y(T(u+px*vec2(1.,1.))),m=Y(M),lo=min(m,min(min(a,b),min(c,d))),hi=max(m,max(max(a,b),max(c,d))); if(hi-lo>max(.035,hi*.09)){ vec2 q=vec2(c+d-a-b,a+c-b-d); q*=1./(min(abs(q.x),abs(q.y))+max((a+b+c+d)*.03125,.0078)); q=clamp(q,-8.,8.)*px; vec3 A=.5*(T(u-q*.1667)+T(u+q*.1667)),B=A*.5+.25*(T(u-q*.5)+T(u+q*.5)); float l=Y(B); M=l<lo||l>hi?A:B; } } return M/max(.02,1.-max(M.r,max(M.g,M.b))); }`)
      .replace('vec3 c=texture2D(t,vUv).rgb*uE; c+=texture2D(tB,vUv).rgb*uB; c+=texture2D(tS,vUv).rgb*uSh*uE;', 'vec4 g=texture2D(tB,vUv); vec3 c=soft(vUv)+g.rgb*uB+g.a*uSh*uE;');
    this.sun = sun; this.wide = wide; this.onU = on; this.px = px;
  }
  size(w, h, pr) {
    const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)), rich = this.samples > 0; this.r.setPixelRatio(pr); this.r.setSize(w, h, false); if (this.rt && this.rt.width === W && this.rt.height === H && this.rt.samples === this.samples) return; this.rt?.dispose(); this.rt?.depthTexture?.dispose();
    const o = { samples: this.samples, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }; if (this.kind === 'small' && !rich) Object.assign(o, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat }); else o.type = this.kind === 'bytes' ? THREE.UnsignedByteType : THREE.HalfFloatType; this.rt = new THREE.WebGLRenderTarget(W, H, o); if (this.kind === 'bytes') this.rt.texture.internalFormat = 'SRGB8_ALPHA8'; // very old chips: brightness is cut at white, the rest looks the same
    this.a.setSize(W >> 2, H >> 2); this.b.setSize(W >> 2, H >> 2); this.aspect = W / H; this.px.value.set(1 / W, 1 / H);
  }
  render(scene, camera, sky) {
    const r = this.r, f = this.final.uniforms, g = this.gather.uniforms; r.setRenderTarget(this.rt); r.render(scene, camera); const t = this.rt.texture, W = this.a.width, H = this.a.height;
    S.copy(U.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera); const vis = sky.cur.vis, on = this.shafts && S.z < 1 && Math.abs(S.x) < 1.9 && Math.abs(S.y) < 1.9 && vis > 0.05 && sky.time !== 'night'; this.onU.value = on ? 1 : 0;
    if (on) { this.sun.value.set(S.x / 2 + 0.5, S.y / 2 + 0.5); this.wide.value = this.aspect; const e = Math.max(0, 1 - Math.max(0, Math.abs(S.x) - 0.9)) * Math.max(0, 1 - Math.max(0, Math.abs(S.y) - 0.9)), c = U.uFogB.value; f.uSh.value.copy(c).multiplyScalar((0.9 * vis * e * 3) / Math.max(0.05, c.r + c.g + c.b)); } else f.uSh.value.setScalar(0);
    g.t.value = t; g.tZ.value = this.rt.depthTexture; g.uE.value = sky.exposure; this.pass(this.gather, this.a); this.across.uniforms.t.value = this.a.texture; this.across.uniforms.d.value.set(1.9 / W, 0); this.pass(this.across, this.b); this.along.uniforms.t.value = this.b.texture; this.along.uniforms.d.value.set(0, 1.9 / H); this.pass(this.along, this.a);
    f.t.value = t; f.tB.value = this.a.texture; f.uE.value = sky.exposure; f.uAA.value = this.samples ? 0 : 1; this.pass(this.final, null);
  }
}
