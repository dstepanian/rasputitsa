import * as THREE from 'three';
import { U, addShared } from '../world/shared.js';
import { puff } from '../textures.js';
// One pool for everything that flies off the wheels: clods of mud, spray, dust, steam and exhaust.
const MAX = 1500;
export class Particles {
  constructor(scene, ground) {
    this.ground = ground; this.p = Array.from({ length: MAX }, () => ({ life: 0 })); this.next = 0; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new Float32Array(MAX * 4); this.b = new Float32Array(MAX * 4); this.c = new Float32Array(MAX * 4); this.at = [this.a, this.b, this.c].map((x, i) => { const t = new THREE.InstancedBufferAttribute(x, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('i' + 'ABC'[i], t); return t; });
    const m = new THREE.MeshLambertMaterial({ map: puff(), transparent: true, depthWrite: false }); m.customProgramCacheKey = () => 'puffs'; m.onBeforeCompile = (s) => { addShared(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA,iB,iC; varying vec4 vC; varying float vK;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);').replace('#include <begin_vertex>', `vec3 vel=iC.xyz; vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vK=iC.w; vec2 q=position.xy*iA.w;
          if(vK>.5){ vec2 v2=vec2(dot(vel,rt),dot(vel,up)); float l=length(v2); vec2 d=l>.01?v2/l:vec2(0.,1.); q=d*q.y*(1.+min(l*.11,1.6))+vec2(-d.y,d.x)*q.x; } vec3 transformed=iA.xyz+rt*q.x+up*q.y; vC=iB;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC; varying float vK;').replace('#include <map_fragment>', 'float al; if(vK>.5){ float d=length(vMapUv-.5)*2.; al=smoothstep(1.,.55,d); } else al=texture2D(map,vMapUv).a; diffuseColor=vec4(vC.rgb,al*vC.a);'); };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  // kind 0 is a soft puff, 1 a flying drop or clod that falls and lands.
  emit(kind, x, y, z, vx, vy, vz, size, grow, life, r, g, b, a) { const p = this.p[(this.next = (this.next + 1) % MAX)]; p.k = kind; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.s = size; p.g = grow; p.life = p.max = life; p.r = r; p.gg = g; p.b = b; p.a = a; }
  update(dt) {
    let n = 0; const { a, b, c } = this, w = U.uWind.value;
    for (const p of this.p) {
      if (p.life <= 0) continue; p.life -= dt; if (p.k) { p.vy -= 9.8 * dt; const h = this.ground(p.x, p.z); if (p.y < h) { p.life = Math.min(p.life, 0.05); p.vx *= 0.2; p.vz *= 0.2; p.vy = 0; p.y = h; } } else { const k = Math.exp(-dt * 1.8); p.vx = p.vx * k + 0.6 * w * (1 - k); p.vz = p.vz * k + 0.3 * w * (1 - k); p.vy = p.vy * k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const t = 1 - p.life / p.max, i = n++ * 4; a[i] = p.x; a[i + 1] = p.y; a[i + 2] = p.z; a[i + 3] = p.s + p.g * Math.sqrt(t); b[i] = p.r; b[i + 1] = p.gg; b[i + 2] = p.b; b[i + 3] = p.a * (p.k ? Math.min(1, p.life * 8) : (1 - t) * Math.min(1, t * 9)); c[i] = p.vx; c[i + 1] = p.vy; c[i + 2] = p.vz; c[i + 3] = p.k;
    }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; for (const t of this.at) { t.clearUpdateRanges(); t.addUpdateRange(0, n * 4); t.needsUpdate = true; }
  }
}
