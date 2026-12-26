import * as THREE from 'three';
import { noise, clamp } from './util.js';

const canvas = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export const cache = {};
const once = (k, f) => (cache[k] ??= f());

const fbm = (x, y, w) => {
  let s = 0, a = 0.5;
  for (let o = 0; o < 5; o++) { s += a * noise(x * w, y * w, w); a *= 0.5; w *= 2; }
  return s;
};

// Tileable grit used to break up the vertex-coloured ground, plus its normal map.
export const ground = () => once('ground', () => {
  const N = 512, H = new Float32Array(N * N), c = canvas(N), n = canvas(N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    const peb = Math.pow(noise(u * 64, v * 64, 64), 5);
    H[y * N + x] = fbm(u, v, 8) * 0.75 + peb * 0.5;
  }
  const cx = c.getContext('2d'), nx = n.getContext('2d');
  const ci = cx.createImageData(N, N), ni = nx.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, h = H[y * N + x];
    const g = clamp(160 + h * 120 + (Math.random() - 0.5) * 22, 0, 255);
    ci.data.set([g, g, g, 255], i);
    const dx = H[y * N + ((x + 1) % N)] - H[y * N + ((x + N - 1) % N)];
    const dy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x];
    ni.data.set([clamp(128 - dx * 300, 0, 255), clamp(128 + dy * 300, 0, 255), 235, 255], i);
  }
  cx.putImageData(ci, 0, 0); nx.putImageData(ni, 0, 0);
  const tex = (k, srgb) => {
    const t = new THREE.CanvasTexture(k);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: tex(c, true), normal: tex(n) };
});

// A twig of leaves on transparent ground; tinted by vertex colour.
export const leaves = (kind) => once('leaves' + kind, () => {
  const c = canvas(256), g = c.getContext('2d');
  if (kind === 'needle') {
    for (let i = 0; i < 26; i++) {
      const y = 20 + i * 8.6, w = 14 + i * 4;
      for (let k = 0; k < 16; k++) {
        const s = k % 2 ? 1 : -1, l = w * (0.5 + Math.random() * 0.5), v = 150 + Math.random() * 105;
        g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 2.6;
        g.beginPath(); g.moveTo(128, y); g.lineTo(128 + s * l, y + l * 0.35 + Math.random() * 14); g.stroke();
      }
    }
  } else {
    for (let i = 0; i < 95; i++) {
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 104;
      const v = 130 + Math.random() * 125;
      g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(Math.random() * 6.28);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath(); g.ellipse(0, 0, 15, 8, 0, 0, 7); g.fill(); g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
});

export const puff = () => once('puff', () => {
  const c = canvas(128), g = c.getContext('2d');
  for (let i = 0; i < 22; i++) {
    const x = 64 + (Math.random() - 0.5) * 52, y = 64 + (Math.random() - 0.5) * 52, r = 14 + Math.random() * 20;
    const k = g.createRadialGradient(x, y, 0, x, y, r);
    k.addColorStop(0, 'rgba(255,255,255,.2)'); k.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = k; g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
});

export function text(str, { w = 512, h = 128, bg = '#b3201a', fg = '#f6ecd2', font = '700 84px "PT Sans Narrow","Arial Narrow",Arial', border = 0, worn = 0 } = {}) {
  return once('t' + str + w + bg, () => {
    const c = canvas(w, h), g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (border) { g.strokeStyle = fg; g.lineWidth = border; g.strokeRect(border * 1.5, border * 1.5, w - border * 3, h - border * 3); }
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = str.split('\n');
    lines.forEach((l, i) => g.fillText(l, w / 2, h * ((i + 0.54) / lines.length), w * 0.9));
    for (let i = 0; i < worn; i++) {
      g.fillStyle = `rgba(90,70,50,${Math.random() * 0.25})`;
      g.fillRect(Math.random() * w, Math.random() * h, Math.random() * 18, Math.random() * 6);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  });
}

// Stylised tile mosaic: sun rays, wheat and a rocket, the usual bus-stop vocabulary.
export const mosaic = () => once('mosaic', () => {
  const c = canvas(512, 256), g = c.getContext('2d');
  const pal = ['#1f6f8b', '#e0a030', '#c23b22', '#ead9b0', '#2f8f6b', '#174a63'];
  for (let y = 0; y < 256; y += 8) for (let x = 0; x < 512; x += 8) {
    const dx = x - 256, dy = y - 210, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    let k = d < 60 ? 2 : d < 76 ? 3 : d < 190 ? (Math.floor(a * 7) % 2 ? 1 : 3) : (Math.floor(d / 22) % 2 ? 0 : 5);
    if (Math.abs(x - 90) < 26 && y > 40 && y < 200 && Math.abs(x - 90) < (y - 30) * 0.5) k = y > 170 ? 2 : 3;
    if (Math.abs(x - 420 - Math.sin(y / 20) * 10) < 14 && y > 60) k = 4;
    g.fillStyle = pal[k]; g.fillRect(x, y, 7, 7);
    g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.2})`; g.fillRect(x, y, 7, 7);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
});
