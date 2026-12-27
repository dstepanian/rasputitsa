import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { muddy } from './mud.js';
// Lighter vehicles for phones. The same bodies are built as on a computer; here corners closer together than a cell are joined, parts that never move
// are welded into one piece per paint, and one coarse shell throws the shadow. Seen from behind the car the cells are about one pixel wide.
const NEAR = { out: 0.005, in: 0.004 }, FAR = { out: 0.012, in: 0.03 }, M = new THREE.Matrix4(), N = new THREE.Matrix3(), V = new THREE.Vector3();

// Which cell every corner falls into, by a small hash table.
function cells(p, n, size) {
  let cap = 1024; while (cap < n * 2) cap *= 2; const key = new Int32Array(cap * 3), id = new Int32Array(cap).fill(-1), of = new Int32Array(n), k = 1 / size; let count = 0;
  for (let i = 0; i < n; i++) { const x = Math.floor(p[i * 3] * k + 0.5), y = Math.floor(p[i * 3 + 1] * k + 0.5), z = Math.floor(p[i * 3 + 2] * k + 0.5); let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (cap - 1); while (id[h] >= 0 && (key[h * 3] !== x || key[h * 3 + 1] !== y || key[h * 3 + 2] !== z)) h = (h + 1) & (cap - 1); if (id[h] < 0) { id[h] = count++; key[h * 3] = x; key[h * 3 + 1] = y; key[h * 3 + 2] = z; } of[i] = id[h]; }
  return { of, count };
}
// The separate points of a surface, and which of them lie on a rim. Kept, because every car is thinned out twice.
const kept = new WeakMap();
function weld(p, n) {
  if (kept.has(p)) return kept.get(p); const { of: pt, count: pts } = cells(p, n, 0.0012), rim = new Uint8Array(pts), at = new Float32Array(pts * 3); for (let i = 0; i < n; i++) { const q = pt[i] * 3; at[q] = p[i * 3]; at[q + 1] = p[i * 3 + 1]; at[q + 2] = p[i * 3 + 2]; } let cap = 1024; while (cap < n * 1.4) cap *= 2;
  const ka = new Int32Array(cap).fill(-1), kb = new Int32Array(cap), uses = new Uint8Array(cap);
  for (let i = 0; i < n; i++) { const j = i % 3 === 2 ? i - 2 : i + 1, a = Math.min(pt[i], pt[j]), b = Math.max(pt[i], pt[j]); if (a === b) continue; let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) & (cap - 1); while (ka[h] >= 0 && (ka[h] !== a || kb[h] !== b)) h = (h + 1) & (cap - 1); ka[h] = a; kb[h] = b; if (uses[h] < 3) uses[h]++; }
  for (let h = 0; h < cap; h++) if (ka[h] >= 0 && uses[h] !== 2) rim[ka[h]] = rim[kb[h]] = 1; // a side that belongs to one triangle only is the rim of something
  const r = { pt, pts, rim, at }; kept.set(p, r); return r;
}
// Smooth panels take cells four times and twice as wide; edges, seams, holes and changes of paint keep the small ones.
function smart(p, nr, col, n, size) {
  const { pt, pts, rim, at } = weld(p, n), of = new Int32Array(n).fill(-1); let base = 0;
  for (const [k, flat] of [[4, 0.985], [2, 0.96], [1, -1], [0.36, -2]]) { /* the last one is for bars, wires and narrow strips */
    const { of: cp, count } = cells(at, pts, size * k), c = new Int32Array(n), ok = new Uint8Array(count).fill(1); for (let i = 0; i < n; i++) c[i] = cp[pt[i]];
    if (flat > -2) { const a = new Float32Array(count * 3), first = new Int32Array(count).fill(-1), num = new Uint16Array(count); for (let i = 0; i < n; i++) { const q = c[i]; num[q]++; a[q * 3] += nr[i * 3]; a[q * 3 + 1] += nr[i * 3 + 1]; a[q * 3 + 2] += nr[i * 3 + 2]; if (rim[pt[i]]) ok[q] = 0; if (first[q] < 0) first[q] = i; else if (col) { const f = first[q] * 3; if (Math.abs(col[f] - col[i * 3]) + Math.abs(col[f + 1] - col[i * 3 + 1]) + Math.abs(col[f + 2] - col[i * 3 + 2]) > 0.02) ok[q] = 0; } }
      for (let q = 0; q < count; q++) { const l = Math.hypot(a[q * 3], a[q * 3 + 1], a[q * 3 + 2]) || 1; if (l < num[q] * 0.45) ok[q] = 0; a[q * 3] /= l; a[q * 3 + 1] /= l; a[q * 3 + 2] /= l; } for (let i = 0; i < n; i++) { const q = c[i]; if (ok[q] && nr[i * 3] * a[q * 3] + nr[i * 3 + 1] * a[q * 3 + 1] + nr[i * 3 + 2] * a[q * 3 + 2] < flat) ok[q] = 0; } }
    for (let i = 0; i < n; i++) if (of[i] < 0 && ok[c[i]]) of[i] = base + c[i]; base += count;
  }
  return { of, count: base };
}
// A lighter copy. `inset` pulls the surface inwards, for shells that only throw a shadow.
export function simplify(geo, size, inset = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array, nr = g.attributes.normal.array, col = g.attributes.color?.array, uv = g.attributes.uv?.array, n = g.attributes.position.count, { of, count } = uv || inset ? cells(p, n, size) : smart(p, nr, col, n, size), mid = new Float32Array(count * 3), num = new Uint16Array(count), best = new Float32Array(count).fill(1e9), rep = new Float32Array(count * 3), avg = inset ? new Float32Array(count * 3) : null;
  for (let i = 0; i < n; i++) { const c = of[i]; num[c]++; for (let q = 0; q < 3; q++) { mid[c * 3 + q] += p[i * 3 + q]; if (avg) avg[c * 3 + q] += nr[i * 3 + q]; } }
  for (let i = 0; i < n; i++) { const c = of[i], m = 1 / num[c], x = p[i * 3] - mid[c * 3] * m, y = p[i * 3 + 1] - mid[c * 3 + 1] * m, z = p[i * 3 + 2] - mid[c * 3 + 2] * m, d = x * x + y * y + z * z; if (d < best[c]) { best[c] = d; rep[c * 3] = p[i * 3]; rep[c * 3 + 1] = p[i * 3 + 1]; rep[c * 3 + 2] = p[i * 3 + 2]; } }
  if (avg) for (let c = 0; c < count; c++) { const l = Math.hypot(avg[c * 3], avg[c * 3 + 1], avg[c * 3 + 2]) / num[c]; if (l > 0.3) for (let q = 0; q < 3; q++) rep[c * 3 + q] -= (avg[c * 3 + q] / num[c] / l) * inset; }
  // Corners that came out the same become one, so the graphics chip works on each only once.
  let cap = 1024; while (cap < n * 2) cap *= 2; const slot = new Int32Array(cap).fill(-1), P = [], Nn = [], C = [], T = [], K = [], ix = [];
  const corner = (i) => {
    const c = of[i], a = avg ? 0 : Math.round(nr[i * 3] * 24), b = avg ? 0 : Math.round(nr[i * 3 + 1] * 24), d = avg ? 0 : Math.round(nr[i * 3 + 2] * 24), r = col && !avg ? Math.round(Math.min(1, col[i * 3]) * 255) : 0, e = col && !avg ? Math.round(Math.min(1, col[i * 3 + 1]) * 255) : 0, f = col && !avg ? Math.round(Math.min(1, col[i * 3 + 2]) * 255) : 0, k1 = c, k2 = (a + 32) | ((b + 32) << 6) | ((d + 32) << 12), k3 = uv ? i : r | (e << 8) | (f << 16);
    let h = (Math.imul(k1, 73856093) ^ Math.imul(k2, 19349663) ^ Math.imul(k3, 83492791)) & (cap - 1); for (;;) { const s = slot[h]; if (s < 0) break; if (K[s * 3] === k1 && K[s * 3 + 1] === k2 && K[s * 3 + 2] === k3) return s; h = (h + 1) & (cap - 1); }
    const s = (slot[h] = K.length / 3); K.push(k1, k2, k3); P.push(rep[c * 3], rep[c * 3 + 1], rep[c * 3 + 2]); if (!avg) { Nn.push(Math.round(nr[i * 3] * 127), Math.round(nr[i * 3 + 1] * 127), Math.round(nr[i * 3 + 2] * 127), 0); if (col) C.push(r, e, f, 255); if (uv) T.push(uv[i * 2], uv[i * 2 + 1]); } return s;
  };
  for (let i = 0; i < n; i += 3) { const a = of[i], b = of[i + 1], c = of[i + 2]; if (a !== b && b !== c && a !== c) ix.push(corner(i), corner(i + 1), corner(i + 2)); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); if (!avg) { out.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(Nn), 4, true)); if (col) out.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(C), 4, true)); if (uv) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T), 2)); }
  out.setIndex(P.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(ix), 1) : new THREE.BufferAttribute(new Uint16Array(ix), 1)); out.computeBoundingSphere(); return out;
}

// Far fewer triangles for the same outline; paint and light edges count too. The library must be ready (main.js waits for it).
export const ready = MeshoptSimplifier.ready;
function thin(g, count) {
  const n = g.attributes.position.count, ix = new Uint32Array(g.index.array); if (ix.length <= count * 3) return g; const nr = g.attributes.normal, c = g.attributes.color, k = g.attributes.aK, at = new Float32Array(n * 7); for (let i = 0; i < n; i++) { at[i * 7] = nr.getX(i); at[i * 7 + 1] = nr.getY(i); at[i * 7 + 2] = nr.getZ(i); at[i * 7 + 3] = c.getX(i); at[i * 7 + 4] = c.getY(i); at[i * 7 + 5] = c.getZ(i); at[i * 7 + 6] = k.getZ(i); }
  const [out] = MeshoptSimplifier.simplifyWithAttributes(ix, g.attributes.position.array, 3, at, 7, [0.7, 0.7, 0.7, 0.8, 0.8, 0.8, 1], null, count * 3, 0.05, ['Prune']), slot = new Int32Array(n).fill(-1); let m = 0; for (const i of out) if (slot[i] < 0) slot[i] = m++;
  const r = new THREE.BufferGeometry(); for (const q of ['position', 'normal', 'color', 'aK']) { const a = g.attributes[q], b = new a.array.constructor(m * a.itemSize); for (let i = 0; i < n; i++) if (slot[i] >= 0) for (let e = 0; e < a.itemSize; e++) b[slot[i] * a.itemSize + e] = a.array[i * a.itemSize + e]; r.setAttribute(q, new THREE.BufferAttribute(b, a.itemSize, a.normalized)); }
  r.setIndex(m > 65535 ? new THREE.BufferAttribute(out.map((i) => slot[i]), 1) : new THREE.BufferAttribute(Uint16Array.from(out, (i) => slot[i]), 1)); r.computeBoundingSphere(); return r;
}
// Seen from outside, everything that moves together and has plain paint becomes one piece with one material: how rough, how metallic and how muddy is kept in every corner.
function pack(car, lod, poses, owner, parked, rest) {
  const groups = new Map(), hide = rest.filter((m) => m.frustumCulled && !m.isSkinnedMesh), arms = rest.filter((m) => !hide.includes(m)), R = new THREE.Matrix4(); let all = 0; if (!parked) car.arms = (on) => { for (const m of arms) m.layers.mask = on ? 1 : 0; };
  for (const [m, , far] of lod) {
    const t = m.material, c = far.attributes.color, key = /mud|wetglass/.test(t.customProgramCacheKey?.()) ? (/wheel/.test(t.customProgramCacheKey()) ? 1 : 0.5) : 0, size = far.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis(); if (!key && !t.isMeshBasicMaterial && size < (t.map && !t.emissiveMap ? 0.1 : 0.16)) { hide.push(m); continue; } /* needles, knobs and dials cannot be seen from there */ if (t.transparent || t.isMeshBasicMaterial || t.map || t.emissiveMap || !t.vertexColors || !c || (t.emissive && t.emissive.getHex() && t.emissiveIntensity !== undefined)) continue;
    const who = owner.get(m) ?? '', at = poses?.get(m); let id = null; for (const [k, g] of groups) if (g.who === who && g.still === !!m.userData.still && (g.still || (at && g.at.every((a, i) => { R.copy(a).invert().multiply(at[i]); return i === 0 ? ((g.rel0 = R.clone()), true) : R.elements.every((e, q) => Math.abs(e - g.rel0.elements[q]) < 2e-4); })))) { id = k; break; }
    if (id === null) groups.set((id = groups.size), { who, still: !!m.userData.still, at, first: m, list: [] }); const g = far.clone(), n = g.attributes.position.count, a = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = Math.min(1, t.roughness) * 255; a[i * 4 + 1] = Math.min(1, t.metalness) * 255; a[i * 4 + 2] = key * 255; } g.setAttribute('aK', new THREE.BufferAttribute(a, 4, true)); if (g.attributes.uv) g.deleteAttribute('uv');
    const G = groups.get(id); if (G.first !== m) g.applyMatrix4(R.copy(G.first.matrixWorld).invert().multiply(m.matrixWorld)); G.list.push([m, g]); all += g.index.count / 3;
  }
  const one = muddy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide }), car.mud, 'one'), swap = [], goal = parked ? 9000 : 28000;
  for (const { first, list } of groups.values()) { const g = list.length > 1 ? mergeGeometries(list.map((q) => q[1])) : list[0][1]; if (!g) continue; const lite = thin(g, Math.max(60, Math.round((g.index.count / 3) * Math.min(1, goal / all)))); swap.push([first, first.geometry, first.material, lite, first.receiveShadow, list.some(([m]) => m.castShadow), first.castShadow]); for (const [m] of list) if (m !== first) hide.push(m); }
  return (far) => { for (const [m, g, t, lite, , cast, cast0] of swap) { m.geometry = far ? lite : g; m.material = far ? one : t; m.castShadow = far ? cast : cast0; } for (const m of hide) m.layers.mask = far ? 0 : 1; };
}
// `parked`: a car that only stands by the road, always seen from outside, without hands on the wheel.
export function lighten(car, parked = false) {
  const root = car.root, meshes = [], own = new Set(), hold = (o) => o?.traverse?.((q) => own.add(q)); hold(car.driver); hold(car.passenger); hold(car.kit?.snorkel); hold(car.kit?.fog); hold(car.winch?.hook); root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
  root.traverse((o) => { if (o.isMesh) meshes.push(o); }); const spots = () => meshes.map((o) => { M.copy(inv).multiply(o.matrixWorld); return M.elements.map((e) => Math.round(e * 1e4)).join(); });
  // Move everything that can move and see which parts did.
  const fake = (k) => ({ pos: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(0, k * 3, 0), v: k * 18, rpm: 800 + k * 3000, fuel: 1 - k * 0.7, odo: k * 137, steerIn: k * 0.4, rope: null, upgrades: {}, wheels: [0, 1, 2, 3].map((i) => ({ steer: i < 2 ? k * 0.4 : 0, rot: k * 2, c: k * (i % 2 ? 0.1 : 0.07), n: 1 })) });
  const at = car.obj.position.clone(), turn = car.obj.quaternion.clone(), moved = new Set(), poses = new Map(), owner = new Map(); [car.driver, car.passenger, car.kit?.snorkel, car.kit?.fog, car.winch?.hook].forEach((o, i) => o?.traverse?.((q) => owner.set(q, 'own' + i))); if (!parked) { car.update(fake(0), 0.1, 0); root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert(); const a = spots(), keepPose = () => meshes.forEach((o) => { if (!poses.has(o)) poses.set(o, []); poses.get(o).push(new THREE.Matrix4().copy(inv).multiply(o.matrixWorld)); }); keepPose(); for (const k of [1, 0.6, -0.5]) { car.update(fake(k), 0.1, 1); root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert(); keepPose(); spots().forEach((s, i) => { if (s !== a[i]) moved.add(meshes[i]); }); } for (let i = 0; i < 40; i++) car.update(fake(0), 0.1, 0); car.obj.position.copy(at); car.obj.quaternion.copy(turn); root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert(); }
  const still = new Map(), shell = [], lod = [], rest = [], cache = new Map(), outside = (o) => !!o.material.customProgramCacheKey && /mud/.test(o.material.customProgramCacheKey());
  for (const o of meshes) {
    const g = o.geometry, soft = !o.frustumCulled, moves = moved.has(o); if (o.castShadow && !own.has(o) && !moves && !soft && outside(o)) { const s = new THREE.BufferGeometry(); s.setAttribute('position', g.attributes.position.clone()); s.setAttribute('normal', g.attributes.normal.clone()); if (g.index) s.setIndex(g.index); const u = s.index ? s.toNonIndexed() : s; u.applyMatrix4(M.copy(inv).multiply(o.matrixWorld)); shell.push(u); }
    if (soft || o.userData.noShadow || own.has(o) || moves) { // stays a piece of its own
      if (soft && parked) o.visible = false; if (soft || o.userData.noShadow || !g.attributes.normal) { o.castShadow = false; if (soft || !g.attributes.normal || (g.computeBoundingSphere(), g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() < 0.16)) rest.push(o); continue; } const out = outside(o); if (!cache.has(g)) cache.set(g, { near: simplify(g, out ? NEAR.out : NEAR.in), far: simplify(g, out ? FAR.out : FAR.in), count: (g.index ?? g.attributes.position).count }); const c = cache.get(g); o.castShadow = moves && o.castShadow && out && c.count > 5000; lod.push([o, c.near, c.far]); continue; }
    const key = o.material.uuid + Object.keys(g.attributes).sort().join() + o.receiveShadow + o.renderOrder; if (!still.has(key)) still.set(key, { list: [], o, out: outside(o) }); const u = g.index ? g.toNonIndexed() : g.clone(); u.applyMatrix4(M.copy(inv).multiply(o.matrixWorld)); still.get(key).list.push(u); o.userData.gone = true;
  }
  for (const o of meshes) if (o.userData.gone) { o.removeFromParent(); }
  for (const { list, o, out } of still.values()) { const g = list.length > 1 ? mergeGeometries(list) : list[0], m = new THREE.Mesh(g, o.material); m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.matrixAutoUpdate = false; m.userData.still = true; root.add(m); lod.push([m, parked ? null : simplify(g, out ? NEAR.out : NEAR.in), simplify(g, out ? FAR.out : FAR.in)]); }
  if (shell.length) { const g = simplify(mergeGeometries(shell), 0.085, 0.04), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })); m.castShadow = true; m.matrixAutoUpdate = false; m.onBeforeRender = () => { g.setDrawRange(0, 0); }; m.onAfterRender = () => { g.setDrawRange(0, Infinity); }; root.add(m); car.shell = m; }
  root.updateMatrixWorld(true); const packed = pack(car, lod, parked ? null : poses, owner, parked, rest); let was = null; car.detail = (near) => { if (near === was) return; was = near; packed(false); for (const [m, a, b] of lod) m.geometry = near && a ? a : b; if (!near) packed(true); }; car.detail(false); return car;
}
