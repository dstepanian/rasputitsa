import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, lerp, smooth, clamp } from '../util.js';
import { U, addShared, cheap, cornerLit } from './shared.js';
import { HALF, SIZE, PLACES, BOG, LAKE, FORD } from './map.js';
import { vn, fbm } from './terrain.js';
import { PHONE } from '../game/device.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Collects bent branch cards. Each is a little tent, so it has body from the side as well as from above.
class Cards {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  branch(o, dir, len, wid, droop, curl, seg, shade, centreY, tent = 0.34) {
    const base = this.p.length / 3, side = V(-dir.z, 0, dir.x).normalize(), pt = o.clone(), st = len / seg; let a = droop;
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, w = wid * 0.5, f = dir.clone().multiplyScalar(Math.cos(a)).setY(Math.sin(a)), up = V(-dir.x * Math.sin(a), Math.cos(a), -dir.z * Math.sin(a));
      for (const s of [-1, 0, 1]) { const q = pt.clone().addScaledVector(side, s * w).addScaledVector(up, s ? -tent * w : 0); this.p.push(q.x, q.y, q.z); this.u.push(0.5 + s * 0.5, t); const n = V(q.x, (q.y - centreY) * 0.25, q.z).normalize().multiplyScalar(0.7).add(V(0, 0.62, 0)).addScaledVector(side, s * 0.25).normalize(); this.n.push(n.x, n.y, n.z); const v = shade * lerp(0.42, 1.12, Math.min(1, t * 1.3)); this.c.push(v, v, v); }
      pt.addScaledVector(f, st); a += curl / seg;
    }
    for (let k = 0; k < seg; k++) for (const s of [0, 1]) { const a0 = base + k * 3 + s, b0 = a0 + 3; this.i.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1); }
  }
  plane(o, q, w, h, shade, c) { const b = this.p.length / 3; for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { const p = V(x * w, y * h, 0).applyQuaternion(q).add(o); this.p.push(p.x, p.y, p.z); this.u.push(x + 0.5, y); const n = p.clone().sub(c).normalize().multiplyScalar(0.75).add(V(0, 0.5, 0)).normalize(); this.n.push(n.x, n.y, n.z); const v = shade * (0.7 + 0.45 * y); this.c.push(v, v, v); } this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}
const strip = (g, tone = 1) => { const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(tone), 3)); return g; };
function trunk(h, r0, r1, seg, rows, bend = 0, vscale = 0.25) {
  const g = new THREE.CylinderGeometry(1, 1, 1, seg, rows, true), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, flare = 1 + 0.55 * Math.exp(-t * h * 1.6), r = lerp(r0, r1, t) * flare; p.setXYZ(i, p.getX(i) * r + bend * Math.sin(t * 3) * t, t * h - 0.35, p.getZ(i) * r + bend * 0.6 * Math.sin(t * 5) * t); u.setXY(i, u.getX(i) * Math.max(1, Math.round(r0 * 6)), t * h * vscale); } g.computeVertexNormals(); return strip(g);
}
function stick(a, b, r, seg = 5) { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r * 0.35, r, d.length(), seg, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); const m = a.clone().add(b).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); return strip(g, 0.75); }

function makeSpruce(seed, H, near) {
  const r = rng(seed), c = new Cards(), y0 = H * (0.07 + r() * 0.06), Rb = H * 0.125 + 0.55, n = Math.round((H - y0) / (near ? 0.47 : 1.0)), bits = [trunk(H, 0.13 + H * 0.011, 0.02, near ? 9 : 5, near ? 6 : 2, 0.05)];
  for (let i = 0; i < n; i++) {
    const t = (i + r() * 0.6) / n, y = lerp(y0, H * 0.985, t), R = Rb * Math.pow(1 - t, 0.82) * (0.78 + r() * 0.42) + 0.28, k = near ? Math.round(lerp(7, 4, t)) : Math.round(lerp(5, 4, t)), a0 = r() * 6.28, dr = lerp(-0.52, 0.55, Math.pow(t, 1.5));
    for (let q = 0; q < k; q++) { const a = a0 + ((q + (r() - 0.5) * 0.5) / k) * 6.283, L = R * (0.8 + r() * 0.35); c.branch(V(Math.cos(a) * 0.05, y + (r() - 0.5) * 0.3, Math.sin(a) * 0.05), V(Math.cos(a), 0, Math.sin(a)), L, L * (near ? 0.86 : 1.05), dr + (r() - 0.5) * 0.16, 0.34 + (1 - t) * 0.2, near ? 3 : 2, lerp(0.72, 1.08, t) * (0.88 + r() * 0.24), H * 0.35); }
  }
  c.branch(V(0, H * 0.94, 0), V(1, 0, 0), H * 0.07, 0.35, 1.5, 0, 1, 1, H * 0.4, 0); c.branch(V(0, H * 0.94, 0), V(0, 0, 1), H * 0.07, 0.35, 1.5, 0, 1, 1, H * 0.4, 0);
  if (near) for (let i = 0; i < 9; i++) { const a = r() * 6.28, y = 0.8 + r() * y0 * 1.1, L = 0.5 + r() * 1.1; bits.push(stick(V(0, y, 0), V(Math.cos(a) * L, y - 0.15 - r() * 0.3, Math.sin(a) * L), 0.022, 4)); }
  return { wood: mergeGeometries(bits), leaf: c.geo(), H, R: Rb };
}
function makePine(seed, H, near) {
  const r = rng(seed), c = new Cards(), bits = [trunk(H, 0.17 + H * 0.008, 0.05, near ? 10 : 5, near ? 7 : 3, 0.25)], n = near ? 17 : 11, q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = H * lerp(0.56, 0.98, t), a = i * 2.4 + r(), L = lerp(2.7, 0.7, t * t) * (0.7 + r() * 0.5), b = V(Math.cos(a) * L, y + L * 0.28, Math.sin(a) * L), m = V(0, H * 0.74, 0); if (near || i % 2) bits.push(stick(V(0, y, 0), b, 0.05, 4));
    for (let k = 0; k < (near ? 5 : 3); k++) { const s = near ? 1.7 + r() * 0.8 : 2.7 + r(); e.set(-1.0 + (r() - 0.5) * 1.3, a + (r() - 0.5) * 2.6, (r() - 0.5) * 0.8, 'YXZ'); q.setFromEuler(e); c.plane(V(0, y, 0).lerp(b, 0.45 + r() * 0.55).add(V((r() - 0.5) * 0.8, (r() - 0.6) * 0.6, (r() - 0.5) * 0.8)), q, s, s, 0.72 + r() * 0.5, m); }
  }
  return { wood: mergeGeometries(bits), leaf: c.geo(), H, R: 2.6 };
}
function makeBirch(seed, H, near) {
  const r = rng(seed), c = new Cards(), bits = [trunk(H, 0.1 + H * 0.007, 0.03, near ? 9 : 5, near ? 7 : 3, 0.3, 0.3)], n = near ? 24 : 13, q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = H * lerp(0.3, 0.97, t), a = i * 2.4 + r(), L = 2.3 * Math.sin(Math.PI * (0.22 + t * 0.72)) * (0.7 + r() * 0.5) + 0.3, b = V(Math.cos(a) * L, y + L * 0.75, Math.sin(a) * L), m = V(0, H * 0.62, 0); if (near || i % 2) bits.push(stick(V(0, y, 0), b, 0.03, 4));
    for (let k = 0; k < (near ? 5 : 3); k++) { const s = near ? 1.35 + r() * 0.7 : 2.2 + r() * 0.9; e.set(Math.PI + (r() - 0.5) * 1.5, r() * 6.28, (r() - 0.5) * 0.9, 'YXZ'); q.setFromEuler(e); c.plane(V(0, y, 0).lerp(b, 0.35 + r() * 0.65).add(V((r() - 0.5) * 0.9, s * 0.45, (r() - 0.5) * 0.9)), q, s, s, 0.72 + r() * 0.5, m); }
  }
  return { wood: mergeGeometries(bits), leaf: c.geo(), H, R: 2.4 };
}
function makeSnag(seed, H, near) { const r = rng(seed), bits = [trunk(H, 0.13, 0.05, near ? 8 : 5, near ? 6 : 2, 0.22)]; for (let i = 0; i < (near ? 14 : 6); i++) { const a = r() * 6.28, y = H * (0.25 + 0.72 * r()), L = 0.4 + r() * 1.2; bits.push(stick(V(0, y, 0), V(Math.cos(a) * L, y + (r() - 0.35) * 0.7, Math.sin(a) * L), 0.03, 4)); } return { wood: mergeGeometries(bits), leaf: null, H, R: 0.6 }; }

const KINDS = [
  { make: makeSpruce, seed: 11, H: 21, tex: 'spruce', bark: 'barkSpruce', r: 0.34 }, { make: makeSpruce, seed: 23, H: 16.5, tex: 'spruce2', bark: 'barkSpruce', r: 0.29 }, { make: makeSpruce, seed: 37, H: 12, tex: 'spruce', bark: 'barkSpruce', r: 0.23 },
  { make: makePine, seed: 5, H: 22, tex: 'pine', bark: 'barkPine', r: 0.33 }, { make: makePine, seed: 8, H: 17, tex: 'pine', bark: 'barkPine', r: 0.29 },
  { make: makeBirch, seed: 3, H: 14, tex: 'birch', bark: 'barkBirch', r: 0.2 }, { make: makeBirch, seed: 14, H: 10.5, tex: 'birch', bark: 'barkBirch', r: 0.17 },
  { make: makeSnag, seed: 2, H: 6.5, bark: 'barkSpruce', r: 0.15 },
];
const CELL = 64, NC = SIZE / CELL;

export class Forest {
  constructor(scene, terrain, tex, renderer) {
    this.t = terrain; this.scene = scene; this.near = 46; this.mid = 135; this.far = 900; this.kinds = KINDS; this.place();
    const sway = (s, k) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 wp0=instanceMatrix[3].xyz; float hh=max(0.,position.y); float ph=wp0.x*.13+wp0.z*.17; transformed.xz+=uWind*hh*hh*.00022*vec2(sin(uTime*1.1+ph),cos(uTime*.9+ph*1.3)); ${k ? 'float tw=length(position.xz); transformed.y+=uWind*.028*tw*sin(uTime*2.7+position.x*2.1+position.z*1.7+ph);' : ''} }`); };
    const leafMat = (map) => { const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide }); m.alphaToCoverage = !PHONE; m.customProgramCacheKey = () => 'leaf'; m.onBeforeCompile = PHONE ? (s) => { addShared(s, ['uTime', 'uWind', 'uWet', 'uPeek']); sway(s, 1); cornerLit(s, 'vLit+=uSunCol*pow(max(dot(rd,uSunDir),0.),3.)*1.5*vec3(1.15,1.1,.6); { float z=-mvPosition.z,q=length(mvPosition.xy)/max(z,.01); vGone=max(smoothstep(uPeek*.96,uPeek*.72,z)*smoothstep(.52,.26,q),smoothstep(2.2,1.,z)*step(.01,uPeek)); }'); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uPeek; varying float vGone;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet; varying float vGone;').replace('#include <map_fragment>', 'if(vGone>.002&&vGone>fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))) discard;\n#include <map_fragment>').replace('#include <normal_fragment_begin>', '').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=1.55*mix(1.,.8,uWet);'); } : (s) => { addShared(s, ['uTime', 'uWind', 'uWet', 'uSunCol', 'uPeek']); sway(s, 1); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet,uPeek; uniform vec3 uSunCol;').replace('#include <map_fragment>', `{ float z=vViewPosition.z,q=length(vViewPosition.xy)/max(z,.01),gone=max(smoothstep(uPeek*.96,uPeek*.72,z)*smoothstep(.52,.26,q),smoothstep(2.2,1.,z)*step(.01,uPeek)); if(gone>fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))+.001) discard; }\n#include <map_fragment>`).replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=1.55*mix(1.,.8,uWet);').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 vd=(vec4(normalize(-vViewPosition),0.)*viewMatrix).xyz; float b=pow(max(dot(vd,uSunDir),0.),3.); reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*b*1.5*vec3(1.15,1.1,.6); }`); }; return m; };
    const woodMat = (b) => { if (PHONE) return cheap(new THREE.MeshStandardMaterial({ map: b.map, vertexColors: true }), 'wood', (s) => { sway(s, 0); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(1.,.6,uWet);'); }, ['uTime', 'uWind', 'uWet']); const m = new THREE.MeshStandardMaterial({ map: b.map, normalMap: b.normalMap, vertexColors: true, roughness: 0.95, envMapIntensity: 0.6 }); m.customProgramCacheKey = () => 'wood'; m.onBeforeCompile = (s) => { addShared(s, ['uTime', 'uWind', 'uWet']); sway(s, 0); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(1.,.6,uWet);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.95,.55,uWet);'); }; return m; };
    const lm = {}, wm = {}, count = this.count; this.sets = KINDS.map((k, i) => { const lod = (near) => { const g = k.make(k.seed, k.H, near), cap = near ? 700 : 2600, mk = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (PHONE) { m.onBeforeShadow = () => { m.userData.n = m.count; m.count = m.userData.lod.sn; }; m.onAfterShadow = () => { m.count = m.userData.n; }; } scene.add(m); return m; }; k.R = g.R; const set = { cap, n: 0, sn: 0, geo: g, wood: mk(g.wood, (wm[k.bark] ??= woodMat(tex[k.bark]))), leaf: g.leaf && mk(g.leaf, (lm[k.tex] ??= leafMat(tex[k.tex]))) }; set.wood.userData.lod = set; if (set.leaf) set.leaf.userData.lod = set; return set; }; return { a: lod(true), b: lod(false) }; });
    this.impostors(renderer, tex, scene, count); this.fr = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.sph = new THREE.Sphere();
  }

  // --- Where trees grow ---
  place() {
    const t = this.t, r = rng(77), st = 4.5, X = [], cells = Array.from({ length: NC * NC }, () => []); this.cells = cells;
    const add = (x, z, k, s, solid) => { const y = t.height(x, z) - 0.08, i = X.length; X.push({ x, y, z, k, s, rot: r() * 6.283, r: KINDS[k].r * s, solid, h: KINDS[k].H * s, tone: 0.82 + r() * 0.36 }); cells[clamp(Math.floor((z + HALF) / CELL), 0, NC - 1) * NC + clamp(Math.floor((x + HALF) / CELL), 0, NC - 1)].push(i); };
    for (let j = 0; j < SIZE / st; j++) for (let i = 0; i < SIZE / st; i++) {
      const x = (i + 0.15 + r() * 0.7) * st - HALF, z = (j + 0.15 + r() * 0.7) * st - HALF, q = r(), pick = r(), size = r(), lat = Math.abs(t.latAt(x, z)), rd = t.river(x, z); if (Math.abs(x) > 509 || Math.abs(z) > 509) continue;
      if (lat < 4.4 || rd < 12.5 || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 4 || Math.hypot(x - FORD.x, z - FORD.z) < 19) continue;
      let d = 0.62 * smooth(0.3, 0.55, fbm(x * 0.011 + 90, z * 0.011, 3)) + 0.1, wetland = Math.hypot((x - BOG.x) / BOG.rx, (z - BOG.z) / BOG.rz) < 1.03;
      for (const p of PLACES) if (p.pad) { const h = Math.hypot(x - p.x, z - p.z), R = p.id === 'village' ? 78 : p.pad * 1.12; if (h < R) d = p.id === 'village' && h > 50 ? 0.03 : 0; else if (h < R + 14) d *= 0.6; }
      if (wetland) { if (q < 0.075) add(x, z, pick < 0.6 ? 7 : 2, pick < 0.6 ? 0.6 + size * 0.7 : 0.3 + size * 0.25, pick < 0.6); continue; }
      const sl = t.slope(x, z); if (sl > 0.85) continue; d *= smooth(0.9, 0.5, sl); const y = t.height(x, z), high = smooth(70, 115, y);
      if (lat < 9) d = Math.max(d, 0.3); if (q > d) { if (q < d + 0.075 && lat > 5) add(x, z, size < 0.5 ? 2 : 1, 0.1 + size * 0.16, false); continue; } // young spruces fill the gaps
      const dry = vn(x * 0.016 + 200, z * 0.016), leafy = vn(x * 0.02 + 30, z * 0.02 + 70) + smooth(40, 14, rd) * 0.3; let k;
      if (pick < 0.03) k = 7; else if (leafy > 0.7 && pick < 0.62) k = pick < 0.35 ? 5 : 6; else if (dry + high * 0.25 > 0.62 && pick < 0.7) k = pick < 0.4 ? 3 : 4; else k = pick < 0.45 ? 0 : pick < 0.8 ? 1 : 2;
      add(x, z, k, (k === 7 ? 0.8 : 0.78) + size * 0.42 - high * 0.22, true);
    }
    this.list = X; this.count = X.length; const cp = t.canopy, f = new Float32Array(SIZE * SIZE);
    for (const o of X) { if (o.k === 7) continue; const R = (o.k < 3 ? 3.4 : 3.8) * o.s + 0.8, w = o.k < 3 ? 0.85 : 0.5, ci = Math.round(o.x + HALF), cj = Math.round(o.z + HALF), q = Math.ceil(R); for (let b = -q; b <= q; b++) for (let a = -q; a <= q; a++) { const i = ci + a, j = cj + b; if (i < 0 || j < 0 || i >= SIZE || j >= SIZE) continue; const d = Math.hypot(a, b) / R; if (d < 1) f[j * SIZE + i] += w * (1 - d * d); } }
    for (let i = 0; i < f.length; i++) cp[i] = 255 * (1 - Math.exp(-f[i] * 1.1));
  }
  // Trunks close to a point, for bumping into and for the winch.
  around(x, z, R, out = []) { out.length = 0; const a = clamp(Math.floor((x - R + HALF) / CELL), 0, NC - 1), b = clamp(Math.floor((x + R + HALF) / CELL), 0, NC - 1), c = clamp(Math.floor((z - R + HALF) / CELL), 0, NC - 1), d = clamp(Math.floor((z + R + HALF) / CELL), 0, NC - 1); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) for (const k of this.cells[j * NC + i]) { const o = this.list[k]; if (o.solid && !o.gone && (o.x - x) ** 2 + (o.z - z) ** 2 < R * R) out.push(o); } return out; }
  clear(x, z, R) { this.fresh = false; for (const o of this.around(x, z, R)) o.gone = true; for (const o of this.list) if (!o.solid && (o.x - x) ** 2 + (o.z - z) ** 2 < R * R) o.gone = true; }

  // Distant trees are photographs of the near ones, taken once at the start.
  impostors(renderer, tex, scene, count) {
    const W = 192, Hh = 512, rt = new THREE.WebGLRenderTarget(W * KINDS.length, Hh, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, type: PHONE ? THREE.UnsignedByteType : THREE.HalfFloatType }), s = new THREE.Scene(), old = renderer.getRenderTarget(), oc = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(); rt.texture.anisotropy = 4; if (PHONE) rt.texture.internalFormat = 'SRGB8_ALPHA8';
    renderer.setRenderTarget(rt); renderer.setClearColor(0x0a0f08, 0); renderer.clear(); rt.scissorTest = true; this.sets.forEach((set, i) => {
      const k = KINDS[i], g = set.a.geo, sq = (map, cut) => { const m = new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: cut, fog: false, toneMapped: false }); return m; }, grp = new THREE.Group(), a = new THREE.Mesh(g.wood, sq(tex[k.bark].map, 0)); grp.add(a); if (g.leaf) grp.add(new THREE.Mesh(g.leaf, sq(tex[k.tex], 0.4))); s.add(grp);
      const w = (k.half = Math.max(1.2, g.R * 1.18)), cam = new THREE.OrthographicCamera(-w, w, k.H * 1.01, -0.3, 0.1, 60); cam.position.set(0, 0, 30); rt.viewport.set(i * W, 0, W, Hh); rt.scissor.set(i * W, 0, W, Hh); renderer.setRenderTarget(rt); renderer.render(s, cam); s.remove(grp);
    });
    renderer.setRenderTarget(old); renderer.setClearColor(oc, oa);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.fA = new Float32Array(count * 4); this.fB = new Float32Array(count * 4); this.aA = new THREE.InstancedBufferAttribute(this.fA, 4).setUsage(THREE.DynamicDrawUsage); this.aB = new THREE.InstancedBufferAttribute(this.fB, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.aA); g.setAttribute('aQ', this.aB);
    const m = new THREE.MeshLambertMaterial({ map: rt.texture, side: THREE.DoubleSide, alphaTest: 0.4 }); m.customProgramCacheKey = () => 'far'; m.onBeforeCompile = (sh) => { addShared(sh, ['uWet', 'uSunCol']);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP,aQ; varying vec2 vU; varying float vH,vTone;').replace('#include <beginnormal_vertex>', 'vec2 tc=normalize(cameraPosition.xz-aP.xz); vec3 objectNormal=normalize(vec3(tc.x,.85,tc.y)+vec3(tc.y,0.,-tc.x)*position.x*.7);').replace('#include <begin_vertex>', `vec3 transformed=aP.xyz+vec3(tc.y,0.,-tc.x)*position.x*aQ.x+vec3(0.,position.y*aQ.y,0.); vU=vec2((aQ.z+.5+position.x*.485*aQ.w)/${KINDS.length}.,position.y); vH=position.y; vTone=aP.w;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU; varying float vH,vTone; uniform float uWet;').replace('#include <map_fragment>', 'vec4 mc=texture2D(map,vU,-.6); diffuseColor.a=mc.a*1.5; diffuseColor.rgb=mc.rgb*1.6*vTone*mix(.55,1.,vH)*mix(1.,.8,uWet);').replace('#include <normal_fragment_begin>', PHONE ? '' : 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); if (PHONE) cornerLit(sh); };
    this.farMesh = new THREE.Mesh(g, m); this.farMesh.frustumCulled = false; this.farMesh.receiveShadow = false; if (PHONE) this.farMesh.renderOrder = 3; scene.add(this.farMesh); this.atlas = rt.texture;
  }

  // Phones only: does the shadow of a tree fall into the shadow picture? Those trees stand first in the list, the rest are not drawn there.
  shade(f) {
    const d = U.uSunDir.value, h = Math.hypot(d.x, d.z) || 1, rx = -d.z / h, rz = d.x / h, ux = d.y * rz, uy = d.z * rx - d.x * rz, uz = -d.y * rx, k = Math.sign(uy) || 1, s = this.span + 3; // right and up of the sun's own view
    return (o) => { const a = o.x - f.x, b = o.y - f.y, c = o.z - f.z; if (Math.abs(a * rx + c * rz) > s) return false; const v = (a * ux + b * uy + c * uz) * k; return v < s && v + o.h * uy * k > -s; };
  }

  // Sort the trees into close, middle and distant for this frame.
  update(camera, focus) {
    this.by = camera; this.fresh = true; const fr = this.fr.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), cx = camera.position.x, cz = camera.position.z, { list, sph, fA, fB } = this, nr = this.near, md = this.mid, fr2 = this.far; let nf = 0; for (const s of this.sets) s.a.n = s.b.n = s.a.sn = s.b.sn = 0; const sh = PHONE && this.shade(focus);
    for (let cj = 0; cj < NC; cj++) for (let ci = 0; ci < NC; ci++) {
      const x0 = ci * CELL - HALF, z0 = cj * CELL - HALF, dx = Math.max(x0 - cx, 0, cx - x0 - CELL), dz = Math.max(z0 - cz, 0, cz - z0 - CELL), dc = Math.hypot(dx, dz); if (dc > fr2) continue; const c = this.cells[cj * NC + ci]; if (!c.length) continue;
      sph.center.set(x0 + 32, list[c[0]].y + 12, z0 + 32); sph.radius = 62; const seen = fr.intersectsSphere(sph); if (!seen && dc > 30) continue;
      for (const id of c) {
        const o = list[id]; if (o.gone) continue; const d = Math.hypot(o.x - cx, o.z - cz), h = o.h; let lod = d < nr ? 0 : d < md ? 1 : 2; if (d > 26) { sph.center.set(o.x, o.y + h * 0.5, o.z); sph.radius = h * 0.62 + (d < 60 ? 9 : 0); if (!fr.intersectsSphere(sph)) continue; }
        if (lod < 2) { let L = lod ? this.sets[o.k].b : this.sets[o.k].a; if (!o.solid) L = this.sets[o.k].b; if (L.n < L.cap) { const m = L.wood.instanceMatrix.array; let i = L.n++ * 16; if (sh && sh(o)) { const q = L.sn++ * 16; if (q !== i) { m.copyWithin(i, q, q + 16); i = q; } } const c0 = Math.cos(o.rot) * o.s, s0 = Math.sin(o.rot) * o.s; m[i] = c0; m[i + 1] = 0; m[i + 2] = -s0; m[i + 3] = 0; m[i + 4] = 0; m[i + 5] = o.s; m[i + 6] = 0; m[i + 7] = 0; m[i + 8] = s0; m[i + 9] = 0; m[i + 10] = c0; m[i + 11] = 0; m[i + 12] = o.x; m[i + 13] = o.y; m[i + 14] = o.z; m[i + 15] = 1; continue; } }
        const i = nf++ * 4; fA[i] = o.x; fA[i + 1] = o.y; fA[i + 2] = o.z; fA[i + 3] = o.tone; fB[i] = KINDS[o.k].half * o.s; fB[i + 1] = h; fB[i + 2] = o.k; fB[i + 3] = id & 1 ? 1 : -1;
      }
    }
    for (const s of this.sets) for (const L of [s.a, s.b]) { for (const m of [L.wood, L.leaf]) if (m) { m.count = L.n; m.visible = L.n > 0; if (L.n) { if (m === L.leaf) m.instanceMatrix.array.set(L.wood.instanceMatrix.array.subarray(0, L.n * 16)); m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, L.n * 16); m.instanceMatrix.needsUpdate = true; } } }
    this.farMesh.geometry.instanceCount = nf; for (const a of [this.aA, this.aB]) { a.clearUpdateRanges(); a.addUpdateRange(0, nf * 4); a.needsUpdate = true; }
  }
}
