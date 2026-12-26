import * as THREE from 'three';
import { rng, clamp } from '../util.js';
import { vn } from './terrain.js';

const canvas = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
// Leaf pictures keep their colour under the transparent parts, so edges do not turn white when they shrink.
function finish(c, fill, aniso = 8) {
  const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; if (a < 0.99) { for (let k = 0; k < 3; k++) d[i + k] = a < 0.02 ? fill[k] : d[i + k]; } }
  const mips = [{ data: d, width: c.width, height: c.height }]; // hand-made smaller copies that keep as much leaf as the big one
  const cover = (q, cut) => { let n = 0; for (let i = 3; i < q.length; i += 4) if (q[i] > cut) n++; return n / (q.length / 4); }, want = cover(d, 110); let w = c.width, h = c.height, src = d;
  while (w > 1 || h > 1) {
    const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, gg = 0, b = 0, a = 0, ws = 0; for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const k = (Math.min(h - 1, y * 2 + q) * w + Math.min(w - 1, x * 2 + p)) * 4, al = src[k + 3] + 1; r += src[k] * al; gg += src[k + 1] * al; b += src[k + 2] * al; a += src[k + 3]; ws += al; } const k = (y * W + x) * 4; o[k] = r / ws; o[k + 1] = gg / ws; o[k + 2] = b / ws; o[k + 3] = a / 4; }
    let s = 1; for (let it = 0; it < 6; it++) { const t = new Uint8ClampedArray(o.length); for (let i = 3; i < o.length; i += 4) t[i] = Math.min(255, o[i] * s); const cv = cover(t, 110); if (cv < want * 0.97) s *= 1.18; else break; } for (let i = 3; i < o.length; i += 4) o[i] = Math.min(255, o[i] * s);
    mips.push({ data: o, width: W, height: H }); src = o; w = W; h = H;
  }
  const t = new THREE.DataTexture(d, c.width, c.height); t.mipmaps = mips.map((m) => ({ ...m, data: new Uint8Array(m.data.buffer) })); t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
// All branch pictures grow from the bottom edge (first row of the data) to the top.
const flipped = (w, h, draw) => { const c = canvas(w, h), g = c.getContext('2d'); draw(g, w, h); return c; };

function spruce(seed, tint) {
  return finish(flipped(512, 512, (g, W, H) => {
    const r = rng(seed); g.lineCap = 'round';
    const needles = (x, y, a, len, w, dark) => { const n = Math.floor(len / 2.4); for (let i = 0; i < n; i++) { const t = i / n, px = x + Math.cos(a) * len * t, py = y + Math.sin(a) * len * t, nl = w * (1 - 0.6 * t * t) * (0.65 + r() * 0.5), v = (dark + 0.4 * t + r() * 0.35) * tint[3]; g.strokeStyle = rgb(tint[0] * v, tint[1] * v, tint[2] * v); g.lineWidth = 1.9; for (const s of [-1, 1]) { const b = a + s * (0.62 + r() * 0.4); g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(b) * nl, py + Math.sin(b) * nl); g.stroke(); } } };
    const twig = (x, y, a, len, dark, w = 9) => { g.strokeStyle = '#33261a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke(); needles(x, y, a, len, w, dark); };
    const up = Math.PI / 2; g.strokeStyle = '#43311f'; g.lineWidth = 6; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H * 0.9); g.stroke();
    let side = 1; for (let y = 16; y < H * 0.9; y += 15 + r() * 7) { side = -side; const t = y / H, L = W * 0.5 * Math.pow(Math.sin(Math.PI * (0.2 + 0.8 * (1 - t) * 0.9)), 0.9) * (0.62 + r() * 0.44); for (const s of r() < 0.62 ? [side, -side] : [side]) { const a = up - s * (0.86 + r() * 0.3) * (1 - t * 0.35), x0 = W / 2, y0 = y + r() * 10; twig(x0, y0, a, L, 0.36); for (let k = 0.28 + r() * 0.1; k < 0.92; k += 0.2 + r() * 0.08) { const q = L * k; twig(x0 + Math.cos(a) * q, y0 + Math.sin(a) * q, a + (r() < 0.6 ? -s : s) * -0.62, L * (1 - k) * 0.42 + 9, 0.46, 8); } } }
    needles(W / 2, 20, up, H * 0.93, 11, 0.42);
  }), [tint[0] * 0.4, tint[1] * 0.4, tint[2] * 0.4]);
}
const pine = () => finish(flipped(512, 512, (g, W, H) => { // long needles in brushes at the ends of crooked twigs
  const r = rng(5), brush = (x, y, a, R) => { for (let i = 0; i < 90; i++) { const b = a + (r() - 0.5) * 3.6, l = R * (0.55 + r() * 0.5), v = 0.45 + r() * 0.75; g.strokeStyle = rgb(92 * v, 122 * v, 62 * v); g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(b) * l * 0.6, y + Math.sin(b) * l * 0.6, x + Math.cos(b) * l, y + Math.sin(b) * l - 5); g.stroke(); } };
  const grow = (x, y, a, l, w, d) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.strokeStyle = '#7a5236'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (d > 0) { grow(X, Y, a + 0.25 + r() * 0.35, l * 0.8, w * 0.7, d - 1); grow(X, Y, a - 0.25 - r() * 0.35, l * 0.8, w * 0.7, d - 1); if (r() < 0.6) grow(X, Y, a, l * 0.7, w * 0.6, d - 1); } brush(X, Y, a, 50); if (d < 3) brush((x + X) / 2, (y + Y) / 2, a, 42); }; grow(W / 2, 0, Math.PI / 2, 118, 8, 3);
}), [40, 54, 28]);
const birch = (autumn) => finish(flipped(512, 512, (g, W, H) => {
  const r = rng(9 + autumn), leaf = (x, y) => { const v = 0.55 + r() * 0.65, y0 = r() < autumn; g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.fillStyle = y0 ? rgb(214 * v, 158 * v, 38 * v) : rgb(112 * v, 146 * v, 48 * v); const s = 9 + r() * 7; g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.9, -s * 0.1, 0, s); g.quadraticCurveTo(-s * 0.9, -s * 0.1, 0, -s); g.fill(); g.restore(); };
  const grow = (x, y, a, l, w, d) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.strokeStyle = '#4a3a30'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); for (let i = 0; i < 9; i++) { const t = r(); if (d < 4) leaf(x + (X - x) * t + (r() - 0.5) * 44, y + (Y - y) * t + (r() - 0.5) * 44); } if (d > 0) for (let i = 0; i < 3; i++) grow(X, Y, a + (r() - 0.5) * 1.5, l * (0.68 + r() * 0.2), w * 0.6, d - 1); }; grow(W / 2, 0, Math.PI / 2, 120, 6, 4);
}), [70, 84, 26]);
const fern = () => finish(flipped(256, 512, (g, W, H) => {
  const r = rng(3); g.strokeStyle = '#6a7a34'; g.lineWidth = 4; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H * 0.98); g.stroke();
  for (let y = 26; y < H * 0.97; y += 13) { const t = y / H, L = W * 0.48 * Math.pow(Math.sin(Math.PI * clamp(0.12 + t * 0.88, 0, 1)), 0.75) * (t < 0.12 ? t * 8 : 1); for (const s of [-1, 1]) { const v = 0.6 + r() * 0.5, a = s * (1.22 - t * 0.35), ax = Math.sin(a), ay = Math.cos(a); for (let q = 0; q < 1; q += 0.075) { const x = W / 2 + ax * L * q, Y = y + ay * L * q * 0.55, l = (1 - q * 0.75) * 12 + 2, k = v * (0.75 + 0.45 * q); g.fillStyle = rgb(74 * k, 122 * k, 38 * k); for (const e of [-1, 1]) { g.beginPath(); g.ellipse(x + e * 1, Y + e * l * 0.45, 3.4, l * 0.62, s * 0.3, 0, 6.3); g.fill(); } } } }
}), [36, 62, 18]);
const grass = (dry) => finish(flipped(256, 256, (g, W, H) => { const r = rng(21 + dry * 9); for (let i = 0; i < 74; i++) { const x = W * (0.06 + 0.88 * r()), l = H * (0.45 + 0.52 * r()), b = (r() - 0.5) * 80, v = 0.5 + r() * 0.65, d = r() < dry; g.fillStyle = d ? rgb(142 * v, 124 * v, 78 * v) : rgb(88 * v, 116 * v, 40 * v); g.beginPath(); g.moveTo(x - 2.2, 0); g.quadraticCurveTo(x + b * 0.2 - 2, l * 0.6, x + b, l); g.quadraticCurveTo(x + b * 0.2 + 3, l * 0.6, x + 2.2, 0); g.fill(); } }), [60, 74, 30]);
const berry = () => finish(flipped(256, 256, (g, W, H) => { const r = rng(33); for (let s = 0; s < 9; s++) { const x0 = W / 2 + (r() - 0.5) * 60, a = Math.PI / 2 + (r() - 0.5) * 1.5, l = 120 + r() * 110; g.strokeStyle = '#5a4a2c'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + Math.cos(a) * l, Math.sin(a) * l); g.stroke(); for (let i = 0; i < 26; i++) { const t = 0.2 + 0.8 * r(), x = x0 + Math.cos(a) * l * t + (r() - 0.5) * 34, y = Math.sin(a) * l * t + (r() - 0.5) * 30, v = 0.5 + r() * 0.65; g.fillStyle = r() < 0.05 ? rgb(190, 34, 28) : rgb(62 * v, 104 * v, 40 * v); g.beginPath(); g.ellipse(x, y, 9, 5.5, r() * 6, 0, 6.3); g.fill(); } } }), [30, 52, 20]);
const fireweed = () => finish(flipped(256, 512, (g, W, H) => { const r = rng(41); for (const [x, h] of [[128, 1], [70, 0.82], [186, 0.74]]) { g.strokeStyle = '#6a5a34'; g.lineWidth = 4; g.beginPath(); g.moveTo(128, 0); g.quadraticCurveTo(x, H * 0.25 * h, x, H * 0.96 * h); g.stroke(); for (let y = 40; y < H * 0.93 * h; y += 7) { const t = y / (H * h), up = t > 0.52, X = 128 + (x - 128) * Math.min(1, t * 2.2); for (const s of [-1, 1]) { const v = 0.65 + r() * 0.5; if (up) { g.fillStyle = rgb(112 * v, 62 * v, 92 * v); const w = (1 - t) * 38 + 4; g.beginPath(); g.ellipse(X + s * w * 0.6, y + r() * 6, 7.5, 6, 0, 0, 6.3); g.fill(); } else { g.fillStyle = rgb(74 * v, 104 * v, 44 * v); g.beginPath(); g.ellipse(X + s * 20, y + 8, 24, 4.4, s * 0.5, 0, 6.3); g.fill(); } } } } }), [70, 60, 50]);

function bark(kind) {
  const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), hgt = new Float32Array(W * H), cols = { spruce: [[58, 46, 38], [118, 100, 86]], pine: [[92, 52, 30], [182, 114, 68]], birch: [[186, 182, 172], [232, 230, 222]] }[kind], w = (x, n) => { const a = vn(x, n); return a; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = (x / W) * Math.PI * 2, X = Math.cos(a) * 3, Z = Math.sin(a) * 3; let v, s = 1; // wrapped round a cylinder so the seam is invisible
    if (kind === 'birch') { v = 0.6 + 0.4 * w(X * 4 + 9, y * 0.5 + Z * 4); const m = vn(a * 3.2 + 30, y * 0.24), n = vn(X * 1.1 + 60, y * 0.05 + Z * 1.1), e = vn(a * 5 + 70, y * 0.5); if (m > 0.8 && x > 6 && x < W - 6) s = 0.3; if (n > 0.83) s = 0.17; if (e > 0.86) s = Math.min(s, 0.5); } else { const q = kind === 'pine' ? [2.2, 0.03] : [3.4, 0.05]; const e = Math.abs(vn(X * q[0] + 11 + vn(y * 0.03, X) * 1.2, y * q[1] + Z * q[0]) * 2 - 1); v = clamp(e * 1.9, 0, 1) * 0.75 + 0.25 * w(X * 8 + 5, y * 0.3 + Z * 8); }
    const i = (y * W + x) * 4; hgt[y * W + x] = v * s; for (let k = 0; k < 3; k++) im.data[i + k] = (cols[0][k] + (cols[1][k] - cols[0][k]) * v) * s; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c), n = canvas(W, H), ng = n.getContext('2d'), ni = ng.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, dx = hgt[y * W + ((x + W - 1) % W)] - hgt[y * W + ((x + 1) % W)], dy = hgt[((y + 1) % H) * W + x] - hgt[((y + H - 1) % H) * W + x]; ni.data[i] = 128 + dx * 180; ni.data[i + 1] = 128 + dy * 180; ni.data[i + 2] = 230; ni.data[i + 3] = 255; } ng.putImageData(ni, 0, 0); const nt = new THREE.CanvasTexture(n);
  for (const q of [t, nt]) { q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 4; } t.colorSpace = THREE.SRGBColorSpace; return { map: t, normalMap: nt };
}

export function plantTextures() {
  return { spruce: spruce(1, [64, 92, 58, 1]), spruce2: spruce(7, [58, 88, 66, 0.95]), pine: pine(), birch: birch(0.16), fern: fern(), grass: grass(0.25), dry: grass(0.85), berry: berry(), fireweed: fireweed(), barkSpruce: bark('spruce'), barkPine: bark('pine'), barkBirch: bark('birch') };
}
