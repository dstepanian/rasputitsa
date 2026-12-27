import * as THREE from 'three';
import { clamp, lerp, smooth } from '../util.js';
import { HALF, RIVER_PTS, riverLevel, FORD, LAKE, BOG } from './map.js';
import { Land, N, S, CELL, vn, fbm, WOB } from './land.js';
export { N, CELL, vn, fbm };

const TILE = 16, TN = 128, WIN = 8; // rut tiles: 16 m squares at 12.5 cm, an 8 x 8 window of them lives on the graphics card

export class Terrain extends Land {
  // `ready`: the land has already been worked out (see workOut).
  constructor(ready) {
    super(ready); this.canopy = new Uint8Array(S * S);
    this.tiles = new Map(); this.wet = 1; this.overlays = [];
  }

  bakeCanopy() { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.nrm[(j * N + i) * 4 + 2] = this.canopy[(j >> 1) * S + (i >> 1)]; }
  // --- Questions the car and the forest ask ---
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
    if (any) for (let j = -1; j <= TILE; j++) for (let i = -1; i <= TILE; i++) { // stones stand out of the ground, and a wheel does not press them flat
      if (!this.stoneIn(X + i, Z + j, G)) continue; const R = G.r * 0.95, a0 = Math.max(0, Math.floor((G.x - R - X) / st)), a1 = Math.min(TN - 1, Math.ceil((G.x + R - X) / st)), b0 = Math.max(0, Math.floor((G.z - R - Z) / st)), b1 = Math.min(TN - 1, Math.ceil((G.z + R - Z) / st)); if (a1 < a0 || b1 < b0) continue; const base = this.rest(G.x, G.z); t.s ??= new Uint8Array(TN * TN);
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const d = Math.hypot(X + (a + 0.5) * st - G.x, Z + (b + 0.5) * st - G.z) / R; if (d > 1) continue; const o = (b * TN + a) * 2, y = base + G.h * Math.sqrt(1 - d * d); if (y > t.d[o]) { t.d[o] = y; t.s[o >> 1] = 1; } }
    }
    return t;
  }
  // Ruts, crowns and potholes left by everyone who came before.
  fresh(x, z) {
    F[0] = F[1] = 0; const px = clamp((x + HALF) / CELL, 0, N - 1.001), pz = clamp((z + HALF) / CELL, 0, N - 1.001), i = px | 0, j = pz | 0, k = j * N + i, L = this.lat, u = px - i, v = pz - j;
    const l0 = Math.abs(L[k]); if (l0 > 5) return; const kd = this.kind[k]; if (!kd) return;
    const la = (Math.abs(L[k]) * (1 - u) + Math.abs(L[k + 1]) * u) * (1 - v) + (Math.abs(L[k + N]) * (1 - u) + Math.abs(L[k + N + 1]) * u) * v, m = this.chan(1, x, z), t = Math.abs(la + WOB(x, z) - 0.78), worn = vn(x * 0.11, z * 0.11 + 30);
    const q = this.nrm, nx = q[k * 4] / 127.5 - 1, nz = q[k * 4 + 1] / 127.5 - 1, flat = 1 - smooth(0.13, 0.27, Math.hypot(nx, nz)); // water runs off a slope and leaves no holes there
    const deep = [0, 0.024, 0.075, 0.115, 0.03, 0.2][kd] * (0.4 + 1.2 * worn) * (0.72 + 0.28 * flat) + (kd > 1 ? 0.14 * Math.max(0, m - 0.22) : 0), rut = smooth(0.34, 0.1, t), lump = (vn(x * 5.1, z * 5.1) - 0.5) * (0.018 + 0.03 * Math.min(1, m * 3)) + (vn(x * 2.3 + 9, z * 2.3) - 0.5) * [0, 0.014, 0.055, 0.07, 0.06, 0.03][kd] * (0.45 + 0.55 * flat) + (vn(x * 0.62 + 33, z * 0.62 + 12) - 0.5) * [0, 0.035, 0.15, 0.17, 0.05, 0.06][kd] * (0.3 + 0.7 * flat); // small lumps, and dips that rock the car
    const edge = smooth(3, 1.6, la) * (0.12 + 0.88 * flat), hole = kd === 4 ? 0 : smooth(0.66, 0.84, vn(x * 0.42 + 70, z * 0.42)) * edge * (kd === 1 ? 0.055 : 0.16) * (0.45 + m) + (kd === 5 ? 0 : smooth(0.7, 0.82, vn(x * 1.05 + 20, z * 1.05 + 60)) * edge * [0, 0.05, 0.065, 0.055, 0.02][kd]); // long hollows, and small sharp holes
    const mid = kd === 2 || kd === 3 ? smooth(0.42, 0.1, la) * deep * 0.45 : 0; // earth heaped up between the wheels
    F[0] = -deep * rut - hole + smooth(0.26, 0.42, t) * smooth(0.8, 0.46, t) * deep * 0.32 + mid + lump * (rut * 0.5 + 0.6) * smooth(3.4, 2, la); F[1] = clamp(rut * Math.min(1, m * 3.2) + hole * 5 * Math.min(1, m * 5), 0, 1) * smooth(4, 2.6, la);
  }
  rest(x, z) { this.fresh(x, z); return F[0]; }
  // Is there a stone in this square metre? Rare in the wheel tracks, more beside the road, many on a rocky one.
  stoneIn(cx, cz, o) {
    let h = Math.imul(cx + 7919, 374761393) ^ Math.imul(cz + 104729, 668265263); const r = () => { h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; r(); const p = r(); if (p > 0.62) return false;
    const x = cx + 0.15 + r() * 0.7, z = cz + 0.15 + r() * 0.7, i = Math.round((x + HALF) / CELL), j = Math.round((z + HALF) / CELL); if (i < 1 || j < 1 || i > N - 2 || j > N - 2) return false; const k = j * N + i, la = Math.abs(this.lat[k]), kd = this.kind[k]; if (la > 5.4 || !kd || kd === 5) return false;
    const t = Math.abs(la + WOB(x, z) - 0.78), lane = la < 2.1, w = lane ? [0, 0.012, 0.05, 0.1, 0.34][kd] * (t < 0.36 ? 0.4 : 1) : [0, 0.11, 0.13, 0.17, 0.6][kd]; if (p > w || this.chan(1, x, z) > 0.4 || this.riverD[Math.round(z + HALF) * S + Math.round(x + HALF)] < 9) return false;
    const q = r(); o.x = x; o.z = z; o.a = r(); o.b = r(); o.k = Math.floor(r() * 3); o.r = lane ? 0.07 + 0.13 * q * q + (kd === 4 ? 0.05 : 0) : 0.1 + 0.36 * q * q * q; o.h = o.r * (lane ? (kd === 1 ? 0.3 : 0.42) : 0.62); return true; // h: how far it stands out of the ground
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
      const T1 = this.tile(i >> 7, j >> 7), a = i & 127, b = j & 127, o = (b * TN + a) * 2, D = T1.d, y = D[o]; if (T1.s && T1.s[o >> 1]) continue; let ny = y;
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
const F = [0, 0], G = {}; let lastX = 0, lastZ = 0, lastT = null, lastO = null;
