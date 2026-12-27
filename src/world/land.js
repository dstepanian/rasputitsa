import { clamp, lerp, smooth, rng } from '../util.js';
import { HALF, SIZE, RIVER_PTS, riverLevel, FORD, LAKE, BOG, PLACES, NODES, ROADS } from './map.js';

// Works out the shape of the valley. Nothing here draws or needs the page, so a phone can do it on a second processor core (workOut, below).
export const N = 2048, CELL = SIZE / N; // half-metre height grid
export const S = 1024; // one-metre surface grid

// Fast value noise from a table; everything about the land comes from this, so the valley is the same each time.
const T = new Float32Array(65536); { const r = rng(1978); for (let i = 0; i < 65536; i++) T[i] = r(); }
export function vn(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = xi & 255, b = (xi + 1) & 255, c = (yi & 255) << 8, d = ((yi + 1) & 255) << 8;
  const p = T[a | c], q = T[b | c], r = T[a | d], s = T[b | d]; return (p + (q - p) * u) * (1 - v) + (r + (s - r) * u) * v;
}
export const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / n; };
const ridge = (x, y, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { const q = 1 - Math.abs(vn(x, y) * 2 - 1); s += a * q * q; n += a; a *= 0.5; x = x * 2.1 + 5.3; y = y * 2.1 + 31.7; } return s / n; };
export const WOB = (x, z) => (vn(x * 0.12 + 5, z * 0.12) - 0.5) * 0.35; // the tracks are not quite straight
const smoothT = (t) => t * t * (3 - 2 * t);

const PARTS = ['h', 'lat', 'kind', 'riverD', 'surf', 'nrm', 'levels', 'bridgeY'];
export class Land {
  constructor(ready) {
    if (ready) { for (const k of PARTS) this[k] = ready[k]; ROADS.forEach((r, i) => { r.y = ready.roads[i]; }); PLACES.forEach((p, i) => { if (ready.places[i] !== undefined) p.y = ready.places[i]; }); this.done = true; return; }
    this.h = new Float32Array(N * N); this.lat = new Float32Array(N * N).fill(99); this.kind = new Uint8Array(N * N); // lat: distance from the middle of the nearest road, signed
    this.riverD = new Float32Array(S * S).fill(99); this.surf = new Uint8Array(S * S * 4); this.nrm = new Uint8Array(N * N * 4);
  }
  pack() { const o = { roads: ROADS.map((r) => r.y), places: PLACES.map((p) => p.y) }; for (const k of PARTS) o[k] = this[k]; return o; }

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
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, a = h[j * N + Math.max(0, i - 1)], b = h[j * N + Math.min(N - 1, i + 1)], c = h[Math.max(0, j - 1) * N + i], d = h[Math.min(N - 1, j + 1) * N + i], x = a - b, z = c - d, l = 1 / Math.hypot(x, 2 * CELL, z), o = k * 4; nrm[o] = 127.5 + 127.5 * x * l; nrm[o + 1] = 127.5 + 127.5 * z * l; const la = Math.abs(this.lat[k]); nrm[o + 3] = la < 5.8 ? clamp((la + (this.kind[k] ? WOB(i * CELL - HALF, j * CELL - HALF) * smooth(2.5, 1, la) : 0)) / 6, 0, 1) * 255 : 255; } // last: distance from the middle of the road, 6 m is far
  }
  // Lowest and highest ground in each square, so squares behind the camera can be skipped.
  minmax() {
    const L = []; let n = N / 4, lo = new Float32Array(n * n), hi = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let a = 1e9, b = -1e9; for (let y = 0; y <= 4; y++) for (let x = 0; x <= 4; x++) { const v = this.h[Math.min(N - 1, j * 4 + y) * N + Math.min(N - 1, i * 4 + x)]; if (v < a) a = v; if (v > b) b = v; } lo[j * n + i] = a - 0.8; hi[j * n + i] = b + 0.4; }
    L.push({ n, lo, hi });
    while (n > 2) { const m = n / 2, l2 = new Float32Array(m * m), h2 = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const a = j * 2 * n + i * 2; l2[j * m + i] = Math.min(lo[a], lo[a + 1], lo[a + n], lo[a + n + 1]); h2[j * m + i] = Math.max(hi[a], hi[a + 1], hi[a + n], hi[a + n + 1]); } n = m; lo = l2; hi = h2; L.push({ n, lo, hi }); }
    this.levels = L;
  }

  height(x, z) {
    const px = clamp((x + HALF) / CELL, 0, N - 1.001), pz = clamp((z + HALF) / CELL, 0, N - 1.001), i = px | 0, j = pz | 0, u = px - i, v = pz - j, k = j * N + i, h = this.h;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + N] * (1 - u) + h[k + N + 1] * u) * v;
  }
}

// The same on another core. Gives null when that does not work here, and then the page does it itself.
export function workOut(tell) {
  return new Promise((done) => {
    let w, t; const end = (v) => { clearTimeout(t); w?.terminate(); done(v); }, wait = () => { clearTimeout(t); t = setTimeout(end, 30000, null); };
    try { w = new Worker(new URL('./land-worker.js', import.meta.url), { type: 'module' }); } catch { done(null); return; }
    wait(); w.onerror = w.onmessageerror = () => end(null); w.onmessage = ({ data }) => { if (data.land) end(data.land); else { wait(); tell(data.p); } };
  });
}
