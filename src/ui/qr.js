// The square code a phone camera reads: draws a short address (up to 106 letters) as one SVG path. Byte mode, error level L, sizes 1 to 5, pattern 0.
const ROOM = [[19, 7], [34, 10], [55, 15], [80, 20], [108, 26]], EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; } const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
export function matrix(text) {
  const b = [...new TextEncoder().encode(text)], v = ROOM.findIndex(([d]) => b.length + 2 <= d); if (v < 0) return null; const [D, E] = ROOM[v], n = 21 + 4 * v;
  const c = [0x40 | (b.length >> 4)]; [b.length, ...b].forEach((x, i) => c.push(((x & 15) << 4) | ((b[i] ?? 0) >> 4))); for (let i = 0; c.length < D; i++) c.push(i % 2 ? 0x11 : 0xec);
  let g = [1]; for (let i = 0; i < E; i++) { const q = [...g, 0]; g.forEach((x, k) => (q[k + 1] ^= mul(x, EXP[i]))); g = q; } const r = [...c, ...Array(E).fill(0)]; for (let i = 0; i < D; i++) { const f = r[i]; if (f) g.forEach((x, k) => (r[i + k] ^= mul(x, f))); } const all = [...c, ...r.slice(D)];
  const m = Array.from({ length: n }, () => Array(n).fill(null)), set = (y, x, on) => { if (m[y]?.[x] !== undefined) m[y][x] = on ? 1 : 0; };
  for (const [y, x] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) { const d = Math.max(Math.abs(i - 3), Math.abs(j - 3)); set(y + i, x + j, d < 2 || d === 3); } // three corners
  if (v) for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) set(n - 7 + i, n - 7 + j, Math.max(Math.abs(i), Math.abs(j)) !== 1); for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (let i = 0; i < 15; i++) { const on = (0x77c4 >> i) & 1; set(i < 6 ? i : i < 8 ? i + 1 : n - 15 + i, 8, on); set(8, i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i, on); } set(n - 8, 8, 1);
  let k = 0, y = n - 1, up = -1; for (let x = n - 1; x > 0; x -= 2) { if (x === 6) x--; for (; y >= 0 && y < n; y += up) for (const q of [x, x - 1]) if (m[y][q] === null) { m[y][q] = (((all[k >> 3] ?? 0) >> (7 - (k & 7))) & 1) ^ ((y + q) % 2 === 0 ? 1 : 0); k++; } up = -up; y += up; } return m;
}
export function qr(text) { const m = matrix(text); if (!m) return ''; const n = m.length; return `<svg class="qr" viewBox="-3 -3 ${n + 6} ${n + 6}" role="img" aria-label="Code for the phone camera" shape-rendering="crispEdges"><path d="${m.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('')}"/></svg>`; }
