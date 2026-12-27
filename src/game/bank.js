import FILE from '../sound/cars.bin?url';
// Real recordings of the cars, cut into engine loops and short sounds and packed at four bits a sample (IMA ADPCM), which every phone can read.
// Where they come from and how they were cut: src/sound/README.md.
const STEP = [7]; { let v = 7; const T = '8 9 10 11 12 13 14 16 17 19 21 23 25 28 31 34 37 41 45 50 55 60 66 73 80 88 97 107 118 130 143 157 173 190 209 230 253 279 307 337 371 408 449 494 544 598 658 724 796 876 963 1060 1166 1282 1411 1552 1707 1878 2066 2272 2499 2749 3024 3327 3660 4026 4428 4871 5358 5894 6484 7132 7845 8630 9493 10442 11487 12635 13899 15289 16818 18500 20350 22385 24623 27086 29794 32767'; for (v of T.split(' ')) STEP.push(+v); }
const IDX = [-1, -1, -1, -1, 2, 4, 6, 8];
function unpack(b, [at, n, scale, pred, idx], rate) {
  const buf = new AudioBuffer({ length: n, sampleRate: rate, numberOfChannels: 1 }), o = buf.getChannelData(0);
  for (let i = 0; i < n; i++) { const c = (b[at + (i >> 1)] >> ((i & 1) * 4)) & 15, s = STEP[idx], v = (s >> 3) + (c & 4 ? s : 0) + (c & 2 ? s >> 1 : 0) + (c & 1 ? s >> 2 : 0); pred = c & 8 ? Math.max(-32768, pred - v) : Math.min(32767, pred + v); idx = Math.max(0, Math.min(88, idx + IDX[c & 7])); o[i] = pred * scale; }
  return buf;
}
// Unpacked a little at a time, so the picture does not stop.
async function read() {
  const r = await fetch(FILE); if (!r.ok) throw new Error('The car sounds did not arrive'); const a = await r.arrayBuffer(), n = new DataView(a).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 4, n))), b = new Uint8Array(a, 4 + n), sounds = {};
  for (const k in h.items) { sounds[k] = unpack(b, h.items[k], h.rate); await new Promise((q) => setTimeout(q, 4)); } return { sounds, cars: h.cars };
}
let once = null; export const bank = () => (once ??= read().catch((e) => { once = null; throw e; }));
