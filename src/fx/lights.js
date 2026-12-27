import * as THREE from 'three';
import { U, FOG_GLSL } from '../world/shared.js';
import { PHONE } from '../game/device.js';
// Headlamps: one shadow-casting light, two soft beams hanging in the mist, and the glow of the tail lamps.
export class Lamps {
  constructor(scene) {
    this.on = 0; this.want = false; const s = (this.spot = new THREE.SpotLight(0xffdfae, 0, 110, 0.72, 0.9, 1.25)); s.castShadow = false; s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = 0.6; s.shadow.camera.far = 60; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.04; if (!PHONE) scene.add(s, s.target); /* phones: see uLampP in shared.js */ this.tail = new THREE.PointLight(0xff2a14, 0, 6, 1.8); if (!PHONE) scene.add(this.tail); /* every lamp makes every surface dearer */
    const g = new THREE.CylinderGeometry(0.07, 3.4, 15, 28, 10, true); g.translate(0, -7.5, 0); g.rotateZ(Math.PI / 2); // opens along +x
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { uOn: { value: 0 }, uTime: U.uTime, uRain: U.uRain, uFogA: U.uFogA, uFogB: U.uFogB, uFogP: U.uFogP, uSunDir: U.uSunDir, uIn: { value: 0 } },
      vertexShader: 'varying vec3 vP,vN; varying float vX; void main(){ vX=position.x/15.; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec3 vP,vN; varying float vX; uniform float uOn,uTime,uRain,uIn; ${FOG_GLSL} void main(){ vec3 v=normalize(cameraPosition-vP); float e=pow(abs(dot(v,normalize(vN))),2.2),d=pow(max(0.,1.-vX),2.6)*smoothstep(0.,.02,vX); float n=.75+.25*sin(vP.x*1.7+uTime*.6)*sin(vP.z*1.3-uTime*.4); float f=.25+clamp(uFogP.x*70.,0.,1.3); gl_FragColor=vec4(vec3(1.,.86,.62)*e*d*n*f*uOn*.17*(1.-uIn*.6)*smoothstep(.2,2.,distance(cameraPosition,vP)),1.); }` });
    this.beams = [0, 1].map(() => { const m = new THREE.Mesh(g, this.mat); m.renderOrder = 7; m.frustumCulled = false; scene.add(m); return m; });
  }
  update(v, car, dt, brake, inside, rain, dark) {
    this.on += ((this.want ? 1 : 0) - this.on) * Math.min(1, dt * 9); const L = car.lamps, on = this.on, extra = v.upgrades.fog ? 1.35 : 1; v.local(L.x + 0.1, L.y + 0.05, 0, this.spot.position); v.local(L.x + 16, L.y - 1.5, 0, this.spot.target.position); this.spot.intensity = on * 260 * extra; this.spot.visible = on > 0.01; this.spot.target.updateMatrixWorld(); if (PHONE) { U.uLampP.value.copy(this.spot.position); U.uLampD.value.subVectors(this.spot.target.position, this.spot.position).normalize(); U.uLampC.value.copy(this.spot.color).multiplyScalar(on > 0.01 ? this.spot.intensity : 0); }
    v.local(v.b.rear - 0.35, 0.9, 0, this.tail.position); this.tail.intensity = (on * 0.22 + brake * 0.6) * (dark > 0.4 ? 1 : 0.4); this.tail.visible = this.tail.intensity > 0.01;
    this.mat.uniforms.uOn.value = on * (0.35 + dark * 0.65); this.mat.uniforms.uIn.value = inside ? 1 : 0; this.beams.forEach((b, i) => { b.visible = on > 0.01; v.local(L.x + 0.03, L.y, (i ? -1 : 1) * L.z, b.position); b.quaternion.copy(v.q).multiply(TILT); });
    rain.u.uLampP.value.copy(this.spot.position); rain.u.uLampD.value.subVectors(this.spot.target.position, this.spot.position).normalize(); rain.u.uLamp.value = on * extra;
  }
}
const TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.06);
Lamps.prototype.shadows = function (on) { if (this.spot.castShadow === on) return; this.spot.castShadow = on; this.spot.shadow.map?.dispose(); this.spot.shadow.map = null; };
