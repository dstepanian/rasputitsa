import * as THREE from 'three';
import { Builder, MATS } from '../cars/builder.js';
import { leaves, text, mosaic } from '../textures.js';
import { rng, lerp } from '../util.js';

const H = Math.PI / 2;
const sign = (w, h, tex) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
const at = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };

const foliageMats = {};
function foliageMat(kind) {
  if (foliageMats[kind]) return foliageMats[kind];
  const m = new THREE.MeshStandardMaterial({ map: leaves(kind), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85 });
  // Keep the puffy normals on both faces, otherwise half of every tree goes black.
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  return (foliageMats[kind] = m);
}

// Returns [{geo, mat}] so trees can be instanced.
export function tree(type, seed, cols) {
  const r = rng(seed), b = new Builder();
  const cards = [];
  const col = () => new THREE.Color(cols[Math.floor(r() * cols.length)]).multiplyScalar(0.75 + r() * 0.5);
  const card = (x, y, z, s, cy, spread) => cards.push([x, y, z, s, cy, spread, col()]);
  if (type === 'birch') {
    const h = 7 + r() * 3; let px = 0, pz = 0;
    for (let i = 0; i < 6; i++) {
      const nx = px + (r() - 0.5) * 0.35, nz = pz + (r() - 0.5) * 0.35, y = (i * h) / 6;
      b.bar([px, y - 0.05, pz], [nx, y + h / 6, nz], 0.15 - i * 0.02, 0xdedbd0, 'matte', 8);
      for (let k = 0; k < 4; k++) b.box(0.05, 0.05 + r() * 0.05, 0.05, px + (r() - 0.5) * 0.26, y + r() * h / 6, pz + 0.13 - i * 0.02, 0x2a2724);
      px = nx; pz = nz;
    }
    for (let i = 0; i < 150; i++) { const t = r(), a = r() * 6.28, R = 1.75 * Math.sin(Math.PI * (0.15 + t * 0.85)) * Math.sqrt(r()); card(px * t + Math.cos(a) * R, h * (0.34 + t * 0.72), pz * t + Math.sin(a) * R, 0.8 + r() * 0.5, h * 0.65, 2); }
  } else if (type === 'poplar' || type === 'cypress') {
    const h = type === 'poplar' ? 10 + r() * 3 : 7 + r() * 2, w = type === 'poplar' ? 1.1 : 0.7;
    b.cyl(0.08, 0.2, h * 0.8, 0, h * 0.4, 0, 0x6a5f50);
    for (let i = 0; i < 170; i++) { const t = r(), a = r() * 6.28, R = w * Math.pow(Math.sin(Math.PI * (0.1 + t * 0.88)), 0.7) * Math.sqrt(r()); card(Math.cos(a) * R, h * (0.1 + t * 0.92), Math.sin(a) * R, 0.75 + r() * 0.4, h * 0.5, 4); }
  } else if (type === 'pine') {
    const h = 8 + r() * 5;
    b.cyl(0.05, 0.2, h, 0, h / 2, 0, 0x4a3626);
    for (let l = 0; l < 13; l++) { const t = l / 13, R = lerp(2.2, 0.25, t), n = Math.round(lerp(11, 4, t)); for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + l; card(Math.cos(a) * R * 0.6, h * (0.14 + t * 0.86), Math.sin(a) * R * 0.6, R * 1.15 + 0.25, h * 0.4, 5); } }
  } else { // round broadleaf / bush
    const bush = type === 'bush', h = bush ? 0.7 : 2.1 + r() * 1, w = bush ? 0.8 : 2.4;
    if (!bush) { b.cyl(0.13, 0.24, h, 0, h / 2, 0, 0x55483a); for (let i = 0; i < 6; i++) { const a = r() * 6.28; b.bar([0, h * 0.7, 0], [Math.cos(a) * 1.5, h + 0.8 + r(), Math.sin(a) * 1.5], 0.07, 0x55483a); } }
    for (let i = 0; i < (bush ? 40 : 170); i++) { const a = r() * 6.28, u = r() * 2 - 1, R = Math.cbrt(0.35 + r() * 0.65) * w, q = Math.sqrt(1 - u * u); card(Math.cos(a) * q * R, (bush ? 0.4 : h + 1.3) + u * R * 0.72, Math.sin(a) * q * R, bush ? 0.5 : 1 + r() * 0.5, bush ? 0.1 : h + 0.6, 1.4); }
  }
  const pos = [], nor = [], uv = [], c = [], ix = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  cards.forEach(([x, y, z, s, cy, sp, k], i) => {
    if (type === 'pine') e.set(-0.9 + r() * 0.35, Math.atan2(x, z), 0, 'YXZ'); else e.set(r() * 6, r() * 6, r() * 6);
    q.setFromEuler(e);
    const n = new THREE.Vector3(x, (y - cy) / sp + 0.7, z).normalize();
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b2]) => { v.set(a * s * 0.56, b2 * s * 0.56, 0).applyQuaternion(q); pos.push(x + v.x, y + v.y, z + v.z); nor.push(n.x, n.y, n.z); uv.push(a / 2 + 0.5, b2 / 2 + 0.5); c.push(k.r, k.g, k.b); });
    ix.push(...[0, 1, 2, 0, 2, 3].map((n2) => n2 + i * 4));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix);
  const out = [{ geo: g, mat: foliageMat(type === 'pine' ? 'needle' : 'leaf') }];
  const trunk = b.build(MATS).children[0]; if (trunk) out.push({ geo: trunk.geometry, mat: trunk.material });
  return out;
}

export const PROPS = {
  izba(o) {
    const b = new Builder(), log = o.log ?? 0x6b4a30, trim = o.trim ?? 0x5d8fa8;
    for (let i = 0; i < 9; i++) { const y = 0.45 + i * 0.27; b.cyl(0.15, 0.15, 6.4, 0, y, 2.2, log, 'matte', 0, 0, H, 8); b.cyl(0.15, 0.15, 6.4, 0, y, -2.2, log, 'matte', 0, 0, H, 8); b.cyl(0.15, 0.15, 4.8, 3, y + 0.13, 0, log, 'matte', H, 0, 0, 8); b.cyl(0.15, 0.15, 4.8, -3, y + 0.13, 0, log, 'matte', H, 0, 0, 8); }
    b.box(6.2, 0.4, 4.6, 0, 0.2, 0, 0x77736a);
    for (const s of [1, -1]) b.box(7, 0.09, 3.35, 0, 3.75, s * 1.35, o.roof ?? 0x5a5650, 'matte', s * 0.72);
    const tri = new THREE.Shape([new THREE.Vector2(-2.4, 0), new THREE.Vector2(2.4, 0), new THREE.Vector2(0, 2.05)]);
    for (const s of [1, -1]) b.add(new THREE.ShapeGeometry(tri), o.gable ?? 0x7a5a3a, 'flat', s * 3.08, 2.75, 0, 0, H);
    for (const x of [-1.9, 0, 1.9]) {
      b.box(0.8, 1, 0.06, x, 1.65, 2.36, o.lit ? 0xffc56b : 0x26323a, o.lit ? 'glow' : 'lens');
      for (const [w, h, dx, dy] of [[1.14, 0.12, 0, 0.58], [1.14, 0.12, 0, -0.56], [0.13, 1.2, -0.48, 0], [0.13, 1.2, 0.48, 0], [0.05, 1, 0, 0], [0.8, 0.05, 0, 0.18]]) b.box(w, h, 0.1, x + dx, 1.65 + dy, 2.4, h === 1 || h === 0.05 ? 0xe8e4d8 : trim);
      b.box(0.55, 0.34, 0.09, x, 2.42, 2.4, trim, 'matte', 0, 0, Math.PI / 4);
    }
    b.box(0.6, 1.5, 0.6, 1.2, 5, 0, 0x8b4a35);
    return b.build(MATS);
  },
  haystack() {
    const b = new Builder(), r = rng(4);
    b.ball(1.8, 0, 0.9, 0, 0xa07c38, 'matte', 1, 1.15, 1, 18);
    for (let i = 0; i < 160; i++) { const a = r() * 6.28, y = r(); const R = 1.85 * Math.cos(y * 1.35); b.box(0.025, 0.6 + r() * 0.4, 0.025, Math.cos(a) * R, 0.35 + y * 2.2, Math.sin(a) * R, r() > 0.5 ? 0xd8b562 : 0xa5813a, 'matte', r() - 0.5, 0, r() - 0.5); }
    b.bar([0, 0, 0], [0.1, 3.9, 0], 0.04, 0x5a4630); return b.build(MATS);
  },
  pole(o) {
    const b = new Builder(); b.cyl(0.09, 0.13, 7.5, 0, 3.75, 0, o.concrete ? 0x9c9a94 : 0x5c4a38);
    for (const y of [6.7, 7.15]) { b.box(0.09, 0.09, 1.5, 0, y, 0, o.concrete ? 0x8a8a86 : 0x5c4a38); for (const z of [-0.65, -0.3, 0.3, 0.65]) b.cyl(0.035, 0.05, 0.13, 0, y + 0.1, z, 0xdfe5e0, 'lens'); }
    // Sagging wires reach to the next pole, 26.67 m on.
    for (const y of [6.86, 7.31]) for (const z of [-0.65, 0.65]) { const p = []; for (let i = 0; i <= 8; i++) { const t = i / 8; p.push([t * 26.67, y - 4 * 0.7 * t * (1 - t), z]); } b.tube(p, 0.012, 0x1c1c1c, 'rubber', 3); }
    return b.build(MATS);
  },
  fence(o) {
    const b = new Builder(), r = rng(8);
    if (o.kind === 'concrete') for (let i = 0; i < 5; i++) { b.box(1.94, 1.9, 0.12, i * 2 + 1, 0.95, 0, 0xa3a19a); for (let x = 0; x < 6; x++) for (let y = 0; y < 5; y++) b.add(new THREE.OctahedronGeometry(0.14), 0xb2b0a8, 'matte', i * 2 + 0.25 + x * 0.3, 0.38 + y * 0.31, 0.05, 0, 0, 0); }
    else if (o.kind === 'stone') for (let i = 0; i < 80; i++) b.box(0.3 + r() * 0.3, 0.2 + r() * 0.12, 0.4, r() * 10, 0.1 + r() * 0.65, r() * 0.1, [0xa08a72, 0x8d7a68, 0xb79a80][i % 3], 'matte', 0, r() * 0.4, r() * 0.2);
    else { for (const y of [0.4, 0.9]) b.box(10, 0.07, 0.05, 5, y, 0, 0x6d5a44); for (let i = 0; i < 46; i++) b.box(0.1, 1.15 + r() * 0.12, 0.03, i * 0.218 + 0.05, 0.6, 0.04, o.tint ?? 0x82705a, 'matte', 0, 0, (r() - 0.5) * 0.07); }
    return b.build(MATS);
  },
  panel(o) { // khrushchyovka (5) or later slab (9+)
    const b = new Builder(), r = rng(o.seed ?? 3), f = o.floors ?? 5, n = o.cols ?? 12, fh = 2.8, cw = 2.9, W = n * cw, D = 11;
    const wall = o.wall ?? 0xb9b3a4;
    b.box(W, f * fh + 0.9, D, 0, (f * fh + 0.9) / 2, 0, wall); b.box(W + 0.3, 0.25, D + 0.3, 0, f * fh + 1, 0, 0x77736c);
    for (let y = 0; y <= f; y++) b.box(W, 0.06, 0.05, 0, 0.75 + y * fh, D / 2 + 0.01, 0x7f7a70);
    for (let x = 0; x <= n; x++) b.box(0.06, f * fh, 0.05, -W / 2 + x * cw, f * fh / 2 + 0.7, D / 2 + 0.01, 0x7f7a70);
    for (let y = 0; y < f; y++) for (let x = 0; x < n; x++) {
      const X = -W / 2 + (x + 0.5) * cw, Y = 0.7 + y * fh + 1.5, stair = x % 4 === 1, lit = r() < (o.lit ?? 0);
      b.box(1.62, 1.48, 0.05, X, Y, D / 2 + 0.02, 0xe6e2d6);
      b.box(1.46, 1.32, 0.06, X, Y, D / 2 + 0.03, lit ? [0xffc873, 0xffb055, 0xffe0a0][Math.floor(r() * 3)] : 0x2c3942, lit ? 'glow' : 'lens');
      b.box(0.06, 1.36, 0.08, X + 0.2, Y, D / 2 + 0.04, 0xe6e2d6);
      if (!stair && x % 2 === 0 && y > 0) { b.box(2.4, 0.95, 0.06, X, Y - 1, D / 2 + 1, [o.accent ?? 0x5f8f96, wall, 0x9a8f7c][Math.floor(r() * 3)]); b.box(2.4, 0.1, 1, X, Y - 1.45, D / 2 + 0.5, 0x8a867c); if (r() > 0.55) b.box(2.3, 1.3, 0.05, X, Y + 0.15, D / 2 + 0.98, 0x4a5a62, 'lens'); }
      if (stair && y === 0) { b.box(1.5, 2.2, 0.1, X, 1.1, D / 2 + 0.06, 0x5a3b28); b.box(2.6, 0.14, 1.6, X, 2.5, D / 2 + 0.8, 0x8a867c); }
    }
    for (let i = 0; i < n / 2; i++) { b.bar([-W / 2 + i * 5.5 + 2, f * fh + 1, 0], [-W / 2 + i * 5.5 + 2, f * fh + 3.2, 0], 0.03, 0x333333); b.box(1.2, 0.03, 0.03, -W / 2 + i * 5.5 + 2, f * fh + 3, 0, 0x333333); }
    return b.build(MATS);
  },
  crane() {
    const b = new Builder(), c = 0xd8a024, h = 26;
    for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) b.bar([x, 0, z], [x, h, z], 0.07, c);
    for (let y = 0; y < h; y += 1.6) { b.bar([-0.6, y, 0.6], [0.6, y + 1.6, 0.6], 0.035, c); b.bar([0.6, y, -0.6], [-0.6, y + 1.6, -0.6], 0.035, c); b.bar([0.6, y, 0.6], [0.6, y + 1.6, -0.6], 0.035, c); }
    for (const [y, z] of [[h, -0.5], [h, 0.5], [h + 1.2, 0]]) b.bar([-7, y, z], [20, y, z], 0.06, c);
    for (let x = -7; x < 20; x += 1.4) { b.bar([x, h, -0.5], [x + 0.7, h + 1.2, 0], 0.03, c); b.bar([x + 0.7, h + 1.2, 0], [x + 1.4, h, 0.5], 0.03, c); }
    b.box(2, 1.4, 1.4, -6, h - 0.6, 0, 0x7a766e); b.box(1.2, 1.5, 1.2, 1, h - 1, 0, 0xe4e0d4); b.bar([14, h, 0], [14, 15, 0], 0.03, 0x222222); b.box(2.8, 2.6, 0.25, 14, 13.7, 0, 0xb5b0a4); return b.build(MATS);
  },
  busstop() {
    const b = new Builder(); b.box(5.2, 0.18, 2.4, 0, 0.09, 0, 0x8d8a83); b.box(5, 2.5, 0.2, 0, 1.4, -1, 0xb8b2a4);
    b.box(0.2, 2.5, 1.7, -2.4, 1.4, -0.2, 0xb8b2a4); b.box(5.7, 0.2, 2.8, 0, 2.75, 0, 0xcfc9ba, 'matte', 0.07); b.box(3.6, 0.08, 0.4, 0, 0.62, -0.65, 0x7a5a3a);
    const g = b.build(MATS); g.add(at(sign(4.7, 2.3, mosaic()), 0, 1.42, -0.88)); return g;
  },
  slogan(o) {
    const b = new Builder(); for (const x of [-3.2, 3.2]) b.box(0.16, 3.4, 0.16, x, 1.7, 0, 0x84807a);
    b.box(7.6, 1.5, 0.1, 0, 2.9, 0, 0x6b2018);
    const g = b.build(MATS), t = text(o.text, { w: 1024, h: 200, bg: o.bg ?? '#ad231b', font: '700 112px "PT Sans Narrow","Arial Narrow",Arial', border: 7, worn: 90 });
    g.add(at(sign(7.4, 1.36, t), 0, 2.9, 0.06), at(sign(7.4, 1.36, t), 0, 2.9, -0.06, Math.PI)); return g;
  },
  star() {
    const b = new Builder(), s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + H, r = i % 2 ? 0.42 : 1.05; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    b.box(2.6, 0.4, 2.6, 0, 0.2, 0, 0x8a8780); b.cyl(0.35, 0.75, 6.4, 0, 3.6, 0, 0xb9b5aa, 'matte', 0, Math.PI / 4, 0, 4);
    b.add(new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 1 }), 0xb5201a, 'metal', 0, 7.6, -0.08); return b.build(MATS);
  },
  watertower() {
    const b = new Builder(); for (let i = 0; i < 4; i++) { const a = i * H + 0.78; b.bar([Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8], [Math.cos(a) * 1.2, 9, Math.sin(a) * 1.2], 0.1, 0x77706a, 'metal'); }
    for (const y of [3, 6]) b.add(new THREE.TorusGeometry(1.6 - y * 0.05, 0.05, 5, 4), 0x77706a, 'metal', 0, y, 0, H, 0, 0.78);
    b.cyl(1.7, 1.7, 2.8, 0, 10.4, 0, 0x8d9a98, 'metal', 0, 0, 0, 20); b.cyl(0.1, 1.9, 1, 0, 12.3, 0, 0x7c4030, 'metal', 0, 0, 0, 20); b.cyl(0.14, 0.14, 9, 0, 4.5, 0, 0x77706a, 'metal'); return b.build(MATS);
  },
  tractor() {
    const b = new Builder(), c = 0xb03a22; b.box(1.9, 0.6, 0.62, 0.75, 1.15, 0, c, 'metal'); b.box(1.2, 1.5, 1.3, -0.7, 1.65, 0, c, 'metal'); b.box(1.24, 0.7, 1.34, -0.7, 1.95, 0, 0x2b3a40, 'lens'); b.box(1.4, 0.08, 1.5, -0.7, 2.45, 0, c, 'metal');
    b.cyl(0.05, 0.05, 1, 1.1, 1.9, 0.1, 0x222222, 'metal');
    for (const z of [-0.75, 0.75]) { b.add(new THREE.TorusGeometry(0.62, 0.2, 8, 20), 0x1a1a1a, 'rubber', -0.8, 0.8, z); b.cyl(0.5, 0.5, 0.12, -0.8, 0.8, z, 0xc9a43a, 'matte', H, 0, 0, 16); b.add(new THREE.TorusGeometry(0.34, 0.12, 8, 16), 0x1a1a1a, 'rubber', 1.4, 0.45, z); b.cyl(0.28, 0.28, 0.1, 1.4, 0.45, z, 0xc9a43a, 'matte', H, 0, 0, 14); }
    return b.build(MATS);
  },
  cow() {
    const b = new Builder(), c = 0x7a3f24, w = 0xe9e2d6; b.ball(0.5, 0, 1.05, 0, c, 'matte', 1.75, 0.88, 0.75, 16); b.ball(0.35, 0.2, 0.95, 0.12, w, 'matte', 1, 0.9, 0.8);
    b.bar([0.7, 1.2, 0], [1.1, 1.45, 0], 0.17, c, 'matte', 9); b.ball(0.19, 1.25, 1.42, 0, w, 'matte', 1.5, 0.9, 0.85); for (const z of [-0.16, 0.16]) { b.bar([1.1, 1.55, z], [1.12, 1.72, z * 2], 0.02, 0xd8d0b8); b.ball(0.08, 1.05, 1.5, z * 1.7, c, 'matte', 0.5, 0.6, 1.4); }
    for (const x of [-0.6, 0.55]) for (const z of [-0.2, 0.2]) b.bar([x, 0.9, z], [x, 0, z], 0.065, x > 0 ? c : w, 'matte'); b.bar([-0.85, 1.25, 0], [-0.98, 0.5, 0], 0.025, c); return b.build(MATS);
  },
  stonehouse(o) {
    const b = new Builder(), r = rng(o.seed ?? 5), w = 6.6, h = 5.4; b.box(w, h, 5.4, 0, h / 2, 0, 0xb58a72);
    for (let i = 0; i < 150; i++) b.box(0.55, 0.3, 0.05, -w / 2 + 0.35 + Math.floor(r() * 11) * 0.58, 0.2 + Math.floor(r() * 16) * 0.33, 2.71, [0xc49a80, 0xa87c66, 0xba9080, 0x9c7264][i % 4]);
    for (const s of [1, -1]) b.box(w + 0.8, 0.12, 3.5, 0, h + 0.65, s * 1.5, 0x9c4a30, 'matte', s * 0.42);
    b.box(w, 0.14, 1.5, 0, 2.7, 3.4, 0x6d4a32); for (let i = 0; i < 5; i++) b.box(0.13, 2.6, 0.13, -w / 2 + 0.1 + i * 1.6, 1.35, 4.05, 0x6d4a32);
    for (let i = 0; i < 26; i++) b.box(0.05, 0.8, 0.05, -w / 2 + 0.1 + i * 0.255, 3.15, 4.1, 0x7a5a3c); b.box(w, 0.08, 0.08, 0, 3.58, 4.1, 0x6d4a32); for (let i = 0; i < 5; i++) b.box(0.11, 2.4, 0.11, -w / 2 + 0.1 + i * 1.6, 4, 4.1, 0x6d4a32); b.box(w + 0.4, 0.1, 1.9, 0, 5.3, 3.5, 0x9c4a30, 'matte', 0.12);
    for (const x of [-2, 0, 2]) for (const y of [1.35, 4]) b.box(0.95, 1.4, 0.06, x, y, 2.75, x === 0 ? 0x5a3520 : 0x2a363c, x === 0 ? 'matte' : 'lens'); return b.build(MATS);
  },
  vineyard() {
    const b = new Builder(), r = rng(12); for (let z = 0; z < 5; z++) for (let i = 0; i < 5; i++) { b.box(0.07, 1.3, 0.07, i * 2.4, 0.65, z * 2, 0x8a7a68); for (let k = 0; k < 5; k++) b.ball(0.34, i * 2.4 + r() * 2.2, 0.75 + r() * 0.5, z * 2, [0x5f7a30, 0x7f8f38, 0x4f6a2a][k % 3], 'matte', 1.3, 0.8, 0.7, 7); } return b.build(MATS);
  },
  station() { // АЗС petrol station
    const b = new Builder(); b.box(9, 0.2, 5, 0, 0.1, 0, 0x8d8a83); b.box(9.4, 0.4, 4.6, 0, 4, 0, 0xe4e0d2); b.box(9.5, 0.14, 4.7, 0, 3.86, 0, 0xc0392b);
    for (const x of [-3, 3]) b.box(0.3, 3.8, 0.3, x, 1.9, 0, 0xd8d4c8); b.box(4, 2.8, 3, 7.5, 1.4, -1, 0xdcd6c4); b.box(2.6, 1.2, 0.08, 7.5, 1.7, 0.52, 0x2a3a42, 'lens');
    for (const x of [-1.3, 1.3]) { b.box(0.7, 1.7, 0.5, x, 1.05, 0.4, x > 0 ? 0xd9b23a : 0xc0392b, 'metal'); b.box(0.5, 0.45, 0.06, x, 1.5, 0.66, 0xf2efe2, 'lens'); b.tube([[x + 0.36, 1.3, 0.4], [x + 0.6, 0.6, 0.5], [x + 0.42, 1, 0.6]], 0.025, 0x111111, 'rubber'); }
    const g = b.build(MATS); g.add(at(sign(3, 1, text('АЗС', { w: 384, h: 128, bg: '#1d4f7a' })), 0, 4.9, 1.8)); return g;
  },
  chimneys() {
    const b = new Builder(); b.box(40, 9, 14, 0, 4.5, 0, 0x7d6a60); b.box(18, 14, 12, -14, 7, -3, 0x857a72); for (let i = 0; i < 10; i++) b.box(2.6, 4, 0.1, -17 + i * 3.8, 5, 7.05, i % 3 ? 0x3a464c : 0xffb765, i % 3 ? 'lens' : 'glow');
    for (const [x, h] of [[8, 38], [15, 44], [22, 33]]) { b.cyl(1.1, 1.9, h, x, h / 2, -8, 0xa09a92, 'matte', 0, 0, 0, 16); for (let i = 0; i < 3; i++) b.cyl(1.24 + i * 0.05, 1.28 + i * 0.05, 1.8, x, h - 1.6 - i * 4, -8, 0xa83226, 'matte', 0, 0, 0, 16); }
    for (const x of [-26, -38]) { const p = [[6.4, 0], [5, 6], [4, 13], [4.1, 19], [4.6, 23]].map((q) => new THREE.Vector2(...q)); b.add(new THREE.LatheGeometry(p, 24), 0xaaa59c, 'flat', x, 0, -6); }
    const g = b.build(MATS); g.userData.smoke = [[8, 39, -8], [15, 45, -8], [-26, 24, -6], [-38, 24, -6]]; return g;
  },
  pylon() {
    const b = new Builder(), c = 0x8f979b, h = 17; for (const x of [-1, 1]) for (const z of [-1, 1]) b.bar([x * 1.7, 0, z * 1.7], [x * 0.3, h, z * 0.3], 0.06, c, 'metal');
    for (let i = 0; i < 8; i++) { const a = 1.7 - i * 0.175, d = a - 0.175, y = i * 2.1; for (const s of [-1, 1]) { b.bar([-a, y, s * a], [d, y + 2.1, s * d], 0.03, c, 'metal'); b.bar([s * a, y, a], [s * d, y + 2.1, -d], 0.03, c, 'metal'); } }
    for (const [y, w] of [[11, 4.4], [13.6, 3.6], [16, 2.8]]) { b.bar([0, y, -w], [0, y, w], 0.07, c, 'metal'); for (const s of [-1, 1]) { b.bar([0, y + 1, 0], [0, y, s * w], 0.04, c, 'metal'); b.cyl(0.07, 0.07, 0.9, 0, y - 0.5, s * w, 0x6a8a80, 'lens'); const p = []; for (let i = 0; i <= 10; i++) { const t = i / 10; p.push([t * 80, y - 1 - 4 * 3 * t * (1 - t), s * w]); } b.tube(p, 0.02, 0x222222, 'rubber', 3); } } return b.build(MATS);
  },
  garages(o) {
    const b = new Builder(), r = rng(o.seed ?? 2), c = [0x6b4a3a, 0x4d6257, 0x73706a, 0x3f566a, 0x7d3a2c]; for (let i = 0; i < 6; i++) { const x = i * 3.2, k = c[Math.floor(r() * 5)], h = 2.3 + r() * 0.2; b.box(3.1, h, 5.4, x, h / 2, 0, k, 'metal'); b.box(3.25, 0.1, 5.6, x, h + 0.05, 0, 0x4a4540, 'metal', 0.03); for (const s of [-1, 1]) { b.box(1.2, 1.95, 0.06, x + s * 0.63, 1.05, 2.72, c[Math.floor(r() * 5)], 'metal'); b.box(0.08, 0.3, 0.05, x + s * 0.12, 1.1, 2.77, 0x222222); } } return b.build(MATS);
  },
  kiosk(o) {
    const b = new Builder(); b.box(3.4, 0.2, 2.6, 0, 0.1, 0, 0x7d7a73); b.box(3.1, 2.4, 2.2, 0, 1.4, 0, o.col ?? 0x3e6a8a, 'metal'); b.box(2.7, 1.25, 0.08, 0, 1.6, 1.1, 0xffd890, 'glow');
    for (let i = 0; i < 9; i++) b.box(0.03, 1.25, 0.1, -1.3 + i * 0.325, 1.6, 1.13, 0x20262a); const r = rng(6); for (let y = 0; y < 3; y++) for (let i = 0; i < 13; i++) b.box(0.13, 0.24, 0.05, -1.2 + i * 0.2, 1.18 + y * 0.4, 1.145, [0xc0392b, 0x2f7d4a, 0xe0a020, 0x2a5a9a, 0xe8e4d8][Math.floor(r() * 5)]);
    b.box(3.5, 0.12, 3, 0, 2.66, 0.2, 0x4a4a4a); const g = b.build(MATS); g.add(at(sign(3, 0.55, text(o.text, { w: 512, h: 94, bg: '#e3b417', fg: '#a81c16', font: '700 68px Arial' })), 0, 3, 1.4)); return g;
  },
  wreck() {
    const b = new Builder(), c = 0x7a5a44; b.box(4, 0.55, 1.55, 0, 0.6, 0, c, 'metal'); b.box(1.9, 0.52, 1.35, -0.1, 1.12, 0, c, 'metal'); b.box(1.7, 0.4, 1.38, -0.1, 1.12, 0, 0x14181a, 'lens'); for (const x of [-1.2, 1.2]) for (const z of [-0.65, 0.65]) b.box(0.4, 0.25, 0.25, x, 0.13, z, 0x77736c); return b.build(MATS);
  },
  lamp() {
    const b = new Builder(); b.cyl(0.07, 0.12, 7, 0, 3.5, 0, 0x8d8d8a); b.bar([0, 7, 0], [0, 7.5, 1.5], 0.05, 0x8d8d8a); b.box(0.26, 0.14, 0.7, 0, 7.5, 1.7, 0x55585a); b.box(0.2, 0.04, 0.55, 0, 7.42, 1.7, 0xffd9a0, 'glow'); return b.build(MATS);
  },
  rocket() { // Soyuz on its pad, seen from the road
    const b = new Builder(), g = 0x8b9490, w = 0xd9d6cc, o = 0xc2602c;
    b.box(26, 2.4, 16, 0, 1.2, 0, 0x9b968a); b.cyl(1.3, 1.45, 19, 0, 13, 0, g, 'matte', 0, 0, 0, 20); b.cyl(1.35, 1.3, 7, 0, 26, 0, g, 'matte', 0, 0, 0, 20); b.cyl(1.32, 1.36, 0.8, 0, 22.4, 0, o, 'matte', 0, 0, 0, 20); b.cyl(1.45, 1.35, 4.5, 0, 31.6, 0, w, 'matte', 0, 0, 0, 20); b.cyl(0.35, 1.45, 3, 0, 35.3, 0, w, 'matte', 0, 0, 0, 20); b.cyl(0.08, 0.3, 4.5, 0, 39, 0, w);
    for (let i = 0; i < 4; i++) { const a = i * H + 0.78, x = Math.cos(a), z = Math.sin(a); b.cyl(0.25, 1.25, 15, x * 1.9, 10.6, z * 1.9, g, 'matte', z * -0.07, 0, x * 0.07, 16); b.cyl(1.25, 1.35, 1.4, x * 2.45, 2.9, z * 2.45, o, 'matte', 0, 0, 0, 16); }
    for (const s of [-1, 1]) { const c = 0x6f7f88; for (const z of [-1.2, 1.2]) { b.bar([s * 9, 2, z], [s * 4.6, 30, z], 0.16, c, 'metal'); b.bar([s * 6.6, 2, z], [s * 3.6, 30, z], 0.13, c, 'metal'); } for (let y = 4; y < 30; y += 3.2) { const t = (y - 2) / 28, x0 = lerp(9, 4.6, t), x1 = lerp(6.6, 3.6, t); b.box(x0 - x1 + 0.4, 0.14, 2.8, s * (x0 + x1) / 2, y, 0, c, 'metal'); b.bar([s * x0, y, 1.2], [s * x1, y + 3, 1.2], 0.07, c, 'metal'); } b.box(3.6, 0.3, 2.4, s * 2.8, 25, 0, c, 'metal'); }
    for (const x of [-17, 17]) { for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.bar([x + dx, 0, dz], [x + dx * 0.15, 40, dz * 0.15], 0.09, 0xb0483a, 'metal'); for (let y = 3; y < 38; y += 4) { const q = 1 - y / 46; b.box(2 * q, 0.1, 2 * q, x, y, 0, 0xb0483a, 'metal'); } }
    return b.build(MATS);
  },
  radar() {
    const b = new Builder(), c = 0x7d8a72; b.box(4.4, 2.4, 2.6, 0, 1.9, 0, 0x55603f); b.box(4.6, 0.2, 2.8, 0, 3.2, 0, 0x3f4830); for (const x of [-1.5, 1.5]) for (const z of [-1.2, 1.2]) b.cyl(0.42, 0.42, 0.3, x, 0.42, z, 0x1a1a1a, 'rubber', H, 0, 0, 14); b.box(0.8, 1.6, 0.06, 0.8, 1.9, 1.32, 0x3f4830);
    b.cyl(0.16, 0.24, 2, 0, 4.2, 0, c, 'metal'); const p = []; for (let i = 0; i <= 8; i++) { const r = (i / 8) * 2.5; p.push(new THREE.Vector2(r, r * r * 0.16)); } b.add(new THREE.LatheGeometry(p, 28), 0xa9b09c, 'flat', 0, 5.8, 0.2, 1.05); for (let i = 0; i < 3; i++) { const a = i * 2.09; b.bar([Math.cos(a) * 2, 5.8 - Math.sin(a) * 1.6 + 0.3, 1 + Math.sin(a) * 1.1], [0, 6.9, 2.1], 0.035, c, 'metal'); } b.ball(0.16, 0, 6.9, 2.1, 0x333333); return b.build(MATS);
  },
  watchtower() {
    const b = new Builder(), c = 0x6a5640; for (const x of [-1, 1]) for (const z of [-1, 1]) b.bar([x * 1.3, 0, z * 1.3], [x, 5.2, z], 0.1, c); for (const y of [0.4, 2.8]) for (const s of [-1, 1]) { b.bar([-1.2, y, s * 1.2], [1.1, y + 2.2, s * 1.1], 0.05, c); b.bar([s * 1.2, y, -1.2], [s * 1.1, y + 2.2, 1.1], 0.05, c); }
    b.box(2.8, 0.14, 2.8, 0, 5.2, 0, c); for (const s of [-1, 1]) { b.box(2.7, 1, 0.07, 0, 5.75, s * 1.33, 0x76624a); b.box(0.07, 1, 2.7, s * 1.33, 5.75, 0, 0x76624a); } for (const x of [-1.25, 1.25]) for (const z of [-1.25, 1.25]) b.box(0.1, 2.2, 0.1, x, 6.3, z, c); b.cyl(0.1, 2.3, 1, 0, 7.9, 0, 0x4c5648, 'matte', 0, Math.PI / 4, 0, 4); b.cyl(0.2, 0.26, 0.35, 1.2, 6.5, 1.4, 0xb9b9b0, 'metal', H); return b.build(MATS);
  },
  yurt() {
    const b = new Builder(), w = 0xe2dac6; b.cyl(2.9, 3, 1.7, 0, 0.85, 0, w, 'matte', 0, 0, 0, 26); b.add(new THREE.SphereGeometry(3, 26, 8, 0, 6.283, 0, 1.35), 0xd6ccb4, 'flat', 0, 1.35, 0); b.cyl(0.6, 0.75, 0.2, 0, 4.3, 0, 0x7a5236); for (const [y, h, c] of [[1.45, 0.2, 0xa8322a], [0.25, 0.12, 0x7a5236]]) b.cyl(3.02, 3.04, h, 0, y, 0, c, 'matte', 0, 0, 0, 26); b.box(1.1, 1.6, 0.14, 0, 0.8, 2.96, 0x9a4a2c); b.box(0.8, 1.3, 0.16, 0, 0.75, 2.98, 0x2f6f7f); for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283 + 0.24; b.box(0.32, 0.32, 0.04, Math.sin(a) * 3.02, 1.45, Math.cos(a) * 3.02, 0xe8c25a, 'matte', 0, a, Math.PI / 4); } return b.build(MATS);
  },
  camel() {
    const b = new Builder(), c = 0xa67c4c, d = 0x86602f; b.ball(0.55, 0, 1.55, 0, c, 'matte', 1.7, 0.85, 0.75, 16); for (const x of [-0.42, 0.42]) b.ball(0.3, x, 2.05, 0, d, 'matte', 0.8, 1.35, 0.75);
    b.tube([[0.8, 1.55, 0], [1.2, 1.4, 0], [1.45, 1.8, 0], [1.5, 2.3, 0]], 0.13, c, 'matte', 9); b.ball(0.17, 1.66, 2.36, 0, c, 'matte', 1.6, 0.85, 0.8); b.tube([[1, 1.32, 0], [1.3, 1.35, 0], [1.5, 1.75, 0]], 0.1, d, 'matte', 6); for (const z of [-0.1, 0.1]) b.ball(0.05, 1.46, 2.5, z, c);
    for (const x of [-0.65, 0.6]) for (const z of [-0.22, 0.22]) { b.bar([x, 1.4, z], [x + 0.04, 0.7, z], 0.1, c, 'matte', 8); b.bar([x + 0.04, 0.7, z], [x, 0, z], 0.06, c, 'matte', 8); b.ball(0.1, x + 0.03, 0.05, z, d, 'matte', 1.2, 0.5, 1); } b.bar([-0.9, 1.6, 0], [-1.05, 1, 0], 0.025, d); return b.build(MATS);
  },
  rock() { const b = new Builder(), g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, r = rng(9), m = {}; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(); const s = (m[k] ??= 0.75 + r() * 0.5); p.setXYZ(i, p.getX(i) * s * 1.3, p.getY(i) * s * 0.8, p.getZ(i) * s); } g.computeVertexNormals(); b.add(g, 0x8f8272); return b.build(MATS); },
  kmpost(o) { const b = new Builder(); b.cyl(0.04, 0.04, 1.7, 0, 0.85, 0, 0x777777); const g = b.build(MATS); g.add(at(sign(0.62, 0.4, text(String(o.n), { w: 192, h: 124, bg: '#1c5a9c', font: '700 80px Arial', border: 6 })), 0, 1.6, 0.05)); return g; },
};

export function jerrycan() {
  const b = new Builder(), c = 0xb3261c; b.box(0.46, 0.56, 0.2, 0, 0.33, 0, c, 'metal'); b.box(0.36, 0.08, 0.17, 0.02, 0.64, 0, c, 'metal');
  for (const z of [-0.06, 0, 0.06]) b.bar([-0.12, 0.76, z], [0.12, 0.76, z], 0.014, c, 'metal'); for (const x of [-0.12, 0.12]) b.box(0.03, 0.12, 0.15, x, 0.71, 0, c, 'metal'); b.cyl(0.045, 0.045, 0.1, -0.18, 0.69, 0, 0xc9c5ba, 'chrome', 0, 0, 0.5);
  for (const s of [-1, 1]) for (const z of [-1, 1]) b.bar([-0.17, 0.33 - s * 0.2, z * 0.105], [0.17, 0.33 + s * 0.2, z * 0.105], 0.014, 0x8f1c14, 'metal');
  const g = b.build(MATS); for (const z of [-1, 1]) g.add(at(sign(0.24, 0.12, text('АИ-76', { w: 192, h: 96, bg: '#f0e6cc', fg: '#8f1c14', font: '700 62px Arial' })), 0, 0.33, z * 0.125, z < 0 ? Math.PI : 0)); return g;
}
