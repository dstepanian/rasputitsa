import * as THREE from 'three';
import { rng } from '../util.js';
import { addShared, LAND, cornerLit } from './shared.js';
import { HALF, SIZE } from './map.js';
import { PHONE } from '../game/device.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function geo(build) { const p = [], u = [], ix = [], sh = []; build((pts, uvs, tris, s) => { const b = p.length / 3; for (const q of pts) p.push(q.x, q.y, q.z); for (const q of uvs) u.push(...q); for (const s1 of s) sh.push(s1); for (const t of tris) ix.push(t + b); }); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(sh, 1)); g.setIndex(ix); return g; }
// A leaf that rises from the root and bends over.
function frond(add, a, len, wid, rise, bend, seg, tent) { const d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), pt = V(d.x * 0.03, 0, d.z * 0.03), P = [], T = [], S = [], I = []; let e = rise; for (let k = 0; k <= seg; k++) { const t = k / seg; for (const q of tent ? [-1, 0, 1] : [-1, 1]) { P.push(pt.clone().addScaledVector(s, q * wid * 0.5).add(V(0, q ? -tent * wid * 0.5 : 0, 0))); T.push([0.5 + q * 0.5, t]); S.push(0.45 + 0.65 * t); } pt.addScaledVector(d, (Math.cos(e) * len) / seg); pt.y += (Math.sin(e) * len) / seg; e -= bend / seg; } const c = tent ? 3 : 2; for (let k = 0; k < seg; k++) for (let q = 0; q < c - 1; q++) { const i = k * c + q; I.push(i, i + 1, i + c, i + c, i + 1, i + c + 1); } add(P, T, I, S); }
const crossed = (n, w, h, lean) => geo((add) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI + 0.3, x = Math.cos(a) * w * 0.5, z = Math.sin(a) * w * 0.5, lx = -Math.sin(a) * lean * (i % 2 ? 1 : -1), lz = Math.cos(a) * lean * (i % 2 ? 1 : -1); add([V(-x, 0, -z), V(x, 0, z), V(x + lx, h, z + lz), V(-x + lx, h, -z + lz)], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 1, 2, 0, 2, 3], [0.45, 0.45, 1.1, 1.1]); } });

// `rule` decides how likely the plant is on a patch of ground: sf = gravel, mud, dirt, rock; can = shade; n = patchy noise.
const PLANTS = [
  { id: 'fern', tex: 'fern', cell: 1.55, grid: 58, geo: () => { const r = rng(2); return geo((add) => { for (let i = 0; i < 9; i++) frond(add, (i / 9) * 6.283 + r() * 0.5, 0.82 + r() * 0.35, 0.34, 1.05 + r() * 0.25, 1.5 + r() * 0.5, 4, 0.25); }); }, scale: [0.6, 1.25], rule: 'smoothstep(.2,.55,can)*smoothstep(.36,.6,n)*.85' },
  { id: 'grass', tex: 'grass', cell: 0.36, grid: 168, geo: () => crossed(2, 0.5, 0.34, 0.1), scale: [0.5, 1.25], rule: 'mix(1.,.3,smoothstep(.15,.75,can))*smoothstep(.12,.42,n2)' },
  { id: 'dry', tex: 'dry', cell: 0.95, grid: 84, geo: () => crossed(3, 0.62, 0.72, 0.16), scale: [0.55, 1.25], rule: '(1.-smoothstep(.1,.6,can))*smoothstep(.45,.7,n)*.8+smoothstep(.4,.7,sf.g)*.55' },
  { id: 'berry', tex: 'berry', cell: 0.6, grid: 112, geo: () => crossed(3, 0.5, 0.3, 0.12), scale: [0.6, 1.15], rule: 'smoothstep(.1,.45,can)*smoothstep(.5,.66,1.-n)*.8' },
  { id: 'fireweed', tex: 'fireweed', cell: 1.7, grid: 44, geo: () => crossed(2, 0.62, 1.25, 0.06), scale: [0.6, 1.1], rule: '(1.-smoothstep(.12,.5,can))*smoothstep(.68,.8,n2)*.5' },
];

// On a phone the processor lists only the plants that stand in the picture, nearer by, and ferns have fewer leaves.
const FEW = { fern: 19, grass: 22, dry: 26, berry: 15, fireweed: 26 }; // how far away each is still drawn, in metres
const smallFern = () => { const r = rng(2); return geo((add) => { for (let i = 0; i < 7; i++) frond(add, (i / 7) * 6.283 + r() * 0.5, 0.82 + r() * 0.35, 0.36, 1.05 + r() * 0.25, 1.5 + r() * 0.5, 3, 0); }); };
export class Plants {
  constructor(scene, tex, land) {
    this.land = land; this.density = { value: 1 }; this.items = PLANTS.map((p, pi) => {
      const g = PHONE && p.id === 'fern' ? smallFern() : p.geo(), n = p.grid, a = new Float32Array(n * n * 2); let k = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { a[k++] = i; a[k++] = j; } const cells = new THREE.InstancedBufferAttribute(a, 2); if (PHONE) cells.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aC', cells); g.instanceCount = n * n;
      const m = new THREE.MeshLambertMaterial({ map: tex[p.tex], side: THREE.DoubleSide, alphaTest: 0.4 }); m.alphaToCoverage = !PHONE; m.customProgramCacheKey = () => 'plant' + p.id; const reach = { value: (p.grid * p.cell) / 2 };
      m.onBeforeCompile = (s) => {
        addShared(s, ['tH', 'tN', 'tS', 'tD', 'uFocus', 'uWet', 'uTime', 'uWind', 'uSunCol']); s.uniforms.uDens = this.density; s.uniforms.uReach = reach;
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${LAND}\nattribute vec2 aC; attribute float aS; uniform float uTime,uWind,uDens,uReach; varying float vS; varying vec3 vT;
          float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); } float vn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }`)
          .replace('#include <beginnormal_vertex>', `
          vec2 ctr=mix(cameraPosition.xz,uFocus.xz,.35); float G=${p.grid}.,Cc=${p.cell.toFixed(3)}; vec2 c0=floor(ctr/Cc),cell=c0+mod(aC-c0,G)-floor(G*.5); // the same patch of ground always grows the same plant
          vec2 rnd=vec2(h1(cell+${pi * 17}.3),h1(cell.yx+${pi * 9}.7)); float r3=h1(cell+71.7+${pi}.),r4=h1(cell.yx+31.1+${pi}.); vec2 at=(cell+rnd)*Cc; float dist=distance(at,cameraPosition.xz); float ok=0.;
          vec4 sf=landS(at),nm=landN(at); float can=nm.b,n=vn2(at*.21+${pi * 5}.),n2=vn2(at*.45+${pi * 3}.+20.); float road=max(sf.r,sf.b*(1.-${p.id==='grass'||p.id==='dry'?'.95':'0.'}*smoothstep(.5,.22,nm.a*6.)*smoothstep(.55,.2,sf.r)*smoothstep(.42,.2,sf.a))); vec2 nx=nm.rg*2.-1.;
          float want=(${p.rule})*(1.-smoothstep(.22,.5,road))*(1.-smoothstep(.35,.6,sf.a))*step(dot(nx,nx),.32)*uDens;
          float edge=1.-smoothstep(uReach*.72,uReach*.98,distance(at,ctr)); vec2 rr=rut(at)*rutK(at); float crush=max(smoothstep(.02,.12,-rr.x),rr.y*.8);
          float sc=mix(${p.scale[0].toFixed(2)},${p.scale[1].toFixed(2)},r3)*smoothstep(0.,.18,want-r4)*edge*(1.-crush*.85); vec3 objectNormal=normalize(vec3(nx.x,1.2,nx.y)+vec3(position.x,0.,position.z)*.7);`)
          .replace('#include <begin_vertex>', `
          float an=r4*41.; mat2 R=mat2(cos(an),-sin(an),sin(an),cos(an)); vec3 q=position*sc; q.xz=R*q.xz; float hh=q.y; float gyy=landH(at);
          vec2 push=at+q.xz-uFocus.xz; float pd=length(push); q.xz+=push/max(pd,.1)*smoothstep(2.6,1.2,pd)*hh*.5; // the car brushes plants aside
          q.xz+=uWind*hh*.09*vec2(sin(uTime*2.1+at.x*.9+at.y*.4),cos(uTime*1.7+at.y*.8)); q.y-=crush*hh*.7;
          vec3 transformed=sc<.02?vec3(at.x,-500.,at.y):vec3(at.x,gyy-.03,at.y)+q; vS=aS*mix(1.,.62,can)*(.8+.4*r3); vT=vec3(1.+.16*(r4-.5),1.,1.+.1*(r3-.5)); vec3 vWp=transformed;`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS; varying vec3 vT; uniform float uWet; uniform vec3 uSunCol;').replace('#include <color_fragment>', 'diffuseColor.rgb*=1.75*vS*vT*mix(1.,.8,uWet);').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 vd=(vec4(normalize(-vViewPosition),0.)*viewMatrix).xyz; reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*pow(max(dot(vd,uSunDir),0.),4.)*1.1; }'); if (PHONE) { s.fragmentShader = s.fragmentShader.replace('{ vec3 vd=(vec4(normalize(-vViewPosition),0.)*viewMatrix).xyz; reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*pow(max(dot(vd,uSunDir),0.),4.)*1.1; }', ''); cornerLit(s, 'vLit+=uSunCol*pow(max(dot(rd,uSunDir),0.),4.)*1.1;', '*.8'); }
      };
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; if (PHONE) mesh.renderOrder = 1; scene.add(mesh); return { ...p, mesh, m, full: n * n, reach, cells };
    });
  }
  quality(q, far) { if (PHONE) { this.density.value = [0.8, 0.9, 1][q]; for (const it of this.items) it.reach.value = Math.min(FEW[it.id] * far * 1.4, (it.grid * it.cell) / 2); return; } this.density.value = [0.4, 0.75, 1, 1.15][q]; for (const it of this.items) it.mesh.visible = q > 0 || it.id === 'fern' || it.id === 'grass'; }
  // Phones only: which plants are in front of the camera and on ground where they can grow.
  update(camera, focus) {
    const e = camera.matrixWorld.elements, fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz) || 1, dx = fx / fl, dz = fz / fl, cx = camera.position.x, cz = camera.position.z, mx = cx + (focus.x - cx) * 0.35, mz = cz + (focus.z - cz) * 0.35, half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.max(1, camera.aspect)) + 0.12, cut = fl < 0.5 ? -1 : Math.cos(Math.min(3.1, half)), sf = this.land.surf, can = this.land.canopy;
    for (const it of this.items) {
      const c = it.cell, h = Math.floor(it.grid * 0.5), r = it.reach.value * 0.98, R = Math.min(h - 1, Math.ceil(r / c)), i0 = Math.floor(mx / c), j0 = Math.floor(mz / c), a = it.cells.array, fern = it.id === 'fern', dry = it.id === 'dry', berry = it.id === 'berry', open = it.id === 'fireweed', strip = dry || it.id === 'grass'; let k = 0;
      for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) {
        const x = (i + 0.5) * c, z = (j + 0.5) * c, px = x - mx, pz = z - mz; if (px * px + pz * pz > r * r) continue; const vx = x - cx, vz = z - cz, d = Math.sqrt(vx * vx + vz * vz); if (d > 2.5 && vx * dx + vz * dz < cut * d - 1.2) continue;
        const u = Math.round(x + HALF), v = Math.round(z + HALF); if (u < 0 || v < 0 || u >= SIZE || v >= SIZE) continue; const o = (v * SIZE + u) * 4; if (sf[o] > 175 || sf[o + 3] > 190 || (sf[o + 2] > 175 && !(strip && this.land.nrm[(v * 2 * SIZE * 2 + u * 2) * 4 + 3] < 26))) continue; const s = can[v * SIZE + u]; if ((fern && s < 40) || (berry && s < 20) || (dry && s > 175 && sf[o + 1] < 90) || (open && s > 150)) continue;
        a[k++] = i + h; a[k++] = j + h;
      }
      const n = k / 2; it.mesh.geometry.instanceCount = n; it.mesh.visible = n > 0; it.cells.clearUpdateRanges(); it.cells.addUpdateRange(0, k); it.cells.needsUpdate = true;
    }
  }
}
