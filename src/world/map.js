// The valley on paper: river, places and roads. Metres, x east, z south, origin in the middle of the map.
export const SIZE = 1024, HALF = SIZE / 2;

export const RIVER = [[-620, -40], [-520, -66], [-430, -34], [-335, -72], [-268, -66], [-205, -38], [-130, 2], [-40, 26], [60, 6], [140, -22], [171, -27], [240, -12], [330, 34], [430, 20], [540, 46], [640, 40]];
export const riverLevel = (x) => 25 - x * 0.0085; // water surface height, falling gently to the east
export const FORD = { x: 171, z: -27, half: 17, depth: 0.5 };
export const LAKE = { x: 384, z: -384, r: 66, y: 66 };
export const BOG = { x: 292, z: 176, rx: 100, rz: 74 };

// `pad` is the radius of levelled ground, `find` how close you must come to discover the place.
export const PLACES = [
  { id: 'village', name: 'Kedrovka', ru: 'Кедровка', x: -20, z: 130, pad: 46, find: 45, icon: 'house', text: 'Forty people, one shop, one telephone. The motor pool keeps its cars here.' },
  { id: 'bridge', name: 'Timber bridge', ru: 'Деревянный мост', x: -205, z: -38, find: 22, icon: 'bridge', text: 'Log bridge from 1951. Dry, but it is the long way to anything in the east.' },
  { id: 'ford', name: 'Stone ford', ru: 'Каменный брод', x: 171, z: -27, find: 20, icon: 'water', text: 'Half a metre of fast water over round stones. The current pushes a light car downstream.' },
  { id: 'sawmill', name: 'Sawmill', ru: 'Лесопилка', x: -345, z: 24, pad: 30, find: 34, icon: 'saw', text: 'Works on the days when the diesel arrives. Fuel drums are kept behind the shed.' },
  { id: 'gully', name: 'Wet gully', ru: 'Мокрый лог', x: -128, z: 266, find: 26, icon: 'winch', text: 'Clay slope with trees on both sides. The best place in the valley to learn the winch.' },
  { id: 'bog', name: 'Rotten hollow', ru: 'Гнилая падь', x: 292, z: 176, find: 40, icon: 'bog', text: 'The trail goes straight through the bog. Deep ruts, no bottom. Lower the tyres first.' },
  { id: 'hut', name: 'Winter hut', ru: 'Зимовьё', x: 418, z: 294, pad: 16, find: 28, icon: 'hut', text: 'Hunters leave matches, salt and dry wood here for the next person.' },
  { id: 'lookout', name: 'Fire lookout', ru: 'Пожарная вышка', x: 110, z: 402, pad: 18, find: 26, icon: 'tower', text: 'Twenty-two metres of ladder. In a dry June someone sits up there day and night.' },
  { id: 'camp', name: 'Geologists\' camp', ru: 'Лагерь геологов', x: 230, z: -212, pad: 26, find: 32, icon: 'tent', text: 'Party No. 7. They drill in the day and argue about the results at night.' },
  { id: 'lake', name: 'Deaf lake', ru: 'Озеро Глухое', x: 318, z: -348, pad: 13, level: 67.4, find: 30, icon: 'lake', text: 'No echo here, so people call it deaf. There is a boat and a landing stage.' },
  { id: 'quarry', name: 'Rock cut', ru: 'Каменный карьер', x: 20, z: -330, pad: 24, find: 32, icon: 'rock', text: 'Stone for the road came from here. Now it is steps, ledges and loose rock.' },
  { id: 'mast', name: 'Radio mast', ru: 'Радиомачта', x: -270, z: -402, pad: 20, find: 28, icon: 'mast', text: 'The highest point of the valley. When it is silent, the whole valley is silent.' },
];
export const placeById = Object.fromEntries(PLACES.map((p) => [p.id, p]));

// Road joints that are not places.
const JOINTS = { bs: [-212.5, -23], bn: [-197.5, -53], j1: [-200, 32], n1: [-175, -106], n2: [175, -95], s2: [165, 46] };
export const NODES = { ...Object.fromEntries(PLACES.filter((p) => p.id !== 'bridge' && p.id !== 'ford' && p.id !== 'gully' && p.id !== 'bog').map((p) => [p.id, [p.x, p.z]])), ...JOINTS };

// kind: gravel, dirt, trail or rock. `w` is the half width. `bog` marks the stretch through the swamp.
export const ROADS = [
  { a: 'village', b: 'j1', kind: 'gravel', w: 2.7, via: [[-75, 104], [-140, 72]] },
  { a: 'j1', b: 'bs', kind: 'gravel', w: 2.6, via: [[-216, 6]] },
  { a: 'bs', b: 'bn', kind: 'bridge', w: 2.2, via: [] },
  { a: 'bn', b: 'n1', kind: 'gravel', w: 2.6, via: [[-188, -76]] },
  { a: 'sawmill', b: 'j1', kind: 'dirt', w: 2.5, via: [[-298, 46], [-246, 52]] },
  { a: 'n1', b: 'mast', kind: 'dirt', w: 2.4, via: [[-232, -148], [-310, -162], [-352, -212], [-300, -252], [-222, -250], [-160, -256], [-146, -292], [-200, -314], [-262, -320], [-304, -352]] },
  { a: 'n1', b: 'n2', kind: 'dirt', w: 2.4, via: [[-96, -92], [-8, -58], [84, -78]] },
  { a: 'village', b: 's2', kind: 'dirt', w: 2.5, via: [[52, 112], [116, 86]] },
  { a: 's2', b: 'n2', kind: 'trail', w: 2.5, ford: true, via: [[167, 8], [171, -27], [175, -60]] },
  { a: 'n2', b: 'camp', kind: 'dirt', w: 2.3, via: [[216, -128], [202, -172]] },
  { a: 'camp', b: 'lake', kind: 'trail', w: 2.2, pull: 0.0003, via: [[284, -240], [276, -292]] },
  { a: 'camp', b: 'quarry', kind: 'rock', w: 2.3, via: [[172, -256], [112, -260], [70, -312]] },
  { a: 'quarry', b: 'mast', kind: 'rock', w: 2.3, via: [[-52, -362], [-122, -346], [-184, -398]] },
  { a: 'village', b: 'lookout', kind: 'dirt', w: 2.3, via: [[-32, 192], [32, 236], [8, 302], [58, 348]] },
  { a: 's2', b: 'hut', kind: 'trail', w: 2.3, bog: true, via: [[214, 92], [252, 146], [302, 190], [352, 236]] },
  { a: 'lookout', b: 'hut', kind: 'dirt', w: 2.3, via: [[190, 372], [272, 394], [352, 362]] },
  { a: 'sawmill', b: 'lookout', kind: 'trail', w: 2.2, via: [[-362, 104], [-292, 172], [-222, 216], [-128, 266], [-48, 332], [26, 376]] },
];

// Catmull-Rom through the points, resampled at an even step.
export function sampleCurve(pts, step) {
  const raw = [], P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    for (let k = 0; k < 24; k++) {
      const t = k / 24, t2 = t * t, t3 = t2 * t, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3);
      raw.push([f(0), f(1)]);
    }
  }
  raw.push(P(pts.length - 1));
  const acc = [0]; for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const len = acc[acc.length - 1], n = Math.max(2, Math.round(len / step)), out = [];
  for (let i = 0, j = 1; i <= n; i++) {
    const s = (i / n) * len; while (j < raw.length - 1 && acc[j] < s) j++;
    const t = (s - acc[j - 1]) / Math.max(1e-6, acc[j] - acc[j - 1]);
    out.push([raw[j - 1][0] + (raw[j][0] - raw[j - 1][0]) * t, raw[j - 1][1] + (raw[j][1] - raw[j - 1][1]) * t]);
  }
  out.len = len; return out;
}
for (const r of ROADS) { r.pts = sampleCurve([NODES[r.a], ...r.via, NODES[r.b]], 0.5); r.len = r.pts.len; }
export const RIVER_PTS = sampleCurve(RIVER, 1);

// Shortest way by road between two spots. `avoid` skips a road, so a mission can offer both ways round.
export function route(fromX, fromZ, toX, toZ, { avoid = [] } = {}) {
  const near = (x, z) => { let best = { d: 1e9 }; ROADS.forEach((r, ri) => { if (avoid.includes(ri)) return; for (let i = 0; i < r.pts.length; i += 4) { const d = Math.hypot(r.pts[i][0] - x, r.pts[i][1] - z); if (d < best.d) best = { d, ri, i }; } }); return best; };
  const A = near(fromX, fromZ), B = near(toX, toZ); if (A.d > 1e8 || B.d > 1e8) return null;
  const cost = { gravel: 1, bridge: 1, dirt: 1.05, rock: 1.25, trail: 1.3 };
  if (A.ri === B.ri) { const p = ROADS[A.ri].pts, s = A.i <= B.i ? p.slice(A.i, B.i + 1) : p.slice(B.i, A.i + 1).reverse(); return pack([[fromX, fromZ], ...s.filter((_, i) => i % 4 === 0), [toX, toZ]], [A.ri]); }
  const dist = {}, prev = {}, done = new Set(), RA = ROADS[A.ri], RB = ROADS[B.ri], c = (r) => cost[r.kind] * (r.bog ? 1.5 : 1);
  dist[RA.a] = A.i * 0.5 * c(RA); dist[RA.b] = (RA.pts.length - 1 - A.i) * 0.5 * c(RA);
  for (;;) {
    let u = null; for (const k in dist) if (!done.has(k) && (u === null || dist[k] < dist[u])) u = k; if (u === null) break; done.add(u);
    ROADS.forEach((r, ri) => { if (avoid.includes(ri)) return; const v = r.a === u ? r.b : r.b === u ? r.a : null; if (!v || done.has(v)) return; const d = dist[u] + r.len * c(r); if (!(dist[v] <= d)) { dist[v] = d; prev[v] = [u, ri]; } });
  }
  const ea = (dist[RB.a] ?? 1e9) + B.i * 0.5 * c(RB), eb = (dist[RB.b] ?? 1e9) + (RB.pts.length - 1 - B.i) * 0.5 * c(RB); if (Math.min(ea, eb) > 1e8) return null;
  let n = ea <= eb ? RB.a : RB.b; const last = ea <= eb ? RB.pts.slice(0, B.i + 1) : RB.pts.slice(B.i).reverse(), chain = [last], used = [B.ri];
  while (prev[n]) { const [u, ri] = prev[n], r = ROADS[ri]; chain.unshift(r.a === u ? r.pts : r.pts.slice().reverse()); used.unshift(ri); n = u; }
  chain.unshift(n === RA.a ? RA.pts.slice(0, A.i + 1).reverse() : RA.pts.slice(A.i)); used.unshift(A.ri);
  return pack([[fromX, fromZ], ...chain.flatMap((s) => s.filter((_, i) => i % 4 === 0)), [toX, toZ]], used);
}
function pack(pts, roads) { let len = 0; const acc = [0]; for (let i = 1; i < pts.length; i++) { len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); acc.push(len); } return { pts, acc, len, roads }; }
export const roadIndex = (a, b) => ROADS.findIndex((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));
