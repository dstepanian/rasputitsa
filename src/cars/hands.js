import * as THREE from 'three';
import { PHONE } from '../game/device.js';
import { Builder } from './builder.js';
import { clamp, lerp, smooth, noise } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), C = (h) => new THREE.Color(h);

// What each year's driver wears. `cloth` picks the weave and folds; the coat colour comes from the era.
const DRESS = {
  pobeda: { skin: 0xb9805c, cloth: 'quilt', r: 0.041 }, // padded farm jacket
  volga: { skin: 0xcf9a78, cloth: 'suit', r: 0.036, cuff: 0xe9e7df, watch: 'gold' },
  zhiguli: { skin: 0xc08a64, cloth: 'knit', r: 0.036, ring: true },
  uaz: { skin: 0xb07650, cloth: 'field', r: 0.037, watch: 'steel' },
  gaz66: { skin: 0xb07650, cloth: 'quilt', r: 0.041 },
  niva: { glove: 0x4a2f1e, cloth: 'sheepskin', r: 0.042 },
  devyatka: { skin: 0xcc9a7a, cloth: 'track', r: 0.038, watch: 'digital' },
};

// The hand is described as a few tapered bones melted together, then turned into one smooth mesh.
// Frame: x away from the hub, y up along the rim, z towards the driver, origin at the middle of the rim.
const KN = [[0.029, 0.034, 0.027], [0.032, 0.0125, 0.029], [0.031, -0.0095, 0.028], [0.027, -0.03, 0.026]];
function handBones(fore, WRIST) {
  const groups = [], palm = [], end = WRIST.clone().addScaledVector(fore, 0.075);
  KN.forEach(([o, t, z], i) => {
    const r = [0.0097, 0.0099, 0.0094, 0.0083][i], s = [1, 1.06, 1, 0.86][i], y = t * 0.94;
    groups.push([[V(o, t, z), V(0.033 * s, y, -0.011 * s), r * 1.1, r * 1.02], [V(0.033 * s, y, -0.011 * s), V(0.015, y * 0.97, -0.0275 * s), r * 1.03, r * 0.94], [V(0.015, y * 0.97, -0.0275 * s), V(-0.011 * s, y * 0.95, -0.0225), r * 0.94, r * 0.82]]);
    palm.push([V(o, t, z), WRIST.clone().add(V(0.002, [0.016, 0.006, -0.005, -0.014][i], [0.006, 0.003, -0.002, -0.007][i])), r * 1.2, 0.0165]);
  });
  palm.push([WRIST, end, 0.0225, 0.0245], [V(0.03, -0.028, 0.045), V(0.036, -0.044, 0.07), 0.013, 0.016]);
  groups.push([[V(0.03, -0.014, 0.07), V(0.01, 0.018, 0.047), 0.0155, 0.0128], [V(0.01, 0.018, 0.047), V(0, 0.045, 0.028), 0.0122, 0.0108], [V(0, 0.045, 0.028), V(-0.003, 0.068, 0.0235), 0.0108, 0.0086]]);
  return { groups, palm };
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function bone([a, b, r0, r1], x, y, z) { const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z, h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - lerp(r0, r1, h); }

function handGeometry(fore, wrist, fat, tint) {
  const { groups, palm } = handBones(fore, wrist);
  const sdf = (x, y, z) => { let p = 1; for (const b of palm) p = smin(p, bone(b, x, y, z), 0.012); let f = 1; for (const g of groups) { let q = 1; for (const b of g) q = smin(q, bone(b, x, y, z), 0.004); f = smin(f, q, 0.0025); } return smin(p, f, 0.013) - fat; };
  // Surface nets: one vertex per cell the surface passes through.
  const st = 0.0032, lo = V(-0.03, -0.14, -0.046), n = [36, 73, 62], id = (i, j, k) => i + n[0] * (j + n[1] * k), F = new Float32Array(n[0] * n[1] * n[2]), at = new Int32Array(F.length).fill(-1);
  // Whole blocks that are clearly inside or outside need only one sample.
  const B = 4; for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) {
    const m = sdf(lo.x + (i + 1.5) * st, lo.y + (j + 1.5) * st, lo.z + (k + 1.5) * st), far = Math.abs(m) > 0.015;
    for (let c = k; c < Math.min(k + B, n[2]); c++) for (let b = j; b < Math.min(j + B, n[1]); b++) for (let a = i; a < Math.min(i + B, n[0]); a++) F[id(a, b, c)] = far ? m : sdf(lo.x + a * st, lo.y + b * st, lo.z + c * st);
  }
  const pos = [], nor = [], col = [], ix = [], c = new THREE.Color();
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let m = 0, x = 0, y = 0, z = 0;
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, u = e & 1, w = (e >> 1) & 1, p = ax === 0 ? [0, u, w] : ax === 1 ? [u, 0, w] : [u, w, 0], q = p.slice(); q[ax] = 1;
      const a = F[id(i + p[0], j + p[1], k + p[2])], b = F[id(i + q[0], j + q[1], k + q[2])]; if (a < 0 === b < 0) continue;
      const t = a / (a - b); m++; x += p[0] + (q[0] - p[0]) * t; y += p[1] + (q[1] - p[1]) * t; z += p[2] + (q[2] - p[2]) * t;
    }
    if (!m) continue;
    const X = lo.x + (i + x / m) * st, Y = lo.y + (j + y / m) * st, Z = lo.z + (k + z / m) * st, d = 0.0009;
    const g = V(sdf(X + d, Y, Z) - sdf(X - d, Y, Z), sdf(X, Y + d, Z) - sdf(X, Y - d, Z), sdf(X, Y, Z + d) - sdf(X, Y, Z - d)).normalize();
    at[id(i, j, k)] = pos.length / 3; pos.push(X, Y, Z); nor.push(g.x, g.y, g.z); tint(c, X, Y, Z); col.push(c.r, c.g, c.b);
  }
  const quad = (a, b, c2, d, flip) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; flip ? ix.push(a, c2, b, a, d, c2) : ix.push(a, b, c2, a, c2, d); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = F[id(i, j, k)] < 0;
    if (s !== F[id(i + 1, j, k)] < 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i, j - 1, k)], !s);
    if (s !== F[id(i, j + 1, k)] < 0) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[id(i, j, k)], at[id(i, j, k - 1)], !s);
    if (s !== F[id(i, j, k + 1)] < 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i, j, k)], at[id(i - 1, j, k)], !s);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); return g;
}
const mirrorX = (g) => { const m = g.clone(), p = m.attributes.position, q = m.attributes.normal, i = m.index.array; for (let k = 0; k < p.count; k++) { p.setX(k, -p.getX(k)); q.setX(k, -q.getX(k)); } for (let k = 0; k < i.length; k += 3) { const a = i[k]; i[k] = i[k + 1]; i[k + 1] = a; } return m; };

// Radius and colour of the sleeve at `s` metres from the cuff, `a` radians around it.
function cloth(kind, coat, r) {
  const base = C(coat), dark = C(coat).multiplyScalar(0.62), pale = C(0xe8e6e0), fur = C(0xcbb894), hide = C(0x5b4029);
  const fold = (s, a, k) => k * (Math.sin(s * 95 + Math.sin(a * 2 + s * 20) * 1.6) * 0.5 + (noise(s * 60 + 7, Math.cos(a) * 2 + 9) - 0.5) * 1.8) * smooth(0.03, 0.1, s) * (0.55 + 0.9 * Math.exp(-(((s - 0.24) / 0.07) ** 2)));
  const taper = (s) => r + 0.016 * smooth(0, 0.24, s) + 0.006 * smooth(0.24, 0.45, s) + 0.045 * smooth(0.44, 0.66, s);
  return {
    quilt: (s, a, c) => { const q = Math.abs(Math.sin(a * 5.5)), band = s < 0.035; c.copy(base).lerp(dark, band ? 0.35 : (1 - Math.min(1, q * 2.4)) * 0.8); return band ? r + 0.001 : taper(s) + 0.0045 * Math.sqrt(q) + fold(s, a, 0.002); },
    suit: (s, a, c) => { c.copy(base).multiplyScalar(0.94 + 0.12 * (noise(a * 40, s * 600) > 0.5)); return taper(s) + fold(s, a, 0.0026); },
    knit: (s, a, c) => { const rib = s < 0.055, q = Math.sin(a * (rib ? 26 : 34)); c.copy(base).lerp(dark, rib ? (q < 0 ? 0.6 : 0.05) : 0.22 + 0.22 * Math.sin(s * 900 + Math.abs(q) * 2)); return rib ? r - 0.002 + q * 0.0009 : taper(s) + 0.004 * smooth(0.055, 0.075, s) + fold(s, a, 0.0024); },
    field: (s, a, c) => { const band = s < 0.058; c.copy(base).lerp(dark, Math.abs(s - 0.058) < 0.003 || Math.abs(s - 0.004) < 0.0018 ? 0.6 : noise(s * 90, a * 6) * 0.2); return band ? r : taper(s) + 0.004 * smooth(0.058, 0.08, s) + fold(s, a, 0.0032); },
    sheepskin: (s, a, c) => { const f = s < 0.055, n = noise(s * 420, a * 16); c.copy(f ? fur : base).multiplyScalar(f ? 0.72 + 0.5 * n : 0.92 + 0.14 * n); if (!f && s < 0.062) c.copy(hide); return f ? r + 0.007 * Math.sqrt(Math.sin(clamp(s / 0.055, 0.02, 0.98) * Math.PI)) + 0.005 * n : taper(s) + 0.002 + fold(s, a, 0.0026); },
    track: (s, a, c) => { const band = s < 0.04, w = Math.abs(((a + 9.42) % 6.283) - 3.1416), st = !band && (w < 0.1 || (w > 0.2 && w < 0.32)); c.copy(st ? pale : base); if (band) c.lerp(dark, Math.sin(a * 24) < 0 ? 0.7 : 0.3); return band ? r - 0.003 : taper(s) + 0.005 * smooth(0.04, 0.06, s) + fold(s, a, 0.0036); },
  }[kind];
}

// Both arms, in the steering wheel's own frame (x right, y up, z towards the driver, origin at the hub).
// `steer` turns with the wheel and carries the hands; the sleeves bend to follow it.
const made = new Map(); // finished hands, so going back to a car is quick
export function buildArms(id, { R, steer, hold, shoulders, room, coat, mats }) {
  // `room` is how far the door is from the middle of the wheel. Where the rim nearly touches it, the left hand sits higher with the wrist tucked in.
  const tight = room < R + 0.05;
  const D = DRESS[id], skin = C(D.glove ?? D.skin), red = C(0xb4553c), seam = C(0x24160d), sleeves = [], grips = new THREE.Group(); steer.add(grips);
  const frame = (sg, at) => new THREE.Matrix4().makeBasis(V(Math.cos(at), sg * Math.sin(at), 0), V(-sg * Math.sin(at), Math.cos(at), 0), V(0, 0, 1)); // the left hand is a mirror image
  const tint = (c, x, y, z) => {
    c.copy(skin).multiplyScalar(0.93 + 0.14 * noise(x * 260 + 40, y * 260 + z * 190 + 80));
    if (D.glove) { if (Math.abs(((y + 0.041) % 0.0215) - 0.0107) < 0.0011 && z > 0.034 && z < 0.06 && x > 0.034) c.lerp(seam, 0.6); return; }
    let k = 0; for (const q of KN) k = Math.max(k, 1 - Math.hypot(x - q[0], y - q[1], z - q[2]) / 0.02, 1 - Math.hypot(x - 0.033, y - q[1] * 0.94, z + 0.011) / 0.015); c.lerp(red, 0.22 * clamp(k, 0, 1));
  };
  let geo;
  for (const sg of [1, -1]) {
    const high = tight && sg < 0, at = high ? 0.9 : 0.3, WRIST = high ? V(0.012, -0.03, 0.09) : V(0.041, -0.046, 0.082), M = frame(sg, at), put = (p) => { const q = p.clone(); if (sg < 0) q.x *= -1; return q.applyMatrix4(M).add(V(sg * Math.cos(at) * R, Math.sin(at) * R, 0)); };
    // Elbow from the two bone lengths, hanging down and a little out.
    const w = put(WRIST), sh = shoulders[sg > 0 ? 1 : 0], L1 = 0.27, L2 = 0.285, d = sh.clone().sub(w), len = Math.min(d.length(), L1 + L2 - 0.01); d.normalize();
    const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len), pole = V(sg * 0.35, -1, 0.1); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const elbow = w.clone().addScaledVector(d, a).addScaledVector(pole, Math.sqrt(Math.max(0, L1 * L1 - a * a))); elbow.x = sg * Math.min(Math.abs(elbow.x), room - D.r - 0.016); const fore = elbow.clone().sub(w).normalize();
    if (!geo || high) { const f = fore.clone(); if (sg < 0) f.x *= -1; f.applyMatrix4(frame(1, at).invert()); const key = id + sg; if (!made.has(key)) made.set(key, handGeometry(f, WRIST, D.glove ? 0.0022 : 0, tint)); geo = made.get(key).clone(); }
    const hand = new THREE.Mesh(sg > 0 ? geo : mirrorX(geo), D.glove ? mats.leather : mats.skin), g = new THREE.Group(); g.position.set(sg * Math.cos(at) * R, Math.sin(at) * R, 0); g.quaternion.setFromRotationMatrix(M); g.add(hand); grips.add(g);

    // --- Sleeve ---
    const start = w.clone().addScaledVector(fore, D.watch && sg < 0 ? 0.034 : 0.006), up = sh.clone().sub(elbow).normalize(), path = new THREE.CurvePath(), e0 = elbow.clone().addScaledVector(fore, -0.075), e1 = elbow.clone().addScaledVector(up, 0.075);
    path.add(new THREE.LineCurve3(start, e0)); path.add(new THREE.QuadraticBezierCurve3(e0, elbow, e1)); { const s0 = sh.clone().addScaledVector(up, -0.06), s1 = sh.clone().add(V(-sg * 0.075, 0.004, 0.012)); path.add(new THREE.LineCurve3(e1, s0)); path.add(new THREE.QuadraticBezierCurve3(s0, sh, s1)); path.add(new THREE.LineCurve3(s1, sh.clone().setX(0).add(V(0, -0.03, 0.02)))); } // on over the shoulder and into the body
    const back = V(sg * 0.55, 0.25, 0.85), rows = PHONE ? 46 : 110, seg = PHONE ? 28 : D.cloth === 'knit' ? 104 : 72, total = path.getLength(), fn = cloth(D.cloth, coat, D.r), P = [], K = [], ix = [], wt = [], c = new THREE.Color(), pts = path.getSpacedPoints(rows);
    for (let i = -2; i <= rows; i++) {
      const j = Math.max(i, 0), T = (pts[j + 1] ?? pts[j]).clone().sub(pts[j - 1] ?? pts[j]).normalize(), nx = back.clone().addScaledVector(T, -back.dot(T)).normalize(), ny = T.clone().cross(nx), s = (j / rows) * total; back.copy(nx);
      for (let q = 0; q <= seg; q++) { const an = (q / seg) * Math.PI * 2 - Math.PI, r = fn(s, an, c) - (i < 0 ? 0.004 : 0), p = pts[i === -2 ? 5 : j].clone().addScaledVector(nx, Math.cos(an) * r).addScaledVector(ny, Math.sin(an) * r * 0.94); P.push(p.x, p.y, p.z); if (i < 0) c.multiplyScalar(0.5); K.push(c.r, c.g, c.b); }
      wt.push(1 - smooth(0.12, 0.5, s));
      if (i > -2) for (let q = 0; q < seg; q++) { const o = (i + 1) * (seg + 1) + q, b = o + seg + 1; ix.push(o, o + 1, b, b, o + 1, b + 1); }
    }
    const sl = new THREE.BufferGeometry(); sl.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sl.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); sl.setIndex(ix); sl.computeVertexNormals();
    { const n = sl.attributes.normal; for (let i = 0; i <= rows + 2; i++) { const o = i * (seg + 1), e = o + seg, m = V(n.getX(o) + n.getX(e), n.getY(o) + n.getY(e), n.getZ(o) + n.getZ(e)).normalize(); n.setXYZ(o, m.x, m.y, m.z); n.setXYZ(e, m.x, m.y, m.z); } } // hide the join along the tube
    const mesh = new THREE.Mesh(sl, mats.flat); mesh.frustumCulled = false; hold.add(mesh); sleeves.push({ pos: sl.attributes.position, base: new Float32Array(P), wt, row: seg + 1 });

    // --- Shirt cuff, buttons, watch and ring ---
    const b = new Builder(), Q = new THREE.Quaternion(), face = V(sg * 0.35, 0.3, 0.9), n = face.addScaledVector(fore, -face.dot(fore)).normalize(), side = fore.clone().cross(n), tf = new THREE.Matrix4();
    // Adds a part in a frame on the forearm: `along` metres from the wrist, z out of the arm, y along it.
    const on = (along, out, geom, col, mat, turn = 0) => { const z = n.clone().applyAxisAngle(fore, turn), x = fore.clone().cross(z); Q.setFromRotationMatrix(tf.makeBasis(x, fore, z)); const h = geom.index ? geom.toNonIndexed() : geom; h.applyQuaternion(Q); const p = w.clone().addScaledVector(fore, along).addScaledVector(z, out); b.add(h, col, mat, p.x, p.y, p.z); };
    if (D.cuff) on(D.watch && sg < 0 ? 0.034 : 0.004, 0, new THREE.CylinderGeometry(D.r - 0.004, D.r - 0.005, 0.026, 40, 1, true), D.cuff, 'flat');
    if (D.cloth === 'suit') for (const i of [0, 1, 2]) on((sg < 0 ? 0.034 : 0.006) + 0.014 + i * 0.016, D.r + 0.001 + i * 0.0006, new THREE.CylinderGeometry(0.0055, 0.0055, 0.003, 16).rotateX(Math.PI / 2), 0x1c2630, 'lens', sg * 0.9);
    if (D.cloth === 'field') on((sg < 0 ? 0.034 : 0.006) + 0.03, D.r + 0.0005, new THREE.CylinderGeometry(0.006, 0.006, 0.003, 16).rotateX(Math.PI / 2), 0x8c7c48, 'metal', sg * 0.5);
    if (D.watch && sg < 0) {
      const wr = 0.0262, dig = D.watch === 'digital', metal = D.watch === 'gold' ? 0xd8b25a : 0xcfd2d3, strap = D.watch === 'gold' ? 0x3a2416 : dig ? 0x17181a : 0x4a3423;
      on(0.012, 0, new THREE.TorusGeometry(wr, 0.0022, 6, 40).scale(1, 1, 3.6).rotateX(Math.PI / 2), strap, 'vinyl');
      const dial = (out, g, col, mat) => on(0.012, out, g.rotateZ(-Math.PI / 2), col, mat); // twelve o'clock lies across the arm, along the strap
      if (dig) { dial( wr + 0.004, new THREE.BoxGeometry(0.03, 0.032, 0.008), 0x1b1c1f, 'lens'); dial( wr + 0.0083, new THREE.BoxGeometry(0.025, 0.027, 0.0012), metal, 'metal'); dial( wr + 0.0092, new THREE.BoxGeometry(0.02, 0.012, 0.001), 0x9aa588, 'lens'); [[-0.0068, 0b0010010], [-0.0028, 0b1110111], [0.0028, 0b1011101], [0.0068, 0b1101011]].forEach(([x, bits]) => [[0, 3], [-1, 1.5], [1, 1.5], [0, 0], [-1, -1.5], [1, -1.5], [0, -3]].forEach(([sx, sy], k) => { if (bits >> (6 - k) & 1) dial( wr + 0.0099, new THREE.BoxGeometry(sx ? 0.0006 : 0.0024, sx ? 0.0026 : 0.0006, 0.0004).translate(x + sx * 0.0013, sy * 0.00095, 0), 0x1a201a, 'matte'); })); }
      else {
        const plate = D.watch === 'gold' ? 0xf0e8d2 : 0x17191b, ink = D.watch === 'gold' ? 0x2a2118 : 0xe8e8d8; dial( wr + 0.003, new THREE.CylinderGeometry(0.0168, 0.0178, 0.007, 40).rotateX(Math.PI / 2), metal, 'chrome'); dial( wr + 0.0068, new THREE.CircleGeometry(0.0148, 40), plate, 'lens');
        for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; dial( wr + 0.0072, new THREE.BoxGeometry(0.0009, i % 3 ? 0.0018 : 0.0034, 0.0003).translate(0, 0.0122, 0).rotateZ(t), ink, 'matte'); }
        for (const [l, t, q] of [[0.0072, 0.9, 0.0014], [0.0112, -1.1, 0.001]]) dial( wr + 0.0075, new THREE.BoxGeometry(q, l, 0.0003).translate(0, l / 2, 0).rotateZ(t), ink, 'matte'); dial( wr + 0.0078, new THREE.CylinderGeometry(0.001, 0.001, 0.0006, 10).rotateX(Math.PI / 2), metal, 'metal');
      }
    }
    if (!D.glove) { const t = put(V(-0.0045, 0.0655, 0.0312)), e = new THREE.SphereGeometry(1, 14, 10).scale(0.0058, 0.0078, 0.0018); e.applyMatrix4(new THREE.Matrix4().makeRotationX(0.3)); e.applyMatrix4(M); b.add(e, C(D.skin).lerp(C(0xf0c4b0), 0.55), 'lens', t.x, t.y, t.z); } // thumbnail
    if (D.ring && sg > 0) { const p = put(V(0.0325, -0.009, 0.008)), e = new THREE.TorusGeometry(0.0106, 0.0016, 8, 28).rotateX(0.1); e.applyMatrix4(M); b.add(e, 0xe0b04a, 'chrome', p.x, p.y, p.z); }
    if (b.parts.size) grips.add(b.build(mats));
  }
  let last = 0;
  return { update(turn) { if (Math.abs(turn - last) < 0.0008) return; last = turn; // sleeves follow the hands and stay put at the shoulder
    for (const { pos, base, wt, row } of sleeves) { const p = pos.array; for (let i = 0, k = 0; i < wt.length; i++) { const s = Math.sin(turn * wt[i]), c = Math.cos(turn * wt[i]); for (let q = 0; q < row; q++, k += 3) { p[k] = base[k] * c - base[k + 1] * s; p[k + 1] = base[k] * s + base[k + 1] * c; } } pos.needsUpdate = true; } } };
}
