import * as THREE from 'three';
import { U, addShared, FOG_GLSL } from './shared.js';
import { lerp, clamp, smooth } from '../util.js';
import { PHONE, bright } from '../game/device.js';

const C = (h) => new THREE.Color(h);
// Four times of day. `mist` is the colour away from the sun, `glow` the colour towards it.
const TIMES = {
  dawn: { az: 1.15, el: 0.36, sun: 0xffc078, sunI: 8.5, top: 0x5d7fa6, low: 0xe9c9a4, mist: 0xafb4b4, glow: 0xffdcaa, hemi: [0xccd0d4, 0x75654c], hemiI: 1.6, env: 0.62, fog: 0.0052, exp: 1.24 },
  day: { az: 0.5, el: 0.92, sun: 0xfff1d8, sunI: 6.4, top: 0x3f78b8, low: 0xc4d8e4, mist: 0xb4c4cc, glow: 0xf2ead2, hemi: [0xccd9e6, 0x7a6a4a], hemiI: 2.0, env: 0.72, fog: 0.0030, exp: 1.08 },
  dusk: { az: -2.2, el: 0.26, sun: 0xff9450, sunI: 6.5, top: 0x38476e, low: 0xe08a62, mist: 0x6a6f8c, glow: 0xffa368, hemi: [0xa8accc, 0x5a463c], hemiI: 1.7, env: 0.6, fog: 0.0046, exp: 1.25 },
  night: { az: 2.4, el: 0.62, sun: 0x8fb0e0, sunI: 0.62, top: 0x0a1222, low: 0x1c2a40, mist: 0x162132, glow: 0x24364e, hemi: [0x5a7498, 0x2a2a2c], hemiI: 1.35, env: 0.4, fog: 0.0046, exp: 1.6 },
};
const SKIES = {
  clear: { cloud: 0.25, sun: 1, grey: 0, fog: 1, rain: 0, wet: 0.06, wind: 0.5 },
  overcast: { cloud: 0.95, sun: 0.2, grey: 0.72, fog: 1.3, rain: 0, wet: 0.75, wind: 0.8 },
  rain: { cloud: 1, sun: 0.07, grey: 0.9, fog: 1.75, rain: 1, wet: 1, wind: 1.25 },
  mist: { cloud: 0.5, sun: 0.8, grey: 0.2, fog: 3.0, rain: 0, wet: 0.8, wind: 0.25 },
};
export const TIME_NAMES = { dawn: 'Early morning', day: 'Midday', dusk: 'Evening', night: 'Night' }, SKY_NAMES = { clear: 'Clear and dry', overcast: 'Overcast', rain: 'Rain', mist: 'Mist' };

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.u = { uTop: { value: C(0) }, uLow: { value: C(0) }, uCloud: { value: 0 }, uCloudCol: { value: C(0) }, uSunVis: { value: 1 }, uTree: { value: 0 } };
    const mat = (this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...this.u, ...(PHONE ? { tNo: U.tNo } : {}), uTime: U.uTime, uFogA: U.uFogA, uFogB: U.uFogB, uFogP: U.uFogP, uSunDir: U.uSunDir, uSunCol: U.uSunCol },
      vertexShader: 'varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,0.)).xyz; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*vD,1.); gl_Position=p.xyww; }',
      fragmentShader: `precision highp float; varying vec3 vD; uniform vec3 uTop,uLow,uCloudCol,uSunCol; uniform float uCloud,uTime,uSunVis,uTree; ${FOG_GLSL}
        float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } ${PHONE ? 'uniform sampler2D tNo; float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return texture2D(tNo,(i+f+.5)/128.).r; }' : 'float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }'}
        float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<${PHONE ? 3 : 5};i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
        void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); vec3 c=mix(uLow,uTop,pow(y,.55)); float s=max(dot(d,uSunDir),0.);
          c+=uSunCol*(pow(s,900.)*14.+pow(s,60.)*.28)*uSunVis; if(uSunDir.y>.55&&uTop.b<.1){ vec2 st=d.xz/(abs(d.y)+.4)*90.; float q=h(floor(st)); c+=step(.9965,q)*vec3(.7,.8,1.)*smoothstep(.5,.0,length(fract(st)-.5))*(1.-uCloud)*y*1.4; }
          if(d.y>.01){ vec2 p=d.xz/(d.y+.16); float f=fb(p*.9+uTime*.006)+.35*fb(p*3.1-uTime*.01)-.18; float k=smoothstep(1.-uCloud*.95,1.25-uCloud*.75,f+.35); vec3 cc=uCloudCol*(.72+.55*fb(p*1.7+3.))+uSunCol*pow(s,6.)*.3*uSunVis; c=mix(c,cc,k*smoothstep(.0,.16,d.y)); }
          vec4 m=mistAt(vec3(0.,uFogP.z+6.,0.),vec3(d.x,max(d.y,.0),d.z),1400.); c=mix(c,m.rgb,m.a);
          if(uTree>.5){ float a=atan(d.z,d.x),e=.16+.12*n(vec2(a*9.,1.))+.10*n(vec2(a*42.,4.)); c=mix(c,uFogA*.16+vec3(.004,.007,.004),smoothstep(e+.02,e-.03,d.y)); if(d.y<0.)c=mix(c,vec3(.03,.028,.02)*(uFogA+.1),.85); }
          gl_FragColor=vec4(c,1.); }` }));
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mat); this.dome.frustumCulled = false; this.dome.renderOrder = PHONE ? 9 : -10; scene.add(this.dome);
    // A second dome with a ring of dark forest is only used to light and reflect the world.
    this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), mat)); this.pm = new THREE.PMREMGenerator(renderer); this.plain = PHONE && !bright(renderer);
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 1)); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2; Object.assign(sun.shadow.camera, { near: 1, far: 260 }); this.shadowSpan(46); if (PHONE) { sun.shadow.bias = -0.0009; sun.shadow.normalBias = 0.09; } scene.add(sun, sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1); scene.add(this.hemi); scene.fog = new THREE.FogExp2(0x888888, 0.01);
    this.time = 'dawn'; this.sky = 'rain'; this.cur = this.goal(); this.envAge = 9; this.exposure = 1; this.apply(true);
  }
  shadowSpan(r) { this.span = r; Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r }); this.sun.shadow.camera.updateProjectionMatrix(); }
  goal() {
    const t = TIMES[this.time], s = SKIES[this.sky], lum = this.time === 'night' ? 0.055 : this.time === 'day' ? 0.95 : this.time === 'dawn' ? 0.66 : 0.52, g = C(0x98a19f).multiplyScalar(lum * 1.25), mix = (h, k) => C(h).lerp(g, s.grey * k);
    return { dir: new THREE.Vector3(Math.cos(t.el) * Math.cos(t.az), Math.sin(t.el), Math.cos(t.el) * Math.sin(t.az)), sun: mix(t.sun, 0.5), sunI: t.sunI * s.sun, top: mix(t.top, 0.9), low: mix(t.low, 0.95), mist: mix(t.mist, 0.8), glow: mix(t.glow, 0.92), h0: mix(t.hemi[0], 0.55), h1: C(t.hemi[1]), hemiI: t.hemiI * lerp(1, this.time === 'night' ? 1.05 : 1.75, s.grey), env: t.env * lerp(1, this.time === 'night' ? 1 : 1.45, s.grey), fog: t.fog * s.fog, exp: t.exp * lerp(1, 1.3, s.grey), cloud: s.cloud, vis: Math.max(0, s.sun - 0.1), rain: s.rain, wet: s.wet, wind: s.wind, dark: this.time === 'night' ? 1 : this.sky === 'rain' && this.time !== 'day' ? 0.75 : this.time === 'dusk' ? 0.6 : 0.2 };
  }
  set(time, sky, now = false) { this.time = time; this.sky = sky; if (now) { this.cur = this.goal(); this.apply(true); } }
  get lampsWanted() { return this.cur.dark > 0.5; }
  apply(env) {
    const c = this.cur, u = this.u; U.uSunDir.value.copy(c.dir).normalize(); U.uSunCol.value.copy(c.sun).multiplyScalar(c.sunI * 0.2); U.uFogA.value.copy(c.mist); U.uFogB.value.copy(c.glow); U.uFogP.value.set(c.fog, 0.028, 24, 7); U.uRain.value = c.rain; U.uWet.value = c.wet; U.uWind.value = c.wind;
    u.uTop.value.copy(c.top); u.uLow.value.copy(c.low); u.uCloud.value = c.cloud; u.uCloudCol.value.copy(c.low).lerp(c.top, 0.35).multiplyScalar(0.95); u.uSunVis.value = c.vis;
    this.sun.color.copy(c.sun); this.sun.intensity = c.sunI; this.hemi.color.copy(c.h0); this.hemi.groundColor.copy(c.h1); this.hemi.intensity = c.hemiI; this.scene.environmentIntensity = c.env * 1.6; this.exposure = c.exp; if (PHONE) { U.uSunL.value.copy(this.sun.color).multiplyScalar(c.sunI); U.uHemA.value.copy(c.h0).multiplyScalar(c.hemiI); U.uHemB.value.copy(c.h1).multiplyScalar(c.hemiI); }
    if (PHONE) { const k = this.plain ? 0 : c.env * 1.6; U.uSkyC.value.copy(c.top).lerp(u.uCloudCol.value, 0.35 + 0.5 * c.cloud).lerp(c.mist, 0.35); U.uAmbA.value.copy(U.uSkyC.value).lerp(c.mist, 0.3).multiplyScalar(k * 0.82); U.uAmbB.value.copy(c.mist).multiplyScalar(k * 0.2); }
    if (this.plain) { this.hemi.intensity += c.env * 1.1; return; }
    if (env) { this.u.uTree.value = 1; const rt = this.pm.fromScene(this.envScene, 0, 0.1, 100, { size: PHONE ? 64 : 256 }); this.u.uTree.value = 0; this.env?.dispose(); this.env = rt; this.scene.environment = rt.texture; this.envAge = 0; }
  }
  update(dt, focus) {
    const g = this.goal(), c = this.cur, k = 1 - Math.exp(-dt * 0.35); let far = 0;
    for (const q in g) { if (q === 'wet') c.wet = lerp(c.wet, g.wet, 1 - Math.exp(-dt * (g.wet > c.wet ? 0.15 : 0.03))); /* roads soak quickly and dry slowly */ else if (typeof g[q] === 'number') { far += Math.abs(g[q] - c[q]) / (Math.abs(g[q]) + 0.1); c[q] = lerp(c[q], g[q], k); } else c[q].lerp(g[q], k); }
    this.envAge += dt; this.apply(far > 0.05 && this.envAge > (PHONE ? 5 : 1.5));
    // Move the shadow window in whole texels, otherwise edges crawl.
    const s = this.sun, px = (this.span * 2) / s.shadow.mapSize.x, d = U.uSunDir.value; V.copy(focus); const right = A.set(-d.z, 0, d.x).normalize(), up = B.crossVectors(d, right), a = Math.round(V.dot(right) / px) * px, b = Math.round(V.dot(up) / px) * px, f = V.dot(d); V.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(d, f); s.target.position.copy(V); s.position.copy(V).addScaledVector(d, 130); s.target.updateMatrixWorld();
  }
}
const V = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
