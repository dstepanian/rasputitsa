import * as THREE from 'three';
import { rng } from '../util.js';
import { U, addShared, AMBIENT } from './shared.js';
import { PHONE } from '../game/device.js';

// The stones that lie in and beside the roads. Where they are comes from Terrain.stoneIn, which also lifts the ground there, so a wheel feels what the eye sees.
const FAR = PHONE ? 26 : 52, MAX = PHONE ? 240 : 1000;
function rock(seed, detail) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, r = rng(seed), cuts = Array.from({ length: 7 }, () => [new THREE.Vector3(r() - 0.5, r() * 0.9 - 0.25, r() - 0.5).normalize(), 0.62 + r() * 0.25]), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cuts) { const k = v.dot(n) - d; if (k > 0) v.addScaledVector(n, -k * 0.92); } v.y *= 0.72; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g; // split corners give flat, broken faces
}
export class Stones {
  constructor(scene, land) {
    this.land = land; this.at = new THREE.Vector3(1e9, 0, 0); this.scale = 1; const m = PHONE ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.92 }); m.customProgramCacheKey = () => 'stones';
    m.onBeforeCompile = (s) => { addShared(s, ['tA', 'uWet', 'uAmbA', 'uAmbB']); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSt,vSn; varying float vLow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSt=(instanceMatrix*vec4(position,1.)).xyz; vSn=mat3(instanceMatrix)*normal; vLow=position.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray tA; uniform float uWet; uniform vec3 uAmbA,uAmbB; varying vec3 vSt,vSn; varying float vLow;')
        .replace('#include <color_fragment>', '{ vec3 a=abs(vSn); vec2 q=a.y>a.x&&a.y>a.z?vSt.xz:a.x>a.z?vSt.zy:vSt.xy; vec4 c=texture(tA,vec3(q*1.1,5.)); c.rgb*=c.rgb; diffuseColor.rgb=c.rgb*vColor*1.55*mix(1.,.5,uWet*.9)*mix(.55,1.,smoothstep(-.15,.45,vLow)); }');
      if (PHONE) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', AMBIENT); else s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.95,.42,uWet);'); };
    this.kinds = [1, 2, 3].map((k) => { const q = new THREE.InstancedMesh(rock(k * 7, PHONE ? 1 : 2), m, MAX / 2); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((MAX / 2) * 3), 3); q.frustumCulled = false; q.receiveShadow = true; q.castShadow = !PHONE; q.count = 0; q.matrixAutoUpdate = false; scene.add(q); return q; });
  }
  update(f) {
    if ((f.x - this.at.x) ** 2 + (f.z - this.at.z) ** 2 < 9) return; this.at.copy(f); for (const q of this.kinds) q.count = 0; const R = FAR * this.scale, o = O, x0 = Math.floor(f.x - R), z0 = Math.floor(f.z - R), n = Math.ceil(R * 2), L = this.land;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const cx = x0 + i, cz = z0 + j; if (!L.stoneIn(cx, cz, o)) continue; const d = Math.hypot(o.x - f.x, o.z - f.z); if (d > R || (o.r < 0.13 && d > R * 0.55)) continue; const q = this.kinds[o.k % 3]; if (q.count >= MAX / 2) continue;
      E.set((o.a - 0.5) * 0.5, o.a * 6.28, (o.b - 0.5) * 0.5); M.compose(P.set(o.x, L.height(o.x, o.z) + L.rest(o.x, o.z) + o.h - o.r * 0.62, o.z), Q.setFromEuler(E), V.set(o.r * (0.85 + 0.4 * o.b), o.r * 0.9, o.r * (0.85 + 0.4 * o.a))); q.setMatrixAt(q.count, M); const t = 0.8 + o.b * 0.45, w = o.a * 0.16; C.setRGB(t * (1 + w), t, t * (1 - w)); q.setColorAt(q.count++, C);
    }
    for (const q of this.kinds) { q.visible = q.count > 0; q.instanceMatrix.needsUpdate = q.instanceColor.needsUpdate = true; }
  }
}
const O = {}, M = new THREE.Matrix4(), P = new THREE.Vector3(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();
