import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U, addShared, LAND, AMBIENT } from '../world/shared.js';
import { NOISE } from '../world/bake.js';
import { PHONE } from '../game/device.js';
import { clamp } from '../util.js';

// Dust behind the wheels on a dry road. Soft clouds that roll, spread, drift with the wind and tear into wisps; sunlight and the shadows of trees fall on them.
const MAX = PHONE ? 110 : 460, R = () => Math.random(), S = () => Math.random() - 0.5;

// Four different clouds in one picture: which way each point faces (red, green), fine grain (blue) and thickness (alpha).
function clouds(renderer, size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const m = new THREE.ShaderMaterial({ toneMapped: false, vertexShader: 'varying vec2 u0; void main(){ u0=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `precision highp float; varying vec2 u0; ${NOISE}
    float bil(vec2 u,float P){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*(1.-abs(vnoise(u*P+float(i)*7.3,64.)*2.-1.)); P*=2.05; a*=.52; } return s; }
    float D(vec2 q,float k){ float r=length(q*vec2(1.,1.12)); vec2 w=q+(vec2(fbm(q*.25+k*.31+.2,5.),fbm(q*.25+k*.17+.6,5.))-.5)*.55; float b=bil(w*.5+k*1.7+3.,2.6); return clamp((1.-r)*1.35+(b-.58)*1.5*(1.-r*.45),0.,1.)*smoothstep(1.,.72,r); }
    void main(){ vec2 g=u0*2.,c=floor(g),q=fract(g)*2.-1.; float k=c.x+c.y*2.+1.,e=.03,d=D(q,k); vec2 n=vec2(D(q-vec2(e,0.),k)-D(q+vec2(e,0.),k),D(q-vec2(0.,e),k)-D(q+vec2(0.,e),k))*4.; n=n/sqrt(1.+dot(n,n)); gl_FragColor=vec4(n*.5+.5,fbm(q*.5+k*.2,12.),d); }` });
  const quad = new FullScreenQuad(m), old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); quad.render(renderer); renderer.setRenderTarget(old); quad.dispose(); m.dispose(); return rt.texture;
}

export class Dust {
  constructor(scene, renderer, land) {
    this.land = land; this.p = Array.from({ length: MAX }, () => ({ life: 0, d: 0 })); this.next = 0; this.live = []; this.shade = { value: 1 };
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.at = ['iA', 'iB', 'iC'].map((n) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; });
    const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }), map = { value: clouds(renderer, PHONE ? 256 : 512) }; m.customProgramCacheKey = () => 'dust'; m.onBeforeCompile = (s) => {
      addShared(s, ['tH', 'tN', 'tS', 'tD', 'uFocus', 'uWet', 'uSunCol', 'uAmbA', 'uAmbB']); s.uniforms.tCl = map;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${LAND}\nattribute vec4 iA,iB,iC; varying vec4 vC; varying vec3 vQ; varying vec2 vR,vA; varying float vG;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
        .replace('#include <begin_vertex>', `vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vR=vec2(cos(iC.x),sin(iC.x)); vec2 q=position.xy*iA.w; float near=length(iA.xyz-cameraPosition)-iA.w*.35; vC=iB; vC.a*=smoothstep(.6,4.2,near); if(vC.a<.006) q=vec2(0.);
          vec3 transformed=iA.xyz+rt*q.x+normalize(up+vec3(0.,.35,0.))*q.y; vec2 c=position.xy*2.; vQ=vec3(vR.x*c.x-vR.y*c.y,vR.y*c.x+vR.x*c.y,iC.z); vA=vec2(mod(iC.y,2.),floor(iC.y*.5)); vG=transformed.y-landH(transformed.xz);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tCl; uniform vec3 uSunCol,uAmbA,uAmbB; varying vec4 vC; varying vec3 vQ; varying vec2 vR,vA; varying float vG; vec4 gCl;')
        .replace('#include <map_fragment>', `gCl=texture2D(tCl,(clamp(vQ.xy*.5+.5,.01,.99)+vA)*.5); float th=vQ.z*.5; float al=smoothstep(th,th+.85-vQ.z*.2,gCl.a)*vC.a*smoothstep(-.02,.4,vG); if(al<.004)discard; diffuseColor=vec4(vC.rgb*(.86+.28*gCl.b),al);`)
        .replace('#include <normal_fragment_begin>', `vec2 n2=gCl.xy*2.-1.; n2=vec2(vR.x*n2.x+vR.y*n2.y,-vR.y*n2.x+vR.x*n2.y); vec3 normal=normalize(vec3(n2*.8,.6)+(viewMatrix*vec4(0.,.75,0.,0.)).xyz); vec3 nonPerturbedNormal=normal;`)
        .replace('#include <lights_fragment_end>', `${PHONE ? AMBIENT : '#include <lights_fragment_end>'}\n{ vec3 vd=(vec4(normalize(-vViewPosition),0.)*viewMatrix).xyz; float lit=max(max(reflectedLight.directDiffuse.r,reflectedLight.directDiffuse.g)/max(diffuseColor.r,.01),0.); reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*min(1.,lit*2.)*(.18+.95*pow(max(dot(vd,uSunDir),0.),5.)); }`); };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.receiveShadow = !PHONE; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; scene.add(this.mesh);
  }
  // r, g, b: colour of the ground it came from; a: thickness; grow: how much wider it gets, in metres.
  puff(x, y, z, vx, vy, vz, size, grow, life, r, g, b, a) { const p = this.p[(this.next = (this.next + 1) % MAX)]; if (PHONE) { const k = 1 - 0.5 * this.land.chanN(x, z); r *= k; g *= k; b *= k; } Object.assign(p, { x, y, z, vx, vy, vz, s: size, g: grow, life, max: life, r, gg: g, b, a, rot: R() * 6.28, spin: S() * 0.5, k: Math.floor(R() * 4) }); }
  update(dt, camera) {
    const w = U.uWind.value, L = this.live, c = camera.position, drag = Math.exp(-dt * 1.35), wx = 1.0 * w, wz = 0.55 * w; L.length = 0;
    for (const p of this.p) { if (p.life <= dt) { p.life = 0; continue; } p.life -= dt; const t = 1 - p.life / p.max; p.vx = p.vx * drag + wx * (1 - drag); p.vz = p.vz * drag + wz * (1 - drag); p.vy = p.vy * drag + 0.1 * (1 - drag); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt * (1 - t * 0.6); p.now = p.s + p.g * (1 - Math.exp(-t * 2.6)); const h = this.land.height(p.x, p.z) + p.now * 0.2; if (p.y < h) p.y += (h - p.y) * Math.min(1, dt * 6); p.t = t; p.d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2; L.push(p); }
    this.mesh.visible = L.length > 0; if (!L.length) return; L.sort((a, b) => b.d - a.d); const [A, B, C] = this.at.map((t) => t.array); L.forEach((p, n) => { const i = n * 4; A[i] = p.x; A[i + 1] = p.y; A[i + 2] = p.z; A[i + 3] = p.now; B[i] = p.r; B[i + 1] = p.gg; B[i + 2] = p.b; B[i + 3] = p.a * Math.min(1, p.t * 14) * (1 - p.t) ** 1.15; C[i] = p.rot; C[i + 1] = p.k; C[i + 2] = clamp(p.t * 1.1, 0, 1); });
    this.mesh.geometry.instanceCount = L.length; for (const t of this.at) { t.clearUpdateRanges(); t.addUpdateRange(0, L.length * 4); t.needsUpdate = true; }
  }
}
