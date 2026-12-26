import * as THREE from 'three';
import { clamp, lerp, smooth, rng } from '../util.js';
import { HALF, SIZE, RIVER_PTS, riverLevel, FORD, LAKE, BOG, PLACES, NODES, ROADS } from './map.js';

export const N = 2048, CELL = SIZE / N; // half-metre height grid
const S = 1024; // one-metre surface grid

// Fast value noise from a table; everything about the land comes from this, so the valley is the same each time.
const T = new Float32Array(65536); { const r = rng(1978); for (let i = 0; i < 65536; i++) T[i] = r(); }
export function vn(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = xi & 255, b = (xi + 1) & 255, c = (yi & 255) << 8, d = ((yi + 1) & 255) << 8;
  const p = T[a | c], q = T[b | c], r = T[a | d], s = T[b | d]; return (p + (q - p) * u) * (1 - v) + (r + (s - r) * u) * v;
}
export const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / n; };
const ridge = (x, y, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { const q = 1 - Math.abs(vn(x, y) * 2 - 1); s += a * q * q; n += a; a *= 0.5; x = x * 2.1 + 5.3; y = y * 2.1 + 31.7; } return s / n; };

const TILE = 16, TN = 128, WIN = 8; // rut tiles: 16 m squares at 12.5 cm, an 8 x 8 window of them lives on the graphics card

export class Terrain {
  constructor() {
    this.h = new Float32Array(N * N); this.lat = new Float32Array(N * N).fill(99); this.kind = new Uint8Array(N * N); // lat: distance from the middle of the nearest road, signed
    this.riverD = new Float32Array(S * S).fill(99); this.surf = new Uint8Array(S * S * 4); this.nrm = new Uint8Array(N * N * 4); this.canopy = new Uint8Array(S * S);
    this.tiles = new Map(); this.wet = 1; this.overlays = [];
  }

  async build(step) {
    const h = this.h, zr = new Float32Array(SIZE + 160);
    { let j = 0; for (let i = 0; i < zr.length; i++) { const x = i - HALF - 80; while (j < RIVER_PTS.length - 2 && RIVER_PTS[j + 1][0] < x) j++; zr[i] = RIVER_PTS[j][1]; } }
    const nodes = {};
    // --- 1. Shape of the valley, on a 2 m grid, then smoothed up ---
    const M = 513, low = new Float32Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) low[j * M + i] = this.shape(i * 2 - HALF, j * 2 - HALF, zr);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i / 4, z = j / 4, xi = Math.floor(x), zi = Math.floor(z), u = smoothT(x - xi), v = smoothT(z - zi), a = zi * M + xi;
      h[j * N + i] = lerp(lerp(low[a], low[a + 1], lerp(x - xi, u, 0.35)), lerp(low[a + M], low[a + M + 1], lerp(x - xi, u, 0.35)), lerp(z - zi, v, 0.35));
    }
    await step(0.2, 'Raising the hills');
    // --- 2. River bed ---
    const rd = new Float32Array(N * N).fill(99);
    for (const [px, pz] of RIVER_PTS) { const R = 26, ci = Math.round((px + HALF) / CELL), cj = Math.round((pz + HALF) / CELL), q = R / CELL; for (let j = Math.max(0, cj - q); j < Math.min(N, cj + q); j++) for (let i = Math.max(0, ci - q); i < Math.min(N, ci + q); i++) { const d = Math.hypot(i * CELL - HALF - px, j * CELL - HALF - pz), k = j * N + i; if (d < rd[k]) rd[k] = d; } }
    const river = (x, z, y, d) => {
      const f = smooth(FORD.half + 12, FORD.half - 4, Math.hypot(x - FORD.x, (z - FORD.z) * 0.35)), hw = lerp(7.6 + 2.2 * vn(x * 0.03, 7.7), 11, f), w = riverLevel(x);
      if (d > hw + 13) return y;
      const deep = lerp(1.55 + 0.7 * vn(x * 0.05, z * 0.05 + 40), FORD.depth, f), q = d / hw;
      if (d < hw) return w - deep * (1 - Math.pow(q, lerp(3, 5, f))) + (vn(x * 0.9, z * 0.9) - 0.5) * lerp(0.5, 0.16, f) * (1 - q * 0.5);
      const bank = w + (d - hw) * lerp(0.42, 0.13, f) + (vn(x * 0.35, z * 0.35) - 0.4) * 0.5 * smooth(hw, hw + 2, d); return lerp(bank, y, smooth(hw + 1, hw + 13, d));
    };
    this.riverAt = river;
    for (let k = 0; k < N * N; k++) if (rd[k] < 26) { const x = (k % N) * CELL - HALF, z = Math.floor(k / N) * CELL - HALF; h[k] = river(x, z, h[k], rd[k]); }
    // --- 3. Level ground at the places ---
    for (const p of PLACES) if (p.pad) {
      const R = p.pad, y = p.level ?? this.avg(p.x, p.z, R * 0.5); p.y = y; nodes[p.id] = y;
      this.each(p.x, p.z, R * 1.9, (k, x, z, d) => { const w = smooth(R * 1.9, R * 0.8, d); h[k] = lerp(h[k], lerp(y, h[k], 0.12), w); });
    }
    for (const id in NODES) nodes[id] ??= this.avg(...NODES[id], 6);
    nodes.bs = nodes.bn = riverLevel(-205) + 3.3; nodes.s2 = Math.max(nodes.s2, riverLevel(165) + 3);
    this.bridgeY = nodes.bs;
    await step(0.35, 'Cutting the roads');
    // --- 4. Roads: a smooth profile between the joints, then cut and filled into the land ---
    const W = new Float64Array(N * N), WH = new Float64Array(N * N), kinds = { gravel: 1, bridge: 1, dirt: 2, trail: 3, rock: 4 };
    for (const r of ROADS) {
      const n = r.pts.length, g = r.pts.map(([x, z]) => this.height(x, z)), y = g.slice(); y[0] = nodes[r.a]; y[n - 1] = nodes[r.b];
      const pull = r.pull ?? { gravel: 0.0006, dirt: 0.00035, trail: 0.0016, rock: 0.0016, bridge: 0 }[r.kind], st = r.pts.map(([x]) => riverLevel(x));
      if (r.kind === 'bridge') for (let i = 0; i < n; i++) y[i] = nodes.bs;
      else for (let it = 0; it < 900; it++) for (const s of [1, 0]) for (let i = 1 + s; i < n - 1; i += 2) { const m = (y[Math.max(0, i - 4)] + y[Math.min(n - 1, i + 4)] + y[i - 1] + y[i + 1]) / 4, fordy = r.ford && Math.hypot(r.pts[i][0] - FORD.x, r.pts[i][1] - FORD.z) < 15; y[i] = fordy ? lerp(m, st[i] - 0.3, 0.2) : lerp(m, g[i], pull); }
      r.y = y;
      const R = r.w + 7;
      r.pts.forEach(([px, pz], i) => {
        const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(n - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1;
        this.each(px, pz, R, (k, x, z, d) => {
          const w = Math.exp((-d * d) / 3.2); W[k] += w; WH[k] += w * y[i];
          if (d < Math.abs(this.lat[k]) + (kinds[r.kind] === 1 ? 0.3 : 0)) { const s = ((x - px) * tz - (z - pz) * tx) / tl; this.lat[k] = s < 0 ? -Math.max(d * 0.999, 0.001) : Math.max(d * 0.999, 0.001); this.kind[k] = r.bog && Math.hypot((px - BOG.x) / (BOG.rx * 0.86), (pz - BOG.z) / (BOG.rz * 0.86)) < 1 ? 5 : kinds[r.kind]; }
        });
      });
    }
    for (let k = 0; k < N * N; k++) if (W[k] > 1e-9) { // shoulders ease back into the hillside
      const d = Math.abs(this.lat[k]), hw = 2.7, b = 1 - smooth(hw, hw + 5.5, d), t = WH[k] / W[k]; h[k] = lerp(h[k], t - 0.05 * smooth(1, 3, d), b);
    }
    for (let k = 0; k < N * N; k++) if (rd[k] < 13) { const x = (k % N) * CELL - HALF, z = Math.floor(k / N) * CELL - HALF, bed = river(x, z, h[k], rd[k]); if (bed < h[k] || rd[k] < 9) h[k] = Math.min(h[k], bed + 0.02); }
    await step(0.5, 'Soaking the ground');
    // --- 5. Roughness you can feel through the seat ---
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = i * CELL - HALF, z = j * CELL - HALF, on = 1 - smooth(2, 4.2, Math.abs(this.lat[k])), kd = this.kind[k];
      const n1 = vn(x * 0.7, z * 0.7) - 0.5, n2 = vn(x * 0.27 + 50, z * 0.27) - 0.5, off = 0.16 * n1 + 0.42 * n2;
      const road = kd === 1 ? 0.03 * n1 : kd === 2 ? 0.07 * n1 + 0.12 * n2 : kd === 4 ? 0.26 * n1 + 0.4 * n2 : kd === 5 ? 0.14 * n1 + 0.2 * n2 : 0.14 * n1 + 0.26 * n2;
      if (rd[k] > 9) h[k] += lerp(off, road, on) * smooth(9, 14, rd[k]);
    }
    // --- 6. What the ground is made of: gravel, mud, dirt, rock ---
    const s = this.surf;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = i - HALF, z = j - HALF, k = j * 2 * N + i * 2, o = (j * S + i) * 4, d = Math.abs(this.lat[k]), kd = this.kind[k], on = 1 - smooth(1.9, 3.7, d + (vn(x * 0.5, z * 0.5) - 0.5) * 1.6), e = rd[k]; this.riverD[j * S + i] = e;
      const sl = Math.hypot(h[Math.min(N * N - 1, k + 2)] - h[k], h[Math.min(N * N - 1, k + 2 * N)] - h[k]), hole = smooth(0.56, 0.74, vn(x * 0.085 + 3, z * 0.085 + 8)), bogD = Math.hypot((x - BOG.x) / BOG.rx, (z - BOG.z) / BOG.rz);
      let gravel = 0, dirt = 0, rock = smooth(0.62, 1.0, sl) * 0.9, mud = 0.09 + 0.05 * vn(x * 0.1, z * 0.1);
      if (kd === 1) { gravel = on; mud = lerp(mud, 0.03, on); } else if (kd === 2) { dirt = on; gravel = on * 0.35 * vn(x * 0.06, z * 0.06 + 9); mud = lerp(mud, 0.08 + 0.3 * hole, on); }
      else if (kd === 3) { dirt = on; mud = lerp(mud, 0.17 + 0.36 * hole, on); } else if (kd === 4) { dirt = on * 0.45; rock = Math.max(rock, on * (0.35 + 0.5 * vn(x * 0.12, z * 0.12))); mud = lerp(mud, 0.05, on); } else if (kd === 5) { dirt = on; mud = lerp(mud, 0.7 + 0.15 * hole, on); }
      if (kd && kd !== 5) mud *= 1 - 0.75 * on * smooth(0.12, 0.3, sl); // water runs off a slope
      const gully = smooth(30, 12, Math.hypot(x + 128, z - 266)); mud = Math.max(mud, gully * (0.42 + 0.3 * on)); dirt = Math.max(dirt, gully * 0.6);
      mud = Math.max(mud, smooth(1.02, 0.86, bogD) * (0.72 + 0.28 * vn(x * 0.07, z * 0.07))); if (kd === 5) mud = lerp(mud, 0.51 + 0.39 * hole, on); // the trail itself is firmer: logs were thrown in over the years
      if (e < 22) { const w = smooth(20, 11, e); if (d < 5 || Math.hypot(x - FORD.x, z - FORD.z) < 24) { gravel = Math.max(gravel, w * 0.9); mud = lerp(mud, 0.05, w); } else { gravel = Math.max(gravel, smooth(11, 8, e)); mud = lerp(mud, 0.32, w * smooth(7, 11, e)); if (e < 9) mud = 0.08; } }
      for (const p of PLACES) if (p.pad) { const q = Math.hypot(x - p.x, z - p.z); if (q < p.pad) { const w = smooth(p.pad, p.pad * 0.55, q + (vn(x * 0.2, z * 0.2) - 0.5) * 10); dirt = Math.max(dirt, w * (p.id === 'village' ? 0.5 : 0.8)); if (p.id === 'quarry' || p.id === 'mast') gravel = Math.max(gravel, w * 0.8); mud = lerp(mud, p.id === 'quarry' || p.id === 'mast' ? 0.03 : 0.13, w); } }
      s[o] = gravel * 255; s[o + 1] = clamp(mud, 0, 1) * 255; s[o + 2] = clamp(dirt, 0, 1) * 255; s[o + 3] = clamp(rock, 0, 1) * 255;
    }
    await step(0.6, 'Soaking the ground');
    this.bakeNormals(); this.minmax();
  }

  shape(x, z, zr) {
    const r = zr[clamp(Math.round(x + HALF + 80), 0, zr.length - 1)], w = riverLevel(x), n = r - z, big = fbm(x * 0.0042 + 11, z * 0.0042 + 3, 4) - 0.5, mid = fbm(x * 0.013 + 40, z * 0.013, 4) - 0.5;
    let y;
    if (n > 0) { const t = clamp((n - 46) / 340, 0, 1), up = t * t * (3 - 2 * t); y = w + 3.2 + 92 * up + big * lerp(6, 58, up) + (ridge(x * 0.0075, z * 0.0075 + 20, 4) - 0.4) * 34 * up + mid * lerp(2.5, 15, up); }
    else { const t = clamp((-n - 120) / 330, 0, 1), up = t * t * (3 - 2 * t); y = w + 3.4 + 50 * up + big * lerp(7, 34, up) + mid * lerp(3, 12, up) + smooth(20, 100, -n) * 2; }
    const b = Math.hypot((x - BOG.x) / BOG.rx, (z - BOG.z) / BOG.rz); y = lerp(y, riverLevel(BOG.x) + 4.2 + (vn(x * 0.11, z * 0.11) - 0.5) * 0.9, smooth(1.35, 0.85, b)); // bog floor
    const g = Math.abs(x + 128 + (z - 266) * 0.4) ; y -= 9 * smooth(46, 6, g) * smooth(200, 60, Math.abs(z - 266)); // the gully
    const l = Math.hypot(x - LAKE.x, z - LAKE.z); if (l < LAKE.r + 130) { const bowl = l < LAKE.r ? LAKE.y - 5 * (1 - (l / LAKE.r) ** 2) - 0.1 : LAKE.y + (l - LAKE.r) * 0.1; y = lerp(bowl, y, smooth(LAKE.r + 4, LAKE.r + 130, l)); }
    const e = Math.max(Math.abs(x), Math.abs(z)); y += 46 * smooth(430, 530, e) * smooth(20, 80, Math.abs(n)); // the valley closes at the edge of the map
    return y;
  }
  each(x, z, R, f) { const h = R / CELL, ci = (x + HALF) / CELL, cj = (z + HALF) / CELL; for (let j = Math.max(0, Math.ceil(cj - h)); j <= Math.min(N - 1, cj + h); j++) for (let i = Math.max(0, Math.ceil(ci - h)); i <= Math.min(N - 1, ci + h); i++) { const X = i * CELL - HALF, Z = j * CELL - HALF, d = Math.hypot(X - x, Z - z); if (d < R) f(j * N + i, X, Z, d); } }
  avg(x, z, R) { let s = 0, n = 0; this.each(x, z, R, (k) => { s += this.h[k]; n++; }); return s / Math.max(1, n); }

  bakeNormals() {
    const { h, nrm } = this;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, a = h[j * N + Math.max(0, i - 1)], b = h[j * N + Math.min(N - 1, i + 1)], c = h[Math.max(0, j - 1) * N + i], d = h[Math.min(N - 1, j + 1) * N + i], x = a - b, z = c - d, l = 1 / Math.hypot(x, 2 * CELL, z), o = k * 4; nrm[o] = 127.5 + 127.5 * x * l; nrm[o + 1] = 127.5 + 127.5 * z * l; nrm[o + 3] = 255; }
  }
  bakeCanopy() { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.nrm[(j * N + i) * 4 + 2] = this.canopy[(j >> 1) * S + (i >> 1)]; }
  // Lowest and highest ground in each square, so squares behind the camera can be skipped.
  minmax() {
    const L = []; let n = N / 4, lo = new Float32Array(n * n), hi = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let a = 1e9, b = -1e9; for (let y = 0; y <= 4; y++) for (let x = 0; x <= 4; x++) { const v = this.h[Math.min(N - 1, j * 4 + y) * N + Math.min(N - 1, i * 4 + x)]; if (v < a) a = v; if (v > b) b = v; } lo[j * n + i] = a - 0.8; hi[j * n + i] = b + 0.4; }
    L.push({ n, lo, hi });
    while (n > 2) { const m = n / 2, l2 = new Float32Array(m * m), h2 = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const a = j * 2 * n + i * 2; l2[j * m + i] = Math.min(lo[a], lo[a + 1], lo[a + n], lo[a + n + 1]); h2[j * m + i] = Math.max(hi[a], hi[a + 1], hi[a + n], hi[a + n + 1]); } n = m; lo = l2; hi = h2; L.push({ n, lo, hi }); }
    this.levels = L;
  }

  // --- Questions the car and the forest ask ---
  height(x, z) {
    const px = clamp((x + HALF) / CELL, 0, N - 1.001), pz = clamp((z + HALF) / CELL, 0, N - 1.001), i = px | 0, j = pz | 0, u = px - i, v = pz - j, k = j * N + i, h = this.h;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + N] * (1 - u) + h[k + N + 1] * u) * v;
  }
  normal(x, z, out) { const e = 0.6; return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }
  slope(x, z) { return Math.hypot(this.height(x + 1, z) - this.height(x - 1, z), this.height(x, z + 1) - this.height(x, z - 1)) / 2; }
  latAt(x, z) { const i = clamp(Math.round((x + HALF) / CELL), 0, N - 1), j = clamp(Math.round((z + HALF) / CELL), 0, N - 1); return this.lat[j * N + i]; }
  kindAt(x, z) { const i = clamp(Math.round((x + HALF) / CELL), 0, N - 1), j = clamp(Math.round((z + HALF) / CELL), 0, N - 1); return Math.abs(this.lat[j * N + i]) < 3.4 ? this.kind[j * N + i] : 0; }
  chan(c, x, z) { const px = clamp(x + HALF, 0, S - 1.001), pz = clamp(z + HALF, 0, S - 1.001), i = px | 0, j = pz | 0, u = px - i, v = pz - j, k = (j * S + i) * 4 + c, s = this.surf; return ((s[k] * (1 - u) + s[k + 4] * u) * (1 - v) + (s[k + S * 4] * (1 - u) + s[k + S * 4 + 4] * u) * v) / 255; }
  mud(x, z) { return this.chan(1, x, z) * 0.82 * (0.45 + 0.55 * this.wet); } // depth of soft ground in metres
  river(x, z) { return this.riverD[clamp(Math.round(z + HALF), 0, S - 1) * S + clamp(Math.round(x + HALF), 0, S - 1)]; }
  // Water surface over a point, or -1e9 on dry land.
  water(x, z) {
    if (this.river(x, z) < 24) return riverLevel(x);
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 8) return LAKE.y;
    if (Math.hypot((x - BOG.x) / BOG.rx, (z - BOG.z) / BOG.rz) < 1.02) return this.bogLevel ?? (this.bogLevel = riverLevel(BOG.x) + 3.98); return -1e9;
  }
  flow(x, z, out) { // speed and direction of the current
    const d = this.river(x, z); if (d > 12) return out.set(0, 0, 0); const i = this.riverIndex(x, z), a = RIVER_PTS[Math.max(0, i - 3)], b = RIVER_PTS[Math.min(RIVER_PTS.length - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ford = smooth(30, 12, Math.hypot(x - FORD.x, z - FORD.z)), v = lerp(1.15, 1.9, ford) * smooth(11.5, 5, d); return out.set(((b[0] - a[0]) / l) * v, 0, ((b[1] - a[1]) / l) * v);
  }
  riverIndex(x, z) { let k = clamp(Math.round(((x + 620) / 1260) * RIVER_PTS.length), 0, RIVER_PTS.length - 1), best = 1e9, bi = k; for (let i = Math.max(0, k - 90); i < Math.min(RIVER_PTS.length, k + 90); i += 2) { const d = (RIVER_PTS[i][0] - x) ** 2 + (RIVER_PTS[i][1] - z) ** 2; if (d < best) { best = d; bi = i; } } return bi; }

  // --- Ruts. Channel 0 is how far the surface has moved (metres), channel 1 how churned the mud is ---
  tile(tx, tz) {
    const key = tx * 4096 + tz; let t = this.tiles.get(key); if (t) return t;
    t = { tx, tz, d: new Float32Array(TN * TN * 2), used: false }; this.tiles.set(key, t);
    const X = tx * TILE, Z = tz * TILE, st = TILE / TN; let any = false;
    for (let q = -1; q < 2 && !any; q++) for (let p = -1; p < 2; p++) if (Math.abs(this.latAt(X + 8 + p * 8, Z + 8 + q * 8)) < 9) any = true;
    if (any) for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) {
      const x = X + (i + 0.5) * st, z = Z + (j + 0.5) * st; this.fresh(x, z); const o = (j * TN + i) * 2; t.d[o] = F[0]; t.d[o + 1] = F[1];
    }
    return t;
  }
  // Ruts, crowns and potholes left by everyone who came before.
  fresh(x, z) {
    F[0] = F[1] = 0; const px = clamp((x + HALF) / CELL, 0, N - 1.001), pz = clamp((z + HALF) / CELL, 0, N - 1.001), i = px | 0, j = pz | 0, k = j * N + i, L = this.lat, u = px - i, v = pz - j;
    const l0 = Math.abs(L[k]); if (l0 > 5) return; const kd = this.kind[k]; if (!kd) return;
    const la = (Math.abs(L[k]) * (1 - u) + Math.abs(L[k + 1]) * u) * (1 - v) + (Math.abs(L[k + N]) * (1 - u) + Math.abs(L[k + N + 1]) * u) * v, m = this.chan(1, x, z), wob = (vn(x * 0.12 + 5, z * 0.12) - 0.5) * 0.7, t = Math.abs(la - 0.78 + wob * 0.5);
    const deep = [0, 0.018, 0.05, 0.085, 0.02, 0.2][kd] * (0.45 + 1.1 * vn(x * 0.11, z * 0.11 + 30)) + (kd > 1 ? 0.14 * Math.max(0, m - 0.22) : 0), rut = smooth(0.3, 0.1, t), lump = (vn(x * 5.1, z * 5.1) - 0.5) * 0.035 * Math.min(1, m * 3);
    const hole = kd === 4 ? 0 : smooth(0.66, 0.86, vn(x * 0.42 + 70, z * 0.42)) * smooth(3, 1.6, la) * (kd === 1 ? 0.06 : 0.17) * (0.4 + m);
    F[0] = -deep * rut - hole + smooth(0.24, 0.4, t) * smooth(0.75, 0.45, t) * deep * 0.35 + lump * (rut + 0.4) * smooth(3.4, 2, la); F[1] = clamp(rut * Math.min(1, m * 3.2) + hole * 5, 0, 1) * smooth(4, 2.6, la);
  }
  deform(x, z) {
    const gx = x / 0.125 - 0.5, gz = z / 0.125 - 0.5, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
    return (this.cell(i, j) * (1 - u) + this.cell(i + 1, j) * u) * (1 - v) + (this.cell(i, j + 1) * (1 - u) + this.cell(i + 1, j + 1) * u) * v;
  }
  cell(i, j) { const tx = i >> 7, tz = j >> 7; if (tx !== lastX || tz !== lastZ || !lastT || lastO !== this) { lastT = this.tile(tx, tz); lastX = tx; lastZ = tz; lastO = this; } return lastT.d[((j & 127) * TN + (i & 127)) * 2]; }
  // Press a tyre into the ground between two points: `sink` is the depth wanted, `w` the tyre's half width.
  press(x0, z0, x1, z1, w, sink, churn, berm) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), R = w + 0.3, st = 0.125, i0 = Math.floor((Math.min(x0, x1) - R) / st), i1 = Math.ceil((Math.max(x0, x1) + R) / st), j0 = Math.floor((Math.min(z0, z1) - R) / st), j1 = Math.ceil((Math.max(z0, z1) + R) / st);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = (i + 0.5) * st, z = (j + 0.5) * st, t = L > 1e-4 ? clamp(((x - x0) * dx + (z - z0) * dz) / (L * L), 0, 1) : 0, d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t); if (d > R) continue;
      const T1 = this.tile(i >> 7, j >> 7), a = i & 127, b = j & 127, o = (b * TN + a) * 2, D = T1.d, y = D[o]; let ny = y;
      if (d < w + 0.09) { const want = -sink * smooth(w + 0.09, w - 0.03, d) + (((i * 7 + j * 13) & 3) - 1.5) * 0.006 * Math.min(1, sink * 9); if (want < y) ny = Math.max(want, y - 0.05); D[o + 1] = Math.max(D[o + 1], churn * smooth(w + 0.09, w, d)); }
      else { const q = smooth(R, w + 0.12, d) * berm * smooth(0.11, 0.0, y); ny = y + q; D[o + 1] = Math.max(D[o + 1], churn * 0.7 * smooth(R, w + 0.1, d)); }
      if (ny !== y || churn > 0) { D[o] = ny; T1.used = true; if (T1.x0 === undefined) { T1.x0 = a; T1.x1 = a; T1.y0 = b; T1.y1 = b; } else { if (a < T1.x0) T1.x0 = a; if (a > T1.x1) T1.x1 = a; if (b < T1.y0) T1.y0 = b; if (b > T1.y1) T1.y1 = b; } }
    }
  }

  // --- Graphics card copies ---
  textures() {
    const t = (d, n, f, ty, l) => { const x = new THREE.DataTexture(d, n, n, f, ty); x.minFilter = x.magFilter = l; x.wrapS = x.wrapT = THREE.ClampToEdgeWrapping; x.needsUpdate = true; return x; };
    this.tH = t(this.h, N, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter); this.tN = t(this.nrm, N, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter); this.tS = t(this.surf, S, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
    this.tN.generateMipmaps = this.tS.generateMipmaps = true; this.tN.minFilter = this.tS.minFilter = THREE.LinearMipmapLinearFilter;
    this.tD = t(new Float32Array(TN * WIN * TN * WIN * 2), TN * WIN, THREE.RGFormat, THREE.FloatType, THREE.LinearFilter); this.tD.internalFormat = 'RG16F'; this.tD.wrapS = this.tD.wrapT = THREE.RepeatWrapping;
    this.shown = new Array(WIN * WIN).fill(null);
  }
  // Keep the rut tiles around the car on the graphics card and send only what changed.
  sync(renderer, x, z, budget = 2) {
    const p = renderer.properties.get(this.tD); if (!p.__webglTexture) { renderer.initTexture(this.tD); }
    const gl = renderer.getContext(), cx = Math.floor(x / TILE), cz = Math.floor(z / TILE), jobs = [];
    const up = (t, x0, y0, w, h) => {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, TN); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (((t.tx % WIN) + WIN) % WIN) * TN + x0, (((t.tz % WIN) + WIN) % WIN) * TN + y0, w, h, gl.RG, gl.FLOAT, t.d);
    };
    renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(this.tD).__webglTexture);
    for (let b = -4; b < 4; b++) for (let a = -4; a < 4; a++) {
      const tx = cx + a + (x / TILE - cx > 0.5 ? 1 : 0), tz = cz + b + (z / TILE - cz > 0.5 ? 1 : 0), slot = (((tz % WIN) + WIN) % WIN) * WIN + (((tx % WIN) + WIN) % WIN), s = this.shown[slot];
      if (!s || s.tx !== tx || s.tz !== tz) jobs.push([Math.hypot(tx * TILE + 8 - x, tz * TILE + 8 - z), slot, tx, tz]);
      else if (s.x0 !== undefined) { up(s, s.x0, s.y0, s.x1 - s.x0 + 1, s.y1 - s.y0 + 1); s.x0 = undefined; }
    }
    jobs.sort((a, b) => a[0] - b[0]); if (budget < 2) while (jobs.length && jobs[jobs.length - 1][0] > 68) jobs.pop(); /* phones: squares out of sight can wait */
    for (const [, slot, tx, tz] of jobs.slice(0, budget)) { const old = this.shown[slot]; if (old && !old.used) this.tiles.delete(old.tx * 4096 + old.tz), (lastT = null); const t = this.tile(tx, tz); up(t, 0, 0, TN, TN); t.x0 = undefined; this.shown[slot] = t; }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    return jobs.length;
  }
}
const F = [0, 0]; let lastX = 0, lastZ = 0, lastT = null, lastO = null;
const smoothT = (t) => t * t * (3 - 2 * t);
