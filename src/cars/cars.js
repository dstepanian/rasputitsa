import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Builder, MATS } from './builder.js';
import { clamp, lerp, smooth, noise } from '../util.js';
import { text } from '../textures.js';
import { buildInterior } from './interior.js';
import { mudState, muddy, wetGlass } from './mud.js';
import { buildGaz } from './gaz66.js';
import { undercarriage, winchGear, extras } from './chassis.js';

const CHROME = 0xe4e6e6, DARK = 0x111214;

function profile(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const m = (j) => { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
    const h = x1 - x0, t = (x - x0) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m(i - 1) + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * m(i);
  }
  return pts[pts.length - 1][1];
}

export function grid(cols, rows, f, flip, skip) {
  const p = [], ix = [];
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) p.push(...f(i / cols, j / rows));
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if (skip?.(i, j)) continue;
    const a = i * (rows + 1) + j, b = a + rows + 1;
    flip ? ix.push(a, b, a + 1, b, b + 1, a + 1) : ix.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix); g.computeVertexNormals();
  return g;
}

// Paint with a clear coat; mud.js adds the dirt.
export const paintMat = (army) => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: army ? 0.5 : 0.42, metalness: 0.05, clearcoat: army ? 0.3 : 0.8, clearcoatRoughness: army ? 0.45 : 0.16, side: THREE.DoubleSide });

export function buildCar(id, spec, era, sim) {
  if (id === 'gaz66') return buildGaz(spec, era, sim);
  const root = new THREE.Group(), b = new Builder();
  const s = spec, k = s.cabin, xF = s.axleF, xR = s.axleR, R = s.archR, wy = s.wheelR;
  const F = s.front, B = s.rear, Hx = Math.PI / 2;
  // Bonnet and boot follow `top` in the middle and `fender` over the wings.
  const top = (x) => profile(s.top, x), wing = (x) => profile(s.fender ?? s.top, x);
  const plan = (x) => {
    const e = (d, [len, cut]) => { const t = clamp(1 - d / len, 0, 1); return cut * (1 - Math.sqrt(1 - t * t * 0.98)); };
    return s.hw - e(F - x, s.endF) - e(x - B, s.endR);
  };
  // The UAZ is two boxes: a wide tub whose top edge runs level from the front wing to the tail, and a narrower cowl, bonnet and door tops standing on it.
  const army = id === 'uaz', upW = (x) => lerp(k.hwB + 0.005, lerp(0.755, 0.7, smooth(0.95, F, x)), smooth(k.fb - 0.02, 0.98, x));
  const archR = (d, h) => { const p = Math.max(0, h) / (s.arch.F * R), q = Math.abs(d) / R + p / 2.5; return Math.pow(Math.pow(p, 9) + Math.pow(q, 9), 1 / 9); }; // 1 on the edge of its squared-off wheel opening
  const sideZ = (x, y) => {
    if (army) {
      const w = wing(x), rr = 0.06, low = (v) => { const t = (v - 0.75) / 0.4; let f = 0; for (const a of [xF, xR]) f = Math.max(f, s.flare[0] * smooth(1.13, 1.0, archR(x - a, v - wy))); return plan(x) - s.bulge * t * t + f; };
      if (y > w - 0.001) return upW(x); if (y <= w - rr) return low(y);
      const z = low(w - rr), rz = Math.min(0.055, z - upW(x)); return z - rz + rz * Math.sqrt(Math.max(0, 1 - ((y - w + rr) / rr) ** 2)); // rounded shoulder
    }
    const t = (y - 0.58) / 0.45, c = s.crease ? s.crease[1] * Math.max(0, 1 - Math.abs(y - s.crease[0]) / s.crease[2]) * smooth(F, F - 0.4, x) * smooth(B, B + 0.4, x) : 0;
    // Pressed wheel-arch flares, and the Volga's raised rear wing.
    let f = 0; for (const a of [xF, xR]) f = Math.max(f, s.flare[0] * smooth(R + s.flare[1], R, Math.hypot(x - a, y - wy)));
    const hip = s.hip ? s.hip * smooth(-0.42, -0.6, x + (0.95 - y) * 0.35) * smooth(0.97, 0.91, y) : 0;
    return plan(x) * (1 - s.bulge * t * t * (t < 0 ? 0.9 : 0.5)) + c + Math.max(f, hip);
  };
  // Curves the nose and tail in plan and leans them, for the shell and everything fixed to it.
  const warp = (x, y, z) => {
    const q = Math.pow(Math.min(1, Math.abs(z) / s.hw), 2.2);
    return x - smooth(F - 0.42, F, x) * (s.nose[0] * q + s.nose[1] * (y - 0.6)) + smooth(B + 0.42, B, x) * (s.tail[0] * q + s.tail[1] * (y - 0.6));
  };
  const archTop = (a, d) => army ? (() => { let lo = 0, hi = s.arch.F * R; if (archR(d, 0) >= 1) return wy; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; archR(d, m) < 1 ? (lo = m) : (hi = m); } return wy + lo; })() : wy + (a > 0 ? s.arch.F : s.arch.R) * R * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(d) / R, s.arch.p)), 1 / s.arch.p);
  const bottom = (x) => {
    for (const a of [xF, xR]) { const d = x - a; if (Math.abs(d) < R) return Math.max(army && x > xF + 0.2 ? 0.63 : army && x < xR - 0.2 ? 0.58 : s.sill, archTop(a, d)); }
    if (army && x > xF) return 0.63; if (army && x < xR) return 0.58;
    return s.sill + (id === 'niva' ? 0.03 : id === 'volga' ? 0.17 : 0.12) * (smooth(F - 0.5, F, x) + smooth(B + 0.5, B, x));
  };

  // --- Shell ---
  const xs = [];
  for (let i = 0; i <= 110; i++) xs.push(lerp(B, F, i / 110));
  for (const a of [xF, xR]) for (let i = 0; i <= 32; i++) xs.push(a - Math.cos((i / 32) * Math.PI) * R * 0.9999);
  for (const a of [xF, xR]) xs.push(a - R - 0.002, a + R + 0.002);
  // The body is open under the cabin, from behind the rear seat to the windscreen.
  const estate = id === 'uaz' || id === 'niva', rearSeat = estate ? -0.98 : Math.max(k.rt + 0.02, -1.08), hole = [estate ? k.rb + 0.1 : rearSeat - 0.1, k.fb + 0.03];
  xs.push(...hole); xs.sort((p, q) => p - q);
  const qs = [...Array.from({ length: 13 }, (_, i) => 1 - (i + 1) / 13), s.fz[0], s.fz[1], (s.fz[0] + s.fz[1]) / 2].sort((p, q) => q - p);
  const rib = (x, q) => { // pressed creases in the bonnet
    const w = smooth(s.cabin.fb + 0.2, s.cabin.fb + 0.45, x) * smooth(F, F - 0.12, x), g = (o, d) => Math.max(0, 1 - Math.abs(q - o) / d);
    if (army) return 0.012 * smooth(0.95, 1.1, x) * smooth(F - 0.12, F - 0.4, x) * Math.min(1, 3 * g(0.42, 0.08));
    return w * ({ zhiguli: 0.012 * g(0.62, 0.1), niva: 0.014 * smooth(0.09, -0.02, q - lerp(0.42, 0.66, smooth(s.cabin.fb + 0.2, F, x))), volga: 0.02 * g(0, 0.14), pobeda: 0.014 * g(0, 0.16), devyatka: 0.01 * g(0.6, 0.12) }[id] ?? 0);
  };
  const shoulderAt = (x) => { if (army) return [lerp(k.belt - 0.005, top(x) - 0.035, smooth(k.fb, 0.95, x)), lerp(0.03, 0.12, smooth(k.fb, 1.1, x)), upW(x) - s.round[1]]; const yt = wing(x), ry = Math.min(s.round[0], Math.max(0.02, yt - bottom(x) - 0.03)); return [yt, ry, sideZ(x, yt - ry) - s.round[1]]; };
  const deck = (x, q) => { const [yt, , z1] = shoulderAt(x); return [lerp(top(x), yt, smooth(s.fz[0], s.fz[1], q)) + 0.035 * (1 - q * q) + rib(x, q), z1 * q]; };
  const half = (x) => {
    const yb = bottom(x), [yt, ry, z1] = shoulderAt(x), ys = yt - ry, out = [];
    if (army) {
      const w = wing(x), rr = Math.min(0.06, w - yb - 0.02), zl = sideZ(x, w - rr), zi = Math.min(zl - 0.004, z1 + s.round[1]), rz = Math.min(0.055, zl - zi);
      for (let j = 0; j < 30; j++) { const y = lerp(yb, w - rr, j / 30); out.push([y, sideZ(x, y)]); }
      for (let j = 0; j <= 6; j++) { const a = (j / 6) * Hx; out.push([w - rr + rr * Math.sin(a), zl - rz + rz * Math.cos(a)]); }
      for (let j = 0; j < 5; j++) out.push([lerp(w + 0.004, ys, j / 5), zi]);
      for (let j = 0; j <= 8; j++) { const a = (j / 8) * Hx; out.push([ys + ry * Math.sin(a), z1 + s.round[1] * Math.cos(a)]); }
      for (const q of qs) out.push(deck(x, q));
      return out;
    }
    for (let j = 0; j < 22; j++) { const y = lerp(yb, ys, j / 22); out.push([y, sideZ(x, y)]); }
    for (let j = 0; j <= 8; j++) { const a = (j / 8) * Hx; out.push([ys + ry * Math.sin(a), z1 + s.round[1] * Math.cos(a)]); }
    for (const q of qs) out.push(deck(x, q));
    return out;
  };
  const rings = xs.map((x) => { const h = half(x); return [...h, ...h.slice(0, -1).reverse().map(([y, z]) => [y, -z])]; });
  const nr = rings[0].length, HL = (nr + 1) / 2, qAt = (j) => { const m = Math.min(j, nr - 1 - j) - (HL - qs.length); return m < 0 ? 9 : qs[m]; };
  const open = (i, j) => xs[i] >= hole[0] - 1e-6 && xs[i + 1] <= hole[1] + 1e-6 && Math.max(qAt(j), qAt(j + 1)) < 0.93;
  b.warp = warp;
  b.add(toCreasedNormals(grid(xs.length - 1, nr - 1, (u, v) => {
    const i = Math.round(u * (xs.length - 1)); return [xs[i], ...rings[i][Math.round(v * (nr - 1))]];
  }, false, open), 0.6), s.paint, 'paint');
  for (const e of [0, xs.length - 1]) {
    const r = rings[e], cy = (r[0][0] + top(xs[e])) / 2;
    b.add(grid(nr, 8, (u, v) => { const p = r[Math.round(u * nr) % nr]; return [xs[e], lerp(cy, p[0], v), p[1] * v]; }, !!e), s.paint, 'paint');
  }
  // Second colour: Volga's cream roof, the UAZ's canvas top.
  const canvas = army, roofCol = s.second ?? s.paint, topCol = canvas ? s.second : s.paint, topMat = canvas ? 'flat' : 'paint';

  // Wheel wells, arch lips and underside.
  for (const a of [xF, xR]) for (const sg of [1, -1]) {
    const arc = (i, n) => { const d = -Math.cos((i / n) * Math.PI) * R; return [a + d, army || id === 'niva' ? bottom(a + d * 0.9999) : archTop(a, d * 0.9999)]; };
    b.add(grid(28, 1, (u, v) => { const [x, y] = arc(u * 28, 28); return [x, y + 0.004, sg * lerp(s.hw - 0.42, sideZ(x, y) - 0.012, v)]; }), DARK, 'flat');
    b.add(grid(28, 1, (u, v) => { const [x, y] = arc(u * 28, 28); return [x, lerp(army ? Math.min(y, 0.62) : s.sill - 0.04, y + 0.004, v), sg * (s.hw - 0.42)]; }), DARK, 'flat');
    const pts = []; for (let i = 0; i <= 22; i++) { const [x, y] = arc(i, 22); pts.push([x, y, sg * (sideZ(x, y) + 0.003)]); }
    const lip = { niva: [0.02, s.paint, 'paint'], uaz: [0.011, s.paint, 'paint'] }[id] ?? [0.012, s.paint, 'paint'];
    b.tube(pts, ...lip, 6);
  }
  b.warp = null;
  b.box(F - B - 0.5, 0.1, s.hw * (army ? 0.95 : 1.3), (F + B) / 2, s.sill + 0.06, 0, DARK, 'rubber');
  if (!sim) for (const x of [xR, xF]) { b.bar([x, wy, -s.hw + 0.2], [x, wy, s.hw - 0.2], 0.045, DARK, 'rubber'); if (id === 'uaz' || (x === xR && id !== 'devyatka')) b.ball(0.12, x, wy, 0.1, DARK, 'rubber'); }
  b.bar([B - 0.04, s.sill, 0.42], [B + 0.7, s.sill, 0.42], 0.022, 0x4a443f, 'metal');

  // --- Cabin ---
  const P = (u, t, sg, off = 0) => {
    // Follow the body where it narrows or drops away, so a fastback tail lands on the deck.
    const xb = lerp(k.rb, k.fb, u), zb = Math.min(k.hwB, plan(xb) - s.round[1] * 0.75), yb = Math.min(k.belt, top(xb) - 0.015, id === 'pobeda' ? wing(xb) - 0.03 : 9);
    const e = u * 2 - 1, bow = 4 * t * (1 - t) * e * Math.abs(e) * (e > 0 ? s.arc[0] : s.arc[1]);
    const z = lerp(zb, k.hwT, t) + (canvas ? 0.012 : 0.035) * Math.sin(t * Math.PI) + off;
    return [lerp(xb, lerp(k.rt, k.ft, u), t) + bow, lerp(yb, k.roof, t), sg * z];
  };
  const patch = (b0, b1, t0, t1, y0, y1, off, col, mat) => { // u at the belt (b) and the roof (t)
    for (const sg of [1, -1]) b.add(grid(6, 8, (i, j) => { const t = lerp(y0, y1, j); return P(lerp(lerp(b0, t0, t), lerp(b1, t1, t), i), t, sg, off); }, sg > 0), col, mat);
  };
  const tr = canvas ? 0.8 : 0.9, br = canvas ? 0.13 : 0.05, modern = id === 'devyatka' || id === 'niva' || canvas;
  const trim = modern ? [DARK, 'rubber'] : [CHROME, 'chrome'];
  let prev = [0, 0];
  k.wins.forEach((w, i) => {
    if (canvas && !i) { prev = [w[0] - 0.034, w[2] - 0.034]; }
    const black = id === 'devyatka' && i === 2; // blacked-out door pillar
    patch(prev[0], w[0], prev[1], w[2], 0, 1, 0, black ? 0x17181a : s.paint, black ? 'flat' : 'paint'); prev = [w[1], w[3]];
  });
  patch(prev[0], 1, prev[1], 1, 0, 1, 0, s.paint, 'paint');
  k.wins.forEach((w, wi) => {
    patch(w[0], w[1], w[2], w[3], tr, 1, 0, canvas ? s.paint : roofCol, 'paint');
    patch(w[0], w[1], w[2], w[3], 0, br, 0, s.paint, 'paint');
    patch(w[0], w[1], w[2], w[3], br, tr, -0.012, k.tint, 'glass');
    const pt = (i, t, sg, off = 0) => P(lerp(lerp(w[0], w[2], t), lerp(w[1], w[3], t), i), t, sg, off);
    const ri = s.rc / ((w[1] - w[0]) * (k.fb - k.rb)), rt = s.rc / (k.roof - k.belt);
    const corners = [[0, br, 1, 1], [1, br, -1, 1], [1, tr, -1, -1], [0, tr, 1, -1]];
    // Rounded corners: fill between the square opening and an arc, then run the seal round it.
    const ring = corners.map(([i, t, di, dt], n) => Array.from({ length: 6 }, (_, m) => { const an = (m / 5) * Hx, [p, q] = n % 2 ? [Math.sin(an), Math.cos(an)] : [Math.cos(an), Math.sin(an)]; return [i + di * ri * (1 - (n % 2 ? q : p)) * 1, t + dt * rt * (1 - (n % 2 ? p : q))]; }));
    for (const sg of [1, -1]) {
      corners.forEach(([i, t], n) => { const pos = []; for (let m = 0; m < 5; m++) pos.push(...pt(i, t, sg), ...pt(...ring[n][m], sg), ...pt(...ring[n][m + 1], sg)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.add(g, t === tr && !canvas ? roofCol : s.paint, 'paint'); });
      const order = ring.flatMap((r) => r).map(([i, t]) => [i, t, Math.atan2((t - (br + tr) / 2) / (tr - br), i - 0.5)]).sort((p, q) => p[2] - q[2]);
      b.loop(order.map(([i, t]) => pt(i, t, sg, 0.003)), modern ? 0.009 : 0.0085, ...trim);
      // Quarter-light in the front door.
      if (canvas) b.bar(pt(wi ? 0.68 : 0.42, br, sg), pt(wi ? 0.66 : 0.46, tr, sg), 0.009, s.paint, 'paint');
      else if (id === 'volga' && !wi) b.bar(pt(0.2, br, sg), pt(0.24, tr, sg), 0.008, ...trim);
      else if (wi === k.wins.length - 1 && id !== 'devyatka') b.bar(pt(0.74, br, sg), pt(0.7, tr, sg), 0.008, ...trim);
    }
  });
  // Windscreen and rear glass, slightly bowed.
  const bowS = canvas ? 0.012 : 0.07;
  const scr = (u, v, t, zf, off) => { const p = P(u, t, 1), dir = u ? 1 : -1; return [p[0] + dir * (bowS * (1 - v * v) + off), p[1] + off * 0.5, v * p[2] * zf]; };
  const screen = (u, y0, y1, zf, off, col, mat) => b.add(grid(12, 8, (i, j) => scr(u, i * 2 - 1, lerp(y0, y1, j), zf, off), !u), col, mat);
  const seal = (u, y0, y1, zf, off, r, col, mat) => {
    // A superellipse gives a rounded rectangle in one smooth pass.
    const pw = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.28), pts = [];
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; pts.push(scr(u, pw(Math.cos(a)), (y0 + y1) / 2 + pw(Math.sin(a)) * (y1 - y0) / 2, zf, off)); }
    b.loop(pts, r, col, mat);
  };
  const rw = { pobeda: [0.55, 0.87, 0.75], uaz: [0.34, 0.76, 0.5], volga: [0.2, 0.85, 0.8], zhiguli: [0.15, 0.86, 0.84], niva: [0.14, 0.85, 0.84], devyatka: [0.12, 0.88, 0.86] }[id];
  // Rear panel with a real window cut in it, for the two cars whose rear glass is much smaller than the panel around it.
  const panel = (u, y0, y1, zf, mat, col, inside) => {
    const ring = (off) => (i, j) => { const a = (i % 1) * 8, e = Math.floor(a / 2), q = a - e * 2 - 1, [X, Y] = [[1, q], [-q, 1], [-1, -q], [q, -1]][e], m = Math.pow(Math.abs(X) ** 7.14 + Math.abs(Y) ** 7.14, -1 / 7.14); return scr(u, lerp(X * m * zf, X, j), lerp((y0 + y1) / 2 + (Y * m * (y1 - y0)) / 2, (Y + 1) / 2, j), 1, off); };
    b.add(grid(80, 5, ring(0), !!u), col, mat); b.add(grid(80, 5, ring(-0.014), !u), inside, 'flat'); screen(u, y0, y1, zf, u ? 0 : 0.004, k.tint, 'glass');
  };
  if (canvas) panel(1, 0.13, 0.87, 0.915, 'paint', s.paint, s.paint); else screen(1, 0.05, 0.93, 0.955, 0, k.tint, 'glass');
  if (!canvas) screen(1, 0.9, 1, 1, 0.004, roofCol, 'paint'); if (!canvas) screen(1, 0, 0.07, 1, 0.004, s.paint, 'paint');
  if (id === 'pobeda') {
    panel(0, 0.55, 0.87, 0.75, 'paint', s.paint, 0xb9b2a0); seal(0, 0.55, 0.87, 0.75, 0.02, 0.012, CHROME, 'chrome');
    b.tube([0.05, 0.35, 0.65, 0.95].map((t) => scr(1, 0, t, 1, 0.004)), 0.011, CHROME, 'chrome');
  } else if (canvas) {
    panel(0, 0.34, 0.76, 0.5, topMat, roofCol, 0x4f4a40); seal(0, 0.34, 0.76, 0.5, 0.012, 0.012, 0x4b453b, 'flat');
    b.tube([0.1, 0.5, 0.9].map((t) => scr(1, 0, t, 1, 0.004)), 0.015, s.paint, 'paint');
  } else {
    panel(0, ...rw, 'paint', s.paint, 0x8d887c); seal(0, ...rw, 0.014, 0.013, ...trim);
  }
  const rearWin = [...scr(0, 1, (rw[0] + rw[1]) / 2, rw[2], 0), (k.roof - k.belt) * (rw[1] - rw[0])]; // middle of the right-hand edge, and height
  if (canvas) seal(1, 0.13, 0.87, 0.915, 0.004, 0.01, DARK, 'rubber'); else seal(1, 0.06, 0.91, 0.945, 0.005, 0.011, ...trim);
  for (const u of [0, 1]) for (const sg of [1, -1]) {
    const pts = []; for (let i = 0; i <= 8; i++) pts.push(P(u, i / 8 * 0.965, sg, -0.014));
    b.tube(pts, canvas && !u ? 0.034 : id === 'pobeda' && !u ? 0.014 : 0.028, canvas && !u ? roofCol : s.paint, canvas && !u ? topMat : 'paint', 8);
  }
  if (canvas) {
    // One loose sheet: over the bows, down to the tops of the doors, and right down the sides behind them. Folds hang from the bows.
    const uD = k.wins[0][0] - 0.03, tD = k.wins[0][2] - 0.03, bows = [0, 0.3, 0.62, 1], cloth = (x, y, z) => (noise(x * 5.5 + 3, y * 2.2 + 5) - 0.5) * 0.03 + (noise(x * 17, y * 5 + z * 3) - 0.5) * 0.011;
    b.add(grid(72, 64, (u, v) => {
      const w = v * 2 - 1, aw = Math.abs(w), sg = Math.sign(w) || 1, e = u * 2 - 1, U = lerp(-0.012, 1.0, u);
      let g = 1; for (let i = 0; i < 3; i++) if (u >= bows[i] && u <= bows[i + 1]) g = 1 - 4 * ((u - bows[i]) / (bows[i + 1] - bows[i]) - 0.5) ** 2;
      if (aw <= 0.8) { const q = w / 0.8, x = lerp(k.rt, k.ft + 0.02, U), z = q * (k.hwT + 0.016), edge = 1 - Math.abs(q) ** 3.2; return [x, k.roof + 0.006 + edge * (s.crown * (1 - Math.abs(e) ** 5 * 0.75) - 0.02 * g * (1 - 0.4 * q * q)) + cloth(x, z + 9, 0) * 0.6 * edge * (1 - Math.abs(e) ** 8), z]; }
      const t = lerp(1, 0.9, (aw - 0.8) / 0.2), p = P(clamp(U, 0, 1), t, sg, 0.017 + Math.max(0, cloth(U * 2.6, t, sg)) * smooth(1, 0.94, t)); return [p[0] + (U < 0 ? -0.02 : 0), p[1], p[2]];
    }, true), roofCol, topMat);
    for (const sg of [1, -1]) {
      b.add(grid(40, 26, (i, j) => { const t = lerp(-0.035, 0.93, j), u = lerp(-0.004, lerp(uD, tD, clamp(t, 0, 1)), i), h = Math.sin(clamp(t, 0, 1) * Math.PI), p = P(u, t, sg, 0.02 + (cloth(u * 2.6, t * 0.5, sg) + 0.01 * Math.sin(u * 44 + t * 3)) * (0.35 + h) * smooth(0, 0.03, i) + 0.004 * (j < 0.05)); return p; }, sg > 0), roofCol, topMat);
      b.tube([0, 0.3, 0.6, 0.93].map((t) => P(lerp(uD, tD, t), t, sg, 0.024)), 0.006, 0x4b453b, 'flat', 5);
      b.tube(Array.from({ length: 14 }, (_, i) => P(lerp(tD, 1, i / 13), 0.9, sg, 0.021)), 0.005, 0x4b453b, 'flat', 5);
      for (let i = 0; i < 5; i++) { const q = P(lerp(0.03, uD - 0.03, i / 4), 0.0, sg, 0.03); b.cyl(0.011, 0.011, 0.012, q[0], q[1] - 0.01, q[2], DARK, 'metal', Hx, 0, 0, 10); }
    }
    b.bar([k.ft + 0.022, k.roof - 0.008, -k.hwT], [k.ft + 0.022, k.roof - 0.008, k.hwT], 0.02, s.paint, 'paint', 8); // windscreen header
  } else {
  b.add(grid(26, 18, (u, v) => {
    const q = v * 2 - 1, e = u * 2 - 1, bow = bowS * (1 - q * q) * Math.sign(e) * Math.pow(Math.abs(e), 3);
    return [lerp(k.rt - 0.02, k.ft + 0.02, u) + bow, k.roof + s.crown * (1 - Math.pow(Math.abs(q), 2.8)) * (1 - Math.pow(Math.abs(e), 3.4)) + 0.004, q * (k.hwT + 0.012)];
  }, true), roofCol, topMat);
  }
  // Rain gutters.
  if (id !== 'devyatka' && !canvas) for (const sg of [1, -1]) b.tube([0.02, 0.25, 0.5, 0.75, 0.98].map((u) => P(u, 0.985, sg, 0.014)), 0.011, id === 'volga' ? CHROME : roofCol, id === 'volga' ? 'chrome' : 'paint');

  const sx = Math.min(-0.12, k.fb - 0.86), dz = -0.35;

  // --- Trim shared by everyone ---
  const line = (pts, r = 0.0045, c = 0x0c0c0c, m = 'rubber') => { for (const sg of [1, -1]) b.tube(pts.map(([x, y]) => [x, y, sg * (sideZ(x, y) + 0.0015)]), r, c, m, 4); };
  const vert = (x, y0, y1) => { const a = []; for (let i = 0; i <= 20; i++) a.push([x, lerp(y0, y1, i / 20)]); return a; };
  const uX = (u) => lerp(k.rb, k.fb, u);
  const shoulder = k.belt - s.round[0] * 0.55, plain = id === 'devyatka' || canvas;
  const mid = k.wins.length > 1 ? k.wins[k.wins.length - 2][1] + 0.015 : 0;
  const doorF = uX(0.975), doorM = uX(mid), doorR = uX(k.wins[Math.max(0, k.wins.length - 2)][0] - 0.012);
  const doors = id === 'niva' ? [doorF, doorM] : [doorF, doorM, doorR];
  const cutR = R + 0.055, yS = s.sill + 0.06;
  let foot = doorM;
  if (id === 'niva') line(vert(doorM, yS, shoulder));
  else { // the rear door is notched round the wheel arch
    const a0 = Math.acos(clamp((doorR - xR) / cutR, -1, 1)), a1 = Math.asin((yS - wy) / cutR), p = [], yA = wy + Math.sin(a0) * cutR;
    for (let i = 0; i < 16; i++) p.push([doorR, lerp(shoulder, yA, i / 16)]);
    for (let i = 0; i <= 10; i++) { const a = lerp(a0, a1, i / 10); p.push([xR + Math.cos(a) * cutR, wy + Math.sin(a) * cutR]); }
    foot = p[p.length - 1][0]; line(p); line(vert(doorM, yS, shoulder));
  }
  line(vert(doorF, yS, shoulder)); line([[foot, yS], [doorM, yS], [doorF, yS]]);
  doors.slice(0, -1).forEach((x, i) => {
    const hx = doors[i + 1] + 0.14, y = shoulder - 0.07;
    for (const sg of [1, -1]) b.box(0.15, 0.022, 0.025, hx, y, sg * (sideZ(hx, y) + 0.022), canvas ? 0x34382a : plain ? DARK : CHROME, canvas ? 'metal' : plain ? 'rubber' : 'chrome');
  });
  // Bonnet and boot shut lines, drawn on the deck surface.
  b.warp = warp;
  const across = (x, q) => b.tube(Array.from({ length: 9 }, (_, i) => { const v = (i / 4 - 1) * q, [y, z] = deck(x, Math.abs(v)); return [x, y + 0.001, Math.sign(v) * z]; }), 0.0045, 0x0c0c0c, 'rubber', 4);
  const along = (x0, x1, q) => { for (const sg of [1, -1]) b.tube(Array.from({ length: 9 }, (_, i) => { const x = lerp(x0, x1, i / 8), [y, z] = deck(x, q); return [x, y + 0.001, sg * z]; }), 0.0045, 0x0c0c0c, 'rubber', 4); };
  const lid = { pobeda: 0.6, volga: 0.74, zhiguli: 0.93, niva: 0.985, devyatka: 0.95, uaz: 0.8 }[id];
  if (army) { across(0.93, 1); for (const sg of [1, -1]) b.tube(Array.from({ length: 12 }, (_, i) => { const x = lerp(0.93, F - 0.01, i / 11); return [x, wing(Math.min(x, 1.7)) + 0.018, sg * (upW(x) + 0.001)]; }), 0.005, 0x0c0c0c, 'rubber', 4); }
  else { across(k.fb + 0.17, lid); along(k.fb + 0.17, F - 0.03, lid); }
  if (k.rb - B > 0.5 && id !== 'pobeda') { across(k.rb - 0.1, 0.86); along(k.rb - 0.1, B + 0.02, 0.86); }
  b.warp = null;
  // Air intake slots at the base of the windscreen.
  if (id !== 'uaz') for (let i = -6; i <= 6; i++) { const x = k.fb + 0.11, z = i * 0.075, [y] = deck(x, Math.abs(z) / 0.75); b.box(0.035, 0.006, 0.05, x + 0.03 * (1 - (i / 7) ** 2), y + 0.004, z, 0x0c0c0c, 'rubber'); }
  // Wipers and mirrors.
  if (!canvas) for (const v of [-0.62, 0.12]) { // parked along the foot of the glass
    const p = (dv, t, off) => scr(1, v + dv, t, 0.945, off), tip = p(0.3, 0.125, 0.026);
    b.ball(0.014, ...p(0, 0.03, 0.02), DARK, 'rubber'); b.bar(p(0, 0.03, 0.026), tip, 0.006, DARK, 'rubber'); b.tube([p(0.02, 0.1, 0.016), p(0.3, 0.115, 0.016), p(0.6, 0.1, 0.016)], 0.0055, DARK, 'rubber', 5);
  }
  if (!canvas) for (const z of id === 'devyatka' || id === 'niva' ? [-1, 1] : [-1]) {
    if (!modern) b.ball(0.06, k.fb - 0.12, k.belt + 0.09, z * (k.hwB + 0.14), CHROME, 'chrome', 0.45, 1, 1, 18);
    else b.box(0.05, 0.1, 0.16, k.fb - 0.12, k.belt + 0.09, z * (k.hwB + 0.14), DARK, 'rubber');
    b.bar([k.fb - 0.12, k.belt - 0.01, z * (k.hwB - 0.02)], [k.fb - 0.12, k.belt + 0.07, z * (k.hwB + 0.12)], 0.008, DARK, 'rubber');
  }

  // --- Faces ---
  const lampR = (x, y, z, r) => {
    b.cyl(r, r * 1.02, 0.07, x, y, z, CHROME, 'chrome', 0, 0, Math.PI / 2, 24);
    b.ball(r * 0.9, x + 0.02, y, z, 0xe9e4d2, 'lamp', 0.34, 1, 1, 22);
    b.add(new THREE.TorusGeometry(r * 0.96, r * 0.1, 8, 30), CHROME, 'chrome', x + 0.034, y, z, 0, Hx);
  };
  const bumper = (x, y, w, h, d, col, mat, wrap, bow = 0.05, e = 0.5) => {
    const dir = Math.sign(x), pts = [], N = 56, pw = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
    for (let i = 0; i <= 30; i++) { const t = (i / 30) * Math.PI, c = Math.cos(t), q = pw(c, e); pts.push([x - dir * (wrap * (1 - pw(Math.sin(t), e)) + bow * q * q), y, -q * w]); }
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    const g = new THREE.TubeGeometry(c, N, 1, 12); // unit tube squashed to a blade section
    const pos = g.attributes.position, ctr = new THREE.Vector3();
    for (let i = 0; i <= N; i++) { c.getPointAt(i / N, ctr); for (let j = 0; j <= 12; j++) { const n = i * 13 + j; pos.setXYZ(n, ctr.x + (pos.getX(n) - ctr.x) * d, ctr.y + (pos.getY(n) - ctr.y) * h, ctr.z + (pos.getZ(n) - ctr.z) * d); } }
    g.computeVertexNormals(); b.add(g, col, mat);
    for (const e of [pts[0], pts[30]]) b.ball(1, ...e, col, mat, d * 0.98, h * 0.98, d * 0.98, 12);
  };
  const plate = (x, y, w = 0.5, z = 0) => {
    const black = id === 'pobeda' || id === 'volga' || id === 'zhiguli' || canvas;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.115), new THREE.MeshStandardMaterial({ roughness: 0.6,
      map: text(s.plate, { w: 512, h: 118, bg: black ? '#141414' : '#e9e8e0', fg: black ? '#efeee6' : '#1a1a1a', font: '700 88px Arial', border: 5 }) }));
    m.position.set(x, y, z); m.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2; root.add(m);
  };
  // Everything from here to the bumpers is bent to match the nose and tail.
  const hbar = (x, y, w, r, col = CHROME, mat = 'chrome', lift = 0) => b.tube(Array.from({ length: 11 }, (_, i) => { const q = i / 5 - 1; return [x, y + lift * (1 - q * q), q * w]; }), r, col, mat, 8);
  const both = (f) => { f(1); f(-1); };
  const horn = (x, y, z, r = 0.042) => { for (const o of [F + x, B - x]) both((sg) => b.ball(r, o, y, sg * z, CHROME, 'chrome', 0.95, 2.5, 0.95, 16)); };
  const bump = (o, y, w, h, d, col, mat, wrap, bow, e) => { b.warp = null; bumper(F + o, y, w, h, d, col, mat, wrap, bow, e); bumper(B - o, y, w, h, d, col, mat, wrap, bow, e); };
  // Round-ended slot or lamp, and a rounded frame, facing along x.
  const pill = (x, y, z, w, h, col, mat, depth = 0.02) => { const g = new THREE.CapsuleGeometry(h, Math.max(0.001, 2 * (w - h)), 6, 14); g.scale(depth / h, 1, 1); b.add(g, col, mat, x, y, z, Hx); };
  const frame = (x, y, z, w, h, r, col, mat, e = 0.3) => { const p = [], pw = (v) => Math.sign(v) * Math.pow(Math.abs(v), e); for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.2832; p.push([x, y + pw(Math.sin(a)) * h, z + pw(Math.cos(a)) * w]); } b.loop(p, r, col, mat, 6); };
  // Headlamp housing that runs back into the wing.
  const pod = (x, y, z, r, len) => b.ball(r, x, y, z, s.paint, 'paint', len, 1, 1, 28);
  const winged = (x, y, w) => { b.box(0.016, 0.014, w, x, y, 0, CHROME, 'chrome'); b.box(0.02, 0.055, 0.05, x + 0.004, y + 0.012, 0, 0x9c1a16, 'lens'); frame(x + 0.012, y + 0.012, 0, 0.028, 0.03, 0.005, CHROME, 'chrome', 0.6); };
  const filler = (x, y) => { const p = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; const X = x + Math.cos(a) * 0.07, Y = y + Math.sin(a) * 0.07; p.push([X, Y, sideZ(X, Y) + 0.002]); } b.loop(p, 0.0045, 0x0c0c0c, 'rubber', 4); };
  b.warp = warp;
  if (id === 'pobeda') {
    // Stepped grille: a narrow stack under the bonnet lip, then three broad bars below it.
    b.box(0.03, 0.15, 0.4, F - 0.004, 0.8, 0, DARK, 'rubber'); b.box(0.03, 0.18, 1.03, F - 0.004, 0.625, 0, DARK, 'rubber');
    [[0.875, 0.17], [0.825, 0.19], [0.775, 0.215]].forEach(([y, w]) => hbar(F + 0.02, y, w, 0.0155));
    [[0.715, 0.53], [0.645, 0.555], [0.575, 0.545]].forEach(([y, w]) => hbar(F + 0.024, y, w, 0.0225)); hbar(F + 0.016, 0.52, 0.5, 0.011);
    both((sg) => { pod(F - 0.25, 0.83, sg * 0.63, 0.142, 1.8); lampR(F - 0.03, 0.83, sg * 0.63, 0.1); pill(F + 0.03, 0.645, sg * 0.635, 0.065, 0.034, CHROME, 'chrome', 0.03); pill(F + 0.05, 0.645, sg * 0.635, 0.05, 0.022, 0xe8d9b0, 'lens', 0.02); });
    b.box(0.02, 0.075, 0.045, F + 0.02, 0.935, 0, 0xa01818, 'lens'); frame(F + 0.026, 0.935, 0, 0.026, 0.042, 0.005, CHROME, 'chrome', 0.6);
    b.tube([[F - 0.03, 0.985, 0], [F - 0.16, top(F - 0.16) + 0.052, 0], [F - 0.42, top(F - 0.42) + 0.052, 0]], 0.0095, CHROME, 'chrome');
    // Small oblong tail lamps on the wings; T-handle and number lamp on the boot lid.
    both((sg) => { pill(B + 0.03, 0.69, sg * 0.56, 0.062, 0.036, CHROME, 'chrome', 0.045); pill(B + 0.004, 0.69, sg * 0.56, 0.048, 0.024, 0x9c1410, 'tail', 0.035); });
    b.warp = null; { const h = scr(0, 0, 0.27, 0.95, 0.014), g = scr(0, 0, 0.15, 0.95, 0.02); b.bar(h, g, 0.009, CHROME, 'chrome'); b.box(0.02, 0.014, 0.17, h[0], h[1], 0, CHROME, 'chrome'); b.ball(0.045, g[0] - 0.005, g[1] - 0.015, 0, 0x2b3a52, 'lens', 0.7, 0.55, 2.6, 16); }
    b.tube([-0.8, -0.72, -0.4, 0, 0.4, 0.72, 0.8].map((v) => scr(0, v, 0.48 - (Math.abs(v) > 0.75 ? 0.05 : 0), 0.95, 0.003)), 0.0045, 0x0c0c0c, 'rubber', 4);
    both((sg) => b.tube([0.43, 0.32, 0.2, 0.1, 0.02].map((t) => scr(0, sg * 0.8, t, 0.95, 0.003)), 0.0045, 0x0c0c0c, 'rubber', 4));
    both((sg) => b.box(0.17, 0.02, 0.01, 0.86, 1.0, sg * (sideZ(0.86, 0.9) - 0.022), CHROME, 'chrome'));
    bump(0.13, 0.42, 0.83, 0.066, 0.026, CHROME, 'chrome', 0.3, 0.07); bump(0.137, 0.42, 0.82, 0.012, 0.028, CHROME, 'chrome', 0.3, 0.07); horn(0.16, 0.45, 0.36);
    plate(F + 0.2, 0.41, 0.46); plate(B - 0.02, 0.56, 0.44);
  } else if (id === 'volga') {
    // Third-series "whale mouth": bulging upright slats in an opening that droops at the ends, under a chrome moustache.
    const mouth = (q) => 0.785 - 0.115 * Math.abs(q) ** 3.2, foot0 = (q) => 0.548 + 0.02 * Math.abs(q) ** 4, W = 0.635;
    for (let i = -20; i <= 20; i++) {
      const q = i / 20.6, y0 = foot0(q), y1 = mouth(q), z = q * W, h = y1 - y0;
      b.box(0.03, h, 0.034, F + 0.004, (y0 + y1) / 2, z, DARK, 'rubber');
      b.tube([[F + 0.018, y0 + 0.006, z], [F + 0.04, y0 + h * 0.3, z], [F + 0.046, y0 + h * 0.62, z], [F + 0.03, y1 - 0.006, z]], 0.0088, 0xdfe3e3, 'chrome', 6);
    }
    const arc = (f, x, k0, k1 = 1) => Array.from({ length: 25 }, (_, i) => { const q = (i / 12 - 1) * k1; return [F + x, f(q) + k0, q * W]; });
    b.tube(arc(mouth, 0.034, 0.012, 1.05), 0.023, CHROME, 'chrome', 10); b.tube(arc(foot0, 0.026, -0.006, 1.02), 0.013, CHROME, 'chrome', 8);
    both((sg) => {
      pod(F - 0.21, 0.885, sg * 0.71, 0.13, 1.9); lampR(F - 0.01, 0.885, sg * 0.71, 0.095);
      b.add(new THREE.TorusGeometry(0.106, 0.017, 10, 36), CHROME, 'chrome', F + 0.006, 0.888, sg * 0.71, 0, Hx); // deep rim, peaked at the top
      b.ball(0.06, F + 0.01, 0.985, sg * 0.71, CHROME, 'chrome', 0.75, 0.24, 1.05, 16);
      pill(F + 0.012, 0.655, sg * 0.755, 0.088, 0.04, CHROME, 'chrome', 0.045); pill(F + 0.034, 0.655, sg * 0.745, 0.062, 0.026, 0xe8e2d0, 'lens', 0.034); pill(F + 0.03, 0.655, sg * 0.802, 0.024, 0.0235, 0xe08a2c, 'lens', 0.034);
      b.cyl(0.024, 0.027, 0.014, F - 0.42, 0.86, sg * (sideZ(F - 0.42, 0.86) + 0.004), 0xe08a2c, 'lens', Hx, 0, 0, 16);
    });
    // Badge with chrome wings on the lip of the bonnet.
    both((sg) => b.ball(0.05, F + 0.012, 0.888, sg * 0.062, CHROME, 'chrome', 0.18, 0.2, 1.3, 14)); b.ball(0.03, F + 0.02, 0.89, 0, 0x9c1a16, 'lens', 0.35, 1, 0.85, 16); b.add(new THREE.TorusGeometry(0.029, 0.005, 8, 24), CHROME, 'chrome', F + 0.018, 0.89, 0, 0, Hx);
    // The leaping deer on its spear.
    const dy = top(F - 0.24) + 0.062;
    b.warp = null; b.tube([[F - 0.72, top(F - 0.72) + 0.06, 0], [F - 0.4, top(F - 0.4) + 0.062, 0], [F - 0.13, dy - 0.012, 0]], 0.012, CHROME, 'chrome', 8);
    b.ball(0.024, F - 0.27, dy + 0.066, 0, CHROME, 'chrome', 3, 0.95, 0.75, 16); // body
    b.tube([[F - 0.22, dy + 0.072, 0], [F - 0.17, dy + 0.1, 0], [F - 0.145, dy + 0.13, 0]], 0.012, CHROME, 'chrome', 7); b.ball(0.0135, F - 0.128, dy + 0.134, 0, CHROME, 'chrome', 1.7, 0.85, 0.8);
    both((sg) => { b.tube([[F - 0.142, dy + 0.142, sg * 0.004], [F - 0.175, dy + 0.168, sg * 0.013], [F - 0.225, dy + 0.172, sg * 0.017]], 0.0042, CHROME, 'chrome', 5); b.tube([[F - 0.21, dy + 0.058, sg * 0.007], [F - 0.165, dy + 0.055, sg * 0.007], [F - 0.135, dy + 0.03, sg * 0.007]], 0.006, CHROME, 'chrome', 5); b.tube([[F - 0.33, dy + 0.06, sg * 0.007], [F - 0.375, dy + 0.035, sg * 0.007], [F - 0.42, dy + 0.012, sg * 0.007]], 0.0068, CHROME, 'chrome', 5); });
    b.warp = warp;
    // Tall lamps capping the rear wings: a chrome shell pointed at the top, red glass, clear lens at the foot.
    both((sg) => { b.ball(0.07, B + 0.035, 0.815, sg * 0.755, CHROME, 'chrome', 0.85, 2.6, 0.78, 20); b.ball(0.057, B - 0.002, 0.865, sg * 0.755, 0x9c1410, 'tail', 0.8, 1.75, 0.76, 18); b.ball(0.045, B + 0.002, 0.735, sg * 0.755, 0xe8dcc0, 'lens', 0.75, 1.1, 0.85, 14); b.cyl(0.018, 0.018, 0.02, B - 0.045, 0.83, sg * 0.755, 0x9c1410, 'lens', 0, 0, Hx, 14); });
    both((sg) => b.ball(0.05, B - 0.004, 0.885, sg * 0.075, CHROME, 'chrome', 0.2, 0.22, 1.7, 14)); b.ball(0.03, B - 0.012, 0.885, 0, 0x9c1a16, 'lens', 0.35, 0.9, 1, 16); b.box(0.03, 0.05, 0.018, B - 0.014, 0.84, 0, CHROME, 'chrome');
    line([[xR + R + 0.05, yS - 0.03], [0, yS - 0.03], [xF - R - 0.05, yS - 0.03]], 0.017, CHROME, 'chrome');
    both((sg) => b.box(0.17, 0.012, 0.01, 1.1, 0.95, sg * (sideZ(1.1, 0.95) - 0.004), CHROME, 'chrome'));
    // Plain blades, no overriders on this series.
    b.warp = null; for (const [y, w, h, d, o] of [[0.455, 0.93, 0.075, 0.03, 0], [0.433, 0.92, 0.012, 0.032, 0.008]]) { bumper(F + 0.085 + o, y, w, h, d, CHROME, 'chrome', 0.36, 0.09); bumper(B - 0.1 - o, y, w, h, d, CHROME, 'chrome', 0.42, 0.07); }
    plate(F + 0.127, 0.4); plate(B - 0.02, 0.745);
  } else if (id === 'zhiguli') {
    // Full-width chrome grille of fine bars, round lamps at the very edges.
    b.box(0.03, 0.2, 1.1, F, 0.69, 0, DARK, 'rubber');
    for (let i = 0; i < 9; i++) hbar(F + 0.018, 0.61 + i * 0.02, 0.545, 0.0042);
    for (let i = -5; i <= 5; i++) b.box(0.02, 0.18, 0.004, F + 0.012, 0.69, i * 0.092, 0x55585a, 'metal');
    frame(F + 0.016, 0.69, 0, 0.55, 0.1, 0.008, CHROME, 'chrome', 0.12);
    b.box(0.02, 0.075, 0.05, F + 0.03, 0.69, 0, 0x7a1512, 'lens'); frame(F + 0.04, 0.69, 0, 0.026, 0.04, 0.005, CHROME, 'chrome');
    both((sg) => { lampR(F + 0.022, 0.69, sg * 0.647, 0.092); b.box(0.035, 0.04, 0.11, F + 0.012, 0.545, sg * 0.63, 0xe8e2d0, 'lens'); b.box(0.036, 0.04, 0.045, F + 0.013, 0.545, sg * 0.675, 0xe39a4a, 'lens'); b.cyl(0.024, 0.026, 0.014, F - 0.3, 0.74, sg * (sideZ(F - 0.3, 0.74) + 0.003), 0xe08a2c, 'lens', Hx, 0, 0, 16); });
    // Low, wide tail lamps: red with an amber outer end in a chrome rim.
    both((sg) => { b.box(0.03, 0.105, 0.29, B + 0.002, 0.72, sg * 0.57, CHROME, 'chrome'); b.box(0.045, 0.085, 0.175, B - 0.003, 0.72, sg * 0.525, 0x9c1410, 'tail'); b.box(0.045, 0.085, 0.085, B - 0.003, 0.72, sg * 0.66, 0xd9822b, 'lens'); b.box(0.03, 0.04, 0.09, B - 0.002, 0.6, sg * 0.6, 0xded8c8, 'lens'); });
    b.box(0.03, 0.022, 0.2, B - 0.014, 0.82, 0, CHROME, 'chrome');
    line([[foot + 0.02, yS - 0.025], [0, yS - 0.025], [xF - R - 0.05, yS - 0.025]], 0.007, CHROME, 'chrome');
    { const y = 0.79, X = -1.74; line([[X - 0.065, y - 0.055], [X - 0.065, y + 0.055], [X + 0.065, y + 0.055], [X + 0.065, y - 0.055], [X - 0.065, y - 0.055]].flatMap((p, i, a) => i < 4 ? [p, [lerp(p[0], a[i + 1][0], 0.5), lerp(p[1], a[i + 1][1], 0.5)]] : [p])); }
    bump(0.11, 0.45, 0.82, 0.05, 0.026, CHROME, 'chrome', 0.3, 0.04); horn(0.14, 0.45, 0.42, 0.034);
    both((sg) => { for (const o of [F + 0.176, B - 0.176]) b.ball(0.016, o, 0.45, sg * 0.42, DARK, 'rubber', 0.5, 4, 1); });
    plate(F + 0.15, 0.39); plate(B - 0.012, 0.69, 0.46);
  } else if (id === 'niva') {
    b.box(0.03, 0.2, 1.1, F, 0.765, 0, DARK, 'rubber');
    for (let i = 0; i < 9; i++) hbar(F + 0.014, 0.686 + i * 0.0198, 0.54, 0.0042, 0x8b9094, 'metal'); for (let i = -6; i <= 6; i++) if (i) b.box(0.03, 0.17, 0.006, F + 0.014, 0.765, i * 0.083, 0x5d6165, 'metal');
    b.box(0.03, 0.07, 0.045, F + 0.014, 0.765, 0, 0x7a1512, 'lens'); frame(F + 0.03, 0.765, 0, 0.024, 0.037, 0.005, CHROME, 'chrome'); frame(F + 0.016, 0.765, 0, 0.55, 0.1, 0.007, 0x2a2c2f, 'rubber', 0.12);
    both((sg) => { lampR(F + 0.014, 0.765, sg * 0.645, 0.09); b.box(0.06, 0.062, 0.2, F - 0.006, 0.888, sg * 0.655, DARK, 'rubber'); b.box(0.065, 0.05, 0.11, F - 0.004, 0.888, sg * 0.69, 0xe08a2c, 'lens'); b.box(0.065, 0.05, 0.065, F - 0.004, 0.888, sg * 0.6, 0xece8da, 'lens'); b.box(0.075, 0.03, 0.014, F - 0.2, 0.86, sg * (sideZ(F - 0.2, 0.86) + 0.004), 0xe08a2c, 'lens'); });
    // Wide lamps either side of the plate: amber, red, then the clear reversing lens.
    both((sg) => { b.box(0.03, 0.125, 0.33, B + 0.003, 0.765, sg * 0.555, DARK, 'rubber'); b.box(0.045, 0.105, 0.09, B - 0.004, 0.765, sg * 0.665, 0xd9822b, 'lens'); b.box(0.045, 0.105, 0.14, B - 0.004, 0.765, sg * 0.545, 0x9c1410, 'tail'); b.box(0.045, 0.105, 0.065, B - 0.004, 0.765, sg * 0.435, 0xd8d3c8, 'lens'); b.box(0.09, 0.03, 0.014, B + 0.22, 0.86, sg * (sideZ(B + 0.22, 0.86) + 0.004), 0x9c1410, 'lens'); });
    b.box(0.025, 0.02, 0.2, B - 0.012, 0.93, 0, CHROME, 'chrome'); hbar(B - 0.002, 0.885, 0.72, 0.0045, 0x0c0c0c, 'rubber'); filler(-1.4, 0.98);
    both((sg) => { for (let i = 0; i < 5; i++) { const p = P(0.066 - i * 0.006, 0.22 + i * 0.13, sg, 0.005); b.box(0.022, 0.05, 0.006, p[0], p[1], p[2], DARK, 'rubber', 0, 0, -0.5); } });
    b.warp = null; b.bar([k.fb - 0.05, k.belt + 0.02, 0.7], [k.fb - 0.35, 1.94, 0.72], 0.004, DARK, 'rubber');
    // Aluminium bumpers with a black lower edge and rubber ends.
    for (const [o, d] of [[F + 0.12, 1], [B - 0.12, -1]]) { b.box(0.05, 0.095, 1.5, o, 0.54, 0, 0xc3c8ca, 'metal'); b.box(0.058, 0.02, 1.5, o, 0.522, 0, DARK, 'rubber'); both((sg) => { b.box(0.17, 0.115, 0.075, o - d * 0.055, 0.54, sg * 0.79, 0x1b1c1e, 'rubber'); b.box(0.1, 0.05, 0.05, o - d * 0.07, 0.52, sg * 0.4, DARK, 'metal'); }); }
    b.tube([[F + 0.12, 0.42, 0.3], [F + 0.17, 0.4, 0.3], [F + 0.12, 0.38, 0.3]], 0.012, DARK, 'metal');
    plate(F + 0.152, 0.52, 0.5, -0.05); plate(B - 0.016, 0.765, 0.48);
    both((sg) => { for (const a of [xF, xR]) b.box(0.014, 0.25, 0.2, a - R - 0.012, 0.335, sg * (s.hw - 0.13), 0x1b1c1e, 'rubber', 0, 0, -0.06); }); // mudflaps
    // Spare wheel on the roof rack suits a Siberian Niva.
    b.add(new THREE.TorusGeometry(0.24, 0.095, 10, 22), 0x17181a, 'rubber', k.rt + 0.42, k.roof + 0.24, 0, Hx);
  } else if (id === 'devyatka') {
    // Big oblong lamps with amber corners; slots pressed into a body-coloured panel between them.
    both((sg) => { b.box(0.03, 0.14, 0.45, F - 0.004, 0.614, sg * 0.535, DARK, 'rubber'); b.box(0.045, 0.12, 0.33, F + 0.002, 0.614, sg * 0.485, 0xe6e6e0, 'lamp'); for (let i = -3; i <= 3; i++) b.box(0.047, 0.1, 0.003, F + 0.003, 0.612, sg * 0.485 + i * 0.042, 0x98a2a8, 'lens'); frame(F + 0.024, 0.614, sg * 0.485, 0.165, 0.06, 0.005, 0x8b8e90, 'metal', 0.15); b.box(0.055, 0.12, 0.09, F, 0.614, sg * 0.703, 0xe07a22, 'lens'); b.cyl(0.022, 0.024, 0.014, 0.93, 0.72, sg * (sideZ(0.93, 0.72) + 0.003), 0xe08a2c, 'lens', Hx, 0, 0, 14); });
    for (let i = 0; i < 3; i++) b.box(0.03, 0.02, 0.56, F + 0.002, 0.578 + i * 0.034, 0, DARK, 'rubber'); b.box(0.02, 0.05, 0.045, F + 0.016, 0.612, 0, CHROME, 'chrome');
    // Amber wraps the corner, then red with the clear lens beneath.
    both((sg) => { b.box(0.03, 0.165, 0.42, B + 0.002, 0.735, sg * 0.525, DARK, 'rubber'); b.box(0.05, 0.145, 0.11, B, 0.735, sg * 0.675, 0xd9702b, 'lens'); b.box(0.045, 0.145, 0.16, B - 0.003, 0.735, sg * 0.535, 0x8c1210, 'tail'); b.box(0.045, 0.07, 0.12, B - 0.003, 0.772, sg * 0.39, 0x8c1210, 'tail'); b.box(0.045, 0.07, 0.12, B - 0.003, 0.697, sg * 0.39, 0xd8d3c8, 'lens'); });
    line([[xR + R + 0.04, 0.64], [-0.4, 0.64], [0.3, 0.64], [xF - R - 0.04, 0.64]], 0.017, 0x1c1d20, 'rubber'); line([[xR + R + 0.04, s.sill + 0.03], [0, s.sill + 0.03], [xF - R - 0.04, s.sill + 0.03]], 0.03, 0x1c1d20, 'rubber'); filler(-1.5, 0.79);
    b.warp = null;
    b.bar(scr(0, 0.05, 0.12, 0.93, 0.02), scr(0, 0.42, 0.5, 0.93, 0.02), 0.006, DARK, 'rubber'); b.bar([k.ft - 0.1, k.roof + 0.04, -0.3], [k.ft - 0.5, k.roof + 0.5, -0.3], 0.004, DARK, 'rubber');
    // Deep plastic bumpers that run back to the wheel arches.
    bump(0.045, 0.43, 0.8, 0.115, 0.055, 0x292a2d, 'rubber', 0.38, 0.05, 0.3); bump(0.065, 0.345, 0.815, 0.078, 0.06, 0x212225, 'rubber', 0.36, 0.05, 0.3);
    plate(F + 0.104, 0.44); plate(B - 0.026, 0.735, 0.46);
  } else {
    // UAZ: a flat pressed face under the lip of the bonnet, with two mesh openings and three slots.
    const X = F + 0.006, mesh = 0x3b3a26, black = 0x15160f;
    { const lip = []; for (let i = 0; i <= 40; i++) { const h = half(F), n = h.length, m = 37 + 3, v = i / 20 - 1, a = Math.abs(v), o = lerp(m, n - 1, 1 - a), j = Math.min(n - 2, Math.floor(o)), g = o - j; lip.push([F + 0.008, lerp(h[j][0], h[j + 1][0], g), Math.sign(v) * lerp(h[j][1], h[j + 1][1], g)]); } b.tube(lip, 0.015, s.paint, 'paint', 8); }
    for (const [y, h, w] of [[1.0, 0.048, 0.31], [0.845, 0.045, 0.34]]) { pill(X - 0.002, y, 0, w, h, mesh, 'matte'); for (let i = -20; i <= 20; i++) { const z = (i / 20) * (w - 0.012), hh = Math.min(h, h * 0.45 + (w - Math.abs(z)) * 1.1) * 0.94; b.box(0.004, hh * 2, 0.003, X + 0.0125, y, z, 0x5a5a3a, 'matte'); } for (let i = -3; i <= 3; i++) hbar(X + 0.0125, y + (i / 3.4) * h, w - 0.03, 0.0014, 0x5a5a3a, 'matte'); frame(X + 0.012, y, 0, w + 0.012, h + 0.012, 0.0085, s.paint, 'paint', 0.45); }
    for (const z of [-0.2, 0, 0.2]) pill(X - 0.004, 0.765, z, 0.085, 0.015, black, 'rubber', 0.014);
    frame(X, 0.815, 0, 0.385, 0.092, 0.007, s.paint, 'paint', 0.3);
    both((sg) => {
      // Lamps with black rims, indicators with a clear lower half.
      b.add(new THREE.SphereGeometry(0.093, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1), 0xcfd2c8, 'lamp', X + 0.012, 0.93, sg * 0.565, 0, 0, -Hx); b.add(new THREE.TorusGeometry(0.1, 0.014, 10, 36), black, 'rubber', X + 0.012, 0.93, sg * 0.565, 0, Hx); b.add(new THREE.TorusGeometry(0.087, 0.004, 8, 36), CHROME, 'chrome', X + 0.022, 0.93, sg * 0.565, 0, Hx);
      b.cyl(0.05, 0.05, 0.022, X + 0.004, 0.755, sg * 0.585, black, 'rubber', 0, 0, Hx, 24); b.add(new THREE.CylinderGeometry(0.042, 0.044, 0.04, 20, 1, false, 0, Math.PI), 0xf06a1c, 'lens', X + 0.02, 0.757, sg * 0.585, 0, 0, Hx); b.add(new THREE.CylinderGeometry(0.042, 0.044, 0.04, 20, 1, false, Math.PI, Math.PI), 0xe9a583, 'lens', X + 0.02, 0.753, sg * 0.585, 0, 0, Hx);
      b.tube([[X, 0.64, sg * 0.712], [X, 0.8, sg * 0.712], [X, 0.955, sg * 0.708]], 0.0045, 0x0c0c0c, 'rubber', 4); // joint between wing and face
      const z = upW(0.8); b.cyl(0.036, 0.036, 0.014, 0.8, 1.1, sg * (z + 0.004), black, 'rubber', Hx, 0, 0, 20); b.cyl(0.026, 0.032, 0.03, 0.8, 1.1, sg * (z + 0.015), 0xf08a28, 'lens', sg * Hx, 0, 0, 20);
      b.tube([[F + 0.03, 0.68, sg * 0.36], [F + 0.075, 0.735, sg * 0.36], [F + 0.115, 0.7, sg * 0.36]], 0.011, 0x33362a, 'metal', 8); // towing eyes
    });
    b.box(0.012, 0.05, 1.2, X, 0.67, 0, s.paint, 'paint'); b.cyl(0.02, 0.02, 0.01, X + 0.008, 0.67, 0, black, 'rubber', 0, 0, Hx, 14);
    // Bonnet: catches at the front, stiffening ribs, heater intake at the back.
    both((sg) => { b.box(0.06, 0.012, 0.016, 1.62, deck(1.62, 0.5)[0] + 0.012, sg * 0.36, 0x33362a, 'metal'); });
    { const [y] = deck(0.8, 0); b.box(0.13, 0.03, 0.36, 0.8, y + 0.004, 0, s.paint, 'paint'); for (let i = -7; i <= 7; i++) b.box(0.075, 0.004, 0.01, 0.8, y + 0.02, i * 0.022, black, 'rubber'); b.tube([[0.88, y + 0.012, -0.12], [0.915, y + 0.035, -0.1], [0.915, y + 0.035, 0.1], [0.88, y + 0.012, 0.12]], 0.006, 0x33362a, 'metal', 6); }
    b.warp = null;
    both((sg) => {
      // Windscreen clamps and hinges, wipers hung from the header, round mirrors, strap-type door hinges.
      const at = (v, t, o = 0.02) => scr(1, sg * v, t, 1, o);
      b.box(0.05, 0.05, 0.04, ...at(0.8, 0.02), 0x33362a, 'metal'); b.cyl(0.02, 0.02, 0.035, ...at(0.5, 0.97, 0.035), black, 'metal', 0, 0, 0.6, 12);
      b.bar(at(0.5, 0.95, 0.04), at(0.14, 0.5, 0.03), 0.005, black, 'rubber'); { const m = at(0.22, 0.62, 0.024), n = at(0.06, 0.3, 0.024); b.bar(m, n, 0.007, black, 'rubber'); }
      const M = [k.fb + 0.03, 1.4, sg * 0.91]; b.tube([[k.fb - 0.01, 1.2, sg * upW(0.6)], [k.fb + 0.02, 1.26, sg * 0.9], M], 0.007, black, 'metal', 6); b.cyl(0.074, 0.068, 0.02, M[0], M[1] + 0.03, M[2], black, 'rubber', 0, -sg * 0.25, Hx, 28); b.cyl(0.066, 0.066, 0.004, M[0] - 0.012, M[1] + 0.03, M[2] - sg * 0.003, 0xc6ccd0, 'chrome', 0, -sg * 0.25, Hx, 28);
      for (const x of [doorF, doorM]) for (const y of [0.72, 1.12]) { const z = sg * (sideZ(x, y) + 0.012); b.box(0.05, 0.075, 0.018, x + 0.005, y, z, s.paint, 'paint'); b.cyl(0.011, 0.011, 0.1, x + 0.012, y, z + sg * 0.01, 0x33362a, 'metal'); }
      for (const u of [k.wins[0][1] + 0.019]) b.tube([0.02, 0.4, 0.8, 0.9].map((t) => P(lerp(u, k.wins[0][3] + 0.022, t), t, sg, 0.002)), 0.005, 0x0c0c0c, 'rubber', 4); // gap between the door tops
    });
    // Searchlight on the driver's windscreen pillar.
    b.tube([[k.fb + 0.02, 1.28, -0.76], [k.fb + 0.1, 1.33, -0.8], [k.fb + 0.14, 1.39, -0.8]], 0.009, black, 'metal', 6); b.add(new THREE.SphereGeometry(0.07, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), s.paint, 'paint', k.fb + 0.15, 1.43, -0.8, 0, 0, Hx); b.add(new THREE.TorusGeometry(0.07, 0.007, 8, 28), CHROME, 'chrome', k.fb + 0.152, 1.43, -0.8, 0, Hx); b.add(new THREE.SphereGeometry(0.066, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1), 0xe9edf0, 'lens', k.fb + 0.152, 1.43, -0.8, 0, 0, -Hx);
    // Plain pressed-steel bumper beam.
    const steelB = 0x17181a;
    b.add(new RoundedBoxGeometry(0.07, 0.115, 1.66, 3, 0.012), steelB, 'metal', F + 0.1, 0.6, 0); both((sg) => { b.add(new RoundedBoxGeometry(0.1, 0.115, 0.03, 3, 0.012), steelB, 'metal', F + 0.08, 0.6, sg * 0.83); b.box(0.12, 0.07, 0.05, F + 0.03, 0.58, sg * 0.4, DARK, 'metal'); b.box(0.06, 0.12, 0.42, B - 0.08, 0.6, sg * 0.64, steelB, 'metal'); });
    // Upright tail lamps, tailgate and the spare wheel on the left.
    both((sg) => { b.box(0.04, 0.2, 0.1, B - 0.012, 0.88, sg * 0.77, DARK, 'rubber'); b.box(0.05, 0.085, 0.08, B - 0.016, 0.925, sg * 0.77, 0xd9702b, 'lens'); b.box(0.05, 0.085, 0.08, B - 0.016, 0.835, sg * 0.77, 0x9c1410, 'tail'); b.bar([B - 0.003, 0.6, sg * 0.66], [B - 0.003, 1.2, sg * 0.66], 0.006, 0x0c0c0c, 'rubber'); });
    b.bar([B - 0.003, 0.6, -0.66], [B - 0.003, 0.6, 0.66], 0.006, 0x0c0c0c, 'rubber');
    b.add(new THREE.TorusGeometry(0.285, 0.1, 12, 30), 0x17181a, 'rubber', B - 0.13, 1.08, -0.3, 0, Hx); b.cyl(0.2, 0.2, 0.07, B - 0.13, 1.08, -0.3, 0x55552f, 'matte', 0, 0, Hx, 30); for (const [q, t] of [[0.19, 0.014], [0.13, 0.01]]) b.add(new THREE.TorusGeometry(q, t, 8, 36), 0x5f5f40, 'matte', B - 0.168, 1.08, -0.3, 0, Hx); b.cyl(0.055, 0.06, 0.09, B - 0.14, 1.08, -0.3, 0x3f3f28, 'metal', 0, 0, Hx, 18); b.box(0.1, 0.05, 0.5, B - 0.05, 1.08, -0.3, DARK, 'metal');
    b.bar([k.fb - 0.02, 1.2, 0.83], [k.fb - 0.3, 2.45, 0.86], 0.004, DARK, 'rubber');
    plate(B - 0.012, 0.8, 0.36, 0.33);
  }
  b.warp = null;

  const mats = { ...MATS, paint: paintMat(canvas),
    glass: new THREE.MeshPhysicalMaterial({ vertexColors: true, transparent: true, opacity: 0.26, roughness: 0.04, metalness: 0.1, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }),
    lamp: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, emissive: 0xffe2a8, emissiveIntensity: 0, envMapIntensity: 1.6 }),
    tail: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, emissive: 0xff1a08, emissiveIntensity: 0.1 }),
    dish: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide }) };
  // The same materials for the outside, where the mud lands. The cabin stays clean.
  const mud = mudState(), out = {}, tyre = {}; mud.uArch.value.set(xF, xR, s.hw, s.sill);
  for (const q of ['paint', 'matte', 'flat', 'metal', 'chrome', 'rubber', 'lens', 'enamel', 'vinyl', 'dish', 'lamp', 'tail']) { out[q] = muddy(mats[q], mud); tyre[q] = muddy(mats[q], mud, 'wheel'); } out.glass = wetGlass(mats.glass, mud, [k.ft - 0.06, k.belt + 0.02, k.roof, k.hwB]); out.glow = mats.glow;
  const body = b.build(out);
  root.add(body);

  // --- Roof rack and luggage: each piece rides on its own little spring ---
  const cargo = [];
  if (era.cargo) {
    const rb = new Builder(), y = k.roof + 0.15, x0 = Math.max(k.rt + 0.02, -1.15), x1 = k.ft - 0.08, w = k.hwT - 0.04;
    for (const z of [-w, w]) rb.bar([x0, y, z], [x1, y, z], 0.011, 0x8b8d8c, 'metal');
    for (let i = 0; i <= 5; i++) { const x = lerp(x0, x1, i / 5); rb.bar([x, y, -w], [x, y, w], 0.009, 0x8b8d8c, 'metal'); }
    for (const x of [x0 + 0.08, x1 - 0.08]) for (const z of [-w, w]) rb.bar([x, y, z], [x, k.roof - 0.01, z * 1.04], 0.011, 0x8b8d8c, 'metal');
    root.add(rb.build(out));
    for (const make of era.cargo) {
      const c = new Builder(); make(c, (x0 + x1) / 2);
      const g = c.build(out); g.position.y = y + 0.012; root.add(g); cargo.push({ g, y: 0, v: 0, base: y + 0.012, soft: 0.7 + cargo.length * 0.25 });
    }
  }

  // --- Driver ---
  const d = new Builder(), hy = k.roof - 0.24;
  d.cyl(0.13, 0.17, 0.5, sx - 0.08, hy - 0.37, dz, era.driver.coat, 'matte', 0, 0, 0.12, 14);
  d.ball(0.095, sx, hy, dz, 0xd9a582, 'matte', 1, 1.18, 0.92, 16);
  d.ball(0.022, sx + 0.095, hy - 0.01, dz, 0xd09a78, 'matte');
  if (era.driver.hat === 'ushanka') {
    d.cyl(0.115, 0.12, 0.1, sx - 0.005, hy + 0.085, dz, 0x4a3a2c, 'matte', 0, 0, 0.08, 14); d.box(0.06, 0.13, 0.03, sx - 0.02, hy - 0.01, dz + 0.1, 0x4a3a2c); d.box(0.06, 0.13, 0.03, sx - 0.02, hy - 0.01, dz - 0.1, 0x4a3a2c);
  } else if (era.driver.hat === 'cap') {
    d.ball(0.12, sx - 0.01, hy + 0.07, dz, 0x4d4a42, 'matte', 1.05, 0.45, 1); d.box(0.09, 0.012, 0.15, sx + 0.12, hy + 0.055, dz, 0x4d4a42, 'matte', 0, 0, -0.15);
  } else d.ball(0.104, sx - 0.018, hy + 0.035, dz, 0x33241a, 'matte', 1, 0.95, 1);
  const driver = d.build(mats); root.add(driver);
  const passenger = driver.clone(); passenger.position.set(0, -0.03, -2 * dz); passenger.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(0xb7c4d2); } }); passenger.visible = false; root.add(passenger);

  const cabin = buildInterior(id, s, era, mats, {
    sx, dz, hole, rearSeat, rearWin, shoulders: [-0.165, 0.165].map((o) => new THREE.Vector3(sx - 0.075, hy - 0.21, dz + o)), deck, floor: s.sill + 0.04,
    // Point on the inside of the bodywork, t = 0 at the floor to 1 at the window sill.
    inner: (x, t) => { const [yt, ry, z1] = shoulderAt(x), y = Math.max(lerp(s.sill + 0.04, yt, t), Math.min(bottom(x) + 0.03, yt)), ys = yt - ry; return [y - 0.004, Math.max(z1 * 0.93, (y < ys ? sideZ(x, y) : z1 + s.round[1] * Math.sqrt(Math.max(0, 1 - ((y - ys) / ry) ** 2))) - 0.05)]; },
    lining: (g, col) => g.add(grid(16, 14, (u, v) => { const q = v * 2 - 1, e = u * 2 - 1; return [lerp(k.rt, k.ft - 0.005, u) + (canvas ? 0 : bowS) * (1 - q * q) * Math.sign(e) * Math.abs(e) ** 3, k.roof - 0.012 + (s.crown - 0.02) * (1 - Math.abs(q) ** 2.8) * (1 - Math.abs(e) ** 3.4), q * (k.hwT - 0.004)]; }, false), col, 'flat'),
  });
  root.add(cabin.root);

  // --- Wheels ---
  const wheels = [];
  const wb = new Builder(), r = s.wheelR, tw = 0.09, rimR = r * (canvas ? 0.56 : 0.62);
  const prof = [[rimR, -tw * 0.8], [r * 0.8, -tw], [r * 0.95, -tw * 0.92], [r, -tw * 0.68], [r, tw * 0.68], [r * 0.95, tw * 0.92], [r * 0.8, tw], [rimR, tw * 0.8]];
  wb.add(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(...p)), 36), 0x1b1a19, 'rubber', 0, 0, 0, Hx);
  if (canvas) for (let i = 0; i < 34; i++) for (const e of [-1, 1]) { const a = ((i + (e > 0) * 0.5) / 34) * 6.283; wb.box(0.02, 0.036, tw * 0.62, Math.cos(a) * (r - 0.002), Math.sin(a) * (r - 0.002), e * tw * 0.36, 0x1a1917, 'rubber', 0, 0, a); wb.box(0.045, 0.034, tw * 0.3, Math.cos(a) * (r - 0.022), Math.sin(a) * (r - 0.022), e * tw * 0.84, 0x1a1917, 'rubber', 0, 0, a); }
  if (id === 'niva') for (let i = 0; i < 40; i++) for (const e of [-1, 0, 1]) { const a = ((i + (e ? 0.5 : 0)) / 40) * 6.283; wb.box(0.014, 0.036, tw * 0.5, Math.cos(a) * (r - 0.002), Math.sin(a) * (r - 0.002), e * tw * 0.56, 0x1a1917, 'rubber', 0, 0, a); if (e) wb.box(0.032, 0.03, tw * 0.2, Math.cos(a) * (r - 0.016), Math.sin(a) * (r - 0.016), e * tw * 0.86, 0x1a1917, 'rubber', 0, 0, a); }
  if (id === 'volga') for (const z of [-1, 1]) wb.add(new THREE.RingGeometry(r * 0.66, r * 0.78, 48), 0xd8d2c0, 'flat', 0, 0, z * (tw + 0.003));
  const steel = { pobeda: 0xe2cd98, volga: 0xe6e2d2, zhiguli: 0xb4b7b8, niva: 0xbfc2c4, devyatka: 0x9ea1a3, uaz: 0x5f5f40 }[id];
  const dish = [[0, tw * 0.55], [rimR * 0.35, tw * 0.55], [rimR * 0.5, tw * 0.3], [rimR * 0.82, tw * 0.35], [rimR * 0.9, tw * 0.75], [rimR * 1.03, tw * 0.85]];
  for (const z of [1, -1]) {
    wb.add(new THREE.LatheGeometry(dish.map((p) => new THREE.Vector2(...p)), 28), steel, 'dish', 0, 0, 0, z * Hx);
    if (id === 'niva') { // ring of oblong slots, raised rim edge
      for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; wb.box(0.03, 0.013, 0.012, Math.cos(a) * rimR * 0.72, Math.sin(a) * rimR * 0.72, z * tw * 0.34, 0x0a0a0a, 'rubber', 0, 0, a); }
      wb.add(new THREE.TorusGeometry(rimR * 0.98, 0.008, 8, 44), steel, 'dish', 0, 0, z * tw * 0.86); wb.cyl(0.075, 0.082, 0.014, 0, 0, z * tw * 0.56, steel, 'dish', Hx * z, 0, 0, 26);
    } else if (id === 'volga') { wb.add(new THREE.TorusGeometry(rimR * 0.97, 0.011, 10, 44), CHROME, 'chrome', 0, 0, z * tw * 0.86); wb.add(new THREE.TorusGeometry(rimR * 0.64, 0.006, 8, 40), CHROME, 'chrome', 0, 0, z * tw * 0.5); }
    else if (!canvas) for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; wb.cyl(0.014, 0.014, 0.012, Math.cos(a) * rimR * 0.68, Math.sin(a) * rimR * 0.68, z * tw * 0.34, 0x0a0a0a, 'rubber', Hx); }
    if (canvas) { // pressed ring, driving flange with its bolts, wheel nuts
      const hub = 0x55552f; wb.add(new THREE.TorusGeometry(rimR * 0.68, 0.009, 8, 40), steel, 'dish', 0, 0, z * tw * 0.34); wb.add(new THREE.TorusGeometry(rimR * 0.97, 0.01, 8, 44), steel, 'dish', 0, 0, z * tw * 0.86);
      wb.cyl(0.056, 0.056, 0.05, 0, 0, z * tw * 0.72, hub, 'matte', Hx, 0, 0, 24); wb.cyl(0.066, 0.066, 0.014, 0, 0, z * tw * 0.86, hub, 'matte', Hx, 0, 0, 24); wb.cyl(0.03, 0.036, 0.03, 0, 0, z * tw * 1.05, 0x3f3f28, 'metal', Hx * z, 0, 0, 18);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; wb.cyl(0.0075, 0.0075, 0.012, Math.cos(a) * 0.05, Math.sin(a) * 0.05, z * tw * 0.96, 0x33331f, 'metal', Hx, 0, 0, 6); }
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + 0.3; wb.cyl(0.011, 0.011, 0.024, Math.cos(a) * 0.088, Math.sin(a) * 0.088, z * tw * 0.52, 0x33331f, 'metal', Hx, 0, 0, 6); }
    } else if (id === 'devyatka' || id === 'niva') { wb.cyl(0.03, 0.03, 0.03, 0, 0, z * tw * 0.6, DARK, 'rubber', Hx); for (let i = 0; i < 4; i++) { const a = i * 1.57; wb.cyl(0.011, 0.011, 0.02, Math.cos(a) * 0.055, Math.sin(a) * 0.055, z * tw * 0.58, 0x333333, 'metal', Hx); } }
    else wb.ball(rimR * { pobeda: 0.6, volga: 0.62 }[id] || rimR * 0.4, 0, 0, z * tw * 0.52, CHROME, 'chrome', 1, 1, 0.32, 20);
  }
  const proto = wb.build(tyre);
  for (const x of [xF, xR]) for (const z of [1, -1]) {
    const w = new THREE.Group(), spin = proto.clone(); w.add(spin); w.spin = spin; w.position.set(x, wy, z * (sim ? sim.track : s.hw - 0.13)); root.add(w); wheels.push(w);
  }

  // Origin at the centre of mass so physics can drive the transform directly.
  const comY = sim ? sim.comY : s.phys.comY, holder = new THREE.Group(); root.position.y = -comY; holder.add(root);
  const under = sim ? undercarriage(id, s, sim, root, out) : null, winch = sim ? winchGear(id, s, root, out) : null, kit = sim ? extras(id, s, root, out, mats) : null, seen = { speed: 0, rpm: 0, fuel: 1, x: 3, steer: 0 }; let ay = 0;
  if (sim && cabin.mirror?.aspect > 2 && (id === 'niva' || canvas)) { // outside mirrors: each shows its own side of the picture in the inside mirror
    const inner = cabin.mirror.show, off = new THREE.MeshStandardMaterial({ color: 0x8d979c, roughness: 0.08, metalness: 1, envMapIntensity: 0.8 }), outer = [-1, 1].map((sg) => {
      const g = canvas ? new THREE.CircleGeometry(0.063, 32) : new THREE.PlaneGeometry(0.146, 0.086), half = canvas ? 0.063 : 0.073, wide = (canvas ? 1 : 0.146 / 0.086) / cabin.mirror.aspect / 2, uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setX(i, 0.5 - sg * (0.5 - wide) * 0.72 - (p.getX(i) / half) * wide);
      const m = new THREE.Mesh(g, off), turn = canvas ? 0.25 : 0; m.userData.noShadow = true; m.rotation.y = -Hx - sg * turn; if (canvas) m.position.set(k.fb + 0.03 - 0.0175, 1.43, sg * 0.91 - sg * 0.0045); else m.position.set(k.fb - 0.1462, k.belt + 0.09, sg * (k.hwB + 0.14)); root.add(m); return m; });
    cabin.mirror.show = (live) => { inner(live); for (const m of outer) m.material = live ?? off; };
  }
  return {
    obj: holder, root, driver, passenger, pitch: cabin.pitch, mirror: cabin.mirror, eye: new THREE.Vector3(sx + 0.04, hy + 0.08 - comY, dz), hood: new THREE.Vector3(k.fb - 0.05, k.belt + 0.34 - comY, 0), lamps: kit?.lamps, winch, mud, kit, wheels,
    // `v` is the vehicle from sim/vehicle.js.
    update(v, dt, lit = 0, brake = 0) {
      holder.position.copy(v.pos); holder.quaternion.copy(v.q);
      wheels.forEach((w, i) => { const p = v.wheels[i]; w.rotation.y = -p.steer; w.spin.rotation.z = -p.rot; w.position.y = wy + p.c; });
      under?.update(wheels); const n = (v.vel.y - (this.vy ?? 0)) / Math.max(dt, 1e-3); this.vy = v.vel.y; ay += (clamp(n, -40, 40) - ay) * 0.4;
      for (const c of cargo) { c.v += (-ay * c.soft - c.y * 320 - c.v * 9) * dt; c.y += c.v * dt; if (c.y < 0) { c.y = 0; if (c.v < 0) c.v *= -0.3; } c.y = Math.min(c.y, 0.1); c.g.position.y = c.base + c.y; c.g.rotation.x = c.y * 0.5; }
      for (const m of [out.lamp, mats.lamp]) m.emissiveIntensity = lit * 5; for (const m of [out.tail, mats.tail]) m.emissiveIntensity = 0.08 + lit * 0.9 + brake * 2.6;
      seen.speed = Math.abs(v.v ?? 0); seen.rpm = v.rpm; seen.fuel = v.fuel; seen.x = (v.odo ?? 0) + 3; seen.steer = v.steerIn / (sim?.steer ?? 0.55); cabin.update(seen, dt, lit);
    },
    dispose() { holder.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); for (const m of [...Object.values(out), ...Object.values(tyre)]) if (m !== MATS.glow) m.dispose(); cabin.dispose(); },
  };
}
