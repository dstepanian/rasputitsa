import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Builder } from './builder.js';
import { clamp, lerp } from '../util.js';
import { buildArms } from './hands.js';

const CHROME = 0xe4e6e6, BLACK = 0x18181a, IVORY = 0xe6dab4, Hx = Math.PI / 2, rad = Math.PI / 180;
const FONT = '"PT Sans Narrow","Arial Narrow",Arial';

// Colours and seat layout per car, taken from photographs of the real cabins.
const TRIM = {
  pobeda: { seat: 0x6f6a62, pipe: 0x4c4843, door: 0x7d786e, low: 0x3a3733, lining: 0xb9b2a0, bench: true, wheelR: 0.212 },
  volga: { seat: 0x6d2028, pipe: 0x481218, door: 0x8fc0c4, low: 0x202326, lining: 0xc9c4b4, bench: true, wheelR: 0.208 },
  zhiguli: { seat: 0xa84f2a, pipe: 0x74331a, door: 0xa14a27, low: 0x8f4022, lining: 0xd8d5cb, wheelR: 0.198 },
  uaz: { seat: 0x2a2624, pipe: 0x161413, door: null, low: null, lining: 0x5f5c46, wheelR: 0.215 },
  niva: { seat: 0x232427, pipe: 0x111214, door: 0x26272a, low: 0x1d1e20, lining: 0xc4c3bd, wheelR: 0.195 },
  devyatka: { seat: 0x363d4a, pipe: 0x1f242d, door: 0x59626a, low: 0x4b535b, lining: 0xb4b5b2, wheelR: 0.19, tall: true },
};

// Everything is in car space: x forward, y up, z to the right. The dash faces -x, towards the driver.
export function buildInterior(id, s, era, mats, ctx) {
  const k = s.cabin, t = TRIM[id], fb = k.fb, Bt = k.belt, f = fb - 0.2, { sx, dz, inner, hole, floor, deck } = ctx;
  const root = new THREE.Group(), b = new Builder(), kill = [], needles = [], lit = [];
  const both = (fn) => { fn(1); fn(-1); }, Y = (y) => Bt + y;
  const rbox = (w, h, d, x, y, z, col, mat = 'vinyl', r = 0.02, rz = 0) => b.add(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), col, mat, x, y, z, 0, 0, rz);
  // Panel standing `out` proud of the dash face.
  const panel = (z, y, w, h, out, col, mat, r = 0.008) => rbox(out + 0.03, h, w, f - out / 2 + 0.015, Y(y), z, col, mat, r);
  const knob = (z, y, r, len, col, mat = 'lens', out = 0) => b.cyl(r, r * 0.92, len, f - out - len / 2, Y(y), z, col, mat, 0, 0, Hx, 18);
  const ring = (z, y, r, w, out, col = CHROME, mat = 'chrome') => b.add(new THREE.TorusGeometry(r, w, 10, 40), col, mat, f - out, Y(y), z, 0, Hx);
  // Extrude a cross-section across the car: [toward the driver from the windscreen base, height above the belt].
  const sweep = (prof, hw, col, mat, z0 = -hw, z1 = hw) => {
    const c = new THREE.CatmullRomCurve3(prof.map(([d, y]) => new THREE.Vector3(fb - d, Y(y), 0)), false, 'catmullrom', 0.12).getPoints(prof.length * 5), p = [], ix = [];
    c.forEach((q, i) => { p.push(q.x, q.y, z0, q.x, q.y, z1); if (i) ix.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); b.add(g, col, mat);
  };
  // Painted face: a small canvas on a plate facing the driver.
  const glow = 0.08;
  const face = (z, y, w, h, out, draw, round) => {
    const c = document.createElement('canvas'), W = (c.width = 512), H = (c.height = Math.round((512 * h) / w)), g = c.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g, W, H);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.45, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow });
    const m = new THREE.Mesh(round ? new THREE.CircleGeometry(w / 2, 40) : new THREE.PlaneGeometry(w, h), mat);
    m.position.set(f - out, Y(y), z); m.rotation.y = -Hx; m.userData.noShadow = true; root.add(m); kill.push(map, mat, m.geometry); lit.push([mat, 0.08, 0.55]);
    return { c, g, map, W, H };
  };
  const needle = (z, y, out, len, ang, get, col = 0xe8562a, w = 0.0032) => {
    const g = new THREE.BoxGeometry(len * 1.2, w, 0.0015); g.translate(len * 0.4, 0, 0);
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, roughness: 0.5 }); lit.push([mat, 0.25, 0.9]);
    const o = new THREE.Group(), m = new THREE.Mesh(g, mat); m.userData.noShadow = true; o.add(m); o.position.set(f - out - 0.003, Y(y), z); o.rotation.order = 'YXZ'; o.rotation.y = -Hx; root.add(o); kill.push(g, mat);
    needles.push({ m, ang, get, v: 0 });
  };
  // Ticks and numbers round an arc, angles in degrees counter-clockwise from the right.
  const scale = (g, cx, cy, R, a0, a1, n, every, labels, ink, size = 0.2, at = 0.66) => {
    g.strokeStyle = g.fillStyle = ink;
    for (let i = 0; i <= n; i++) { const a = -lerp(a0, a1, i / n) * rad, big = i % every === 0; g.lineWidth = R * (big ? 0.03 : 0.014); g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.93, cy + Math.sin(a) * R * 0.93); g.lineTo(cx + Math.cos(a) * R * (big ? 0.8 : 0.86), cy + Math.sin(a) * R * (big ? 0.8 : 0.86)); g.stroke(); }
    g.font = `700 ${R * size}px ${FONT}`; labels.forEach((l, i) => { const a = -lerp(a0, a1, i / (labels.length - 1)) * rad; g.fillText(l, cx + Math.cos(a) * R * at, cy + Math.sin(a) * R * at); });
  };
  const speed = (max) => (v) => (v.speed * 3.6) / max, fuel = (v) => v.fuel, rpm = (v) => v.rpm / 8000, warm = () => 0.55, arc = (a0, a1) => (q) => lerp(a0, a1, q);
  const upto = (max, st) => Array.from({ length: max / st + 1 }, (_, i) => i * st);
  let odo = null;
  const dial = (z, y, r, o) => { // round instrument: face, bezel, needle
    const F = face(z, y, r * 2, r * 2, o.out, (g, W) => {
      g.fillStyle = o.bg; g.fillRect(0, 0, W, W); const c = W / 2; scale(g, c, c, c, o.a0, o.a1, o.n, o.every, o.lab, o.ink, o.size, o.at);
      if (o.red) { g.strokeStyle = '#c8281c'; g.lineWidth = c * 0.05; g.beginPath(); g.arc(c, c, c * 0.9, -lerp(o.a0, o.a1, o.red[0]) * rad, -lerp(o.a0, o.a1, o.red[1]) * rad); g.stroke(); }
      g.fillStyle = o.ink; g.font = `600 ${c * (o.ts ?? 0.15)}px ${FONT}`; g.fillText(o.title ?? '', c, c * (o.ty ?? 1.32)); o.more?.(g, c);
    }, true);
    ring(z, y, r * 1.03, r * (o.rim ?? 0.07), o.out, o.rimCol ?? CHROME, o.rimMat ?? 'chrome');
    needle(z, y, o.out, r * (o.len ?? 0.74), arc(o.a0, o.a1), o.get, o.needle, r * 0.05); b.cyl(r * 0.1, r * 0.1, 0.006, f - o.out - 0.005, Y(y), z, o.hub ?? BLACK, 'lens', 0, 0, Hx, 14);
    return F;
  };
  const counter = (z, y, w, out, bg = '#101010', ink = '#f3efe2') => { odo = { ...face(z, y, w, w * 0.24, out + 0.0012, () => {}), bg, ink, last: -1, w: 0 }; };
  const script = (str, col, size = 0.6, font = 'italic 700') => (g, W, H) => { g.fillStyle = col; g.font = `${font} ${H * size}px Georgia,serif`; g.fillText(str, W / 2, H * 0.54); };
  const lampM = new THREE.MeshStandardMaterial({ color: 0x5a100c, emissive: 0xff2a14, emissiveIntensity: 0, roughness: 0.3 }); kill.push(lampM);
  const warning = (z, y, r, out) => { const g = new THREE.SphereGeometry(r, 12, 8), m = new THREE.Mesh(g, lampM); m.position.set(f - out, Y(y), z); m.scale.x = 0.5; m.userData.noShadow = true; root.add(m); kill.push(g); ring(z, y, r * 1.15, r * 0.2, out); };

  const metal = id === 'uaz';
  // --- Cabin shell: floor, bulkhead, door panels, roof lining ---
  const fw = Math.min(fb + 0.24, s.axleF - s.archR - 0.04), paint = s.paint, own = { door: t.door ?? paint, low: t.low ?? paint };
  const rear = hole[0], boot = s.axleR + s.archR * 0.4, wall = (x) => inner(x, 0.5)[1];
  // Between the rear wheel wells the floor and bench narrow.
  const well = s.axleR + s.archR + 0.02, wellW = s.hw - 0.43, cut = Math.max(rear, well);
  b.box(fw - cut, 0.02, wall(0) * 2, (fw + cut) / 2, floor, 0, 0x1d1c1b, 'rubber'); if (cut > rear) b.box(cut - rear, 0.02, wellW * 2, (cut + rear) / 2, floor, 0, 0x1d1c1b, 'rubber');
  for (let i = -9; i <= 9; i++) if (Math.abs(i) > 1) b.box(fw + 0.45, 0.006, 0.02, (fw - 0.45) / 2, floor + 0.012, i * 0.068, 0x272625, 'rubber');
  const front = (x, y0, col, mat) => { const p = [], ix = []; for (let i = 0; i <= 16; i++) { const q = i / 8 - 1, [y, z] = deck(x, Math.abs(q)); p.push(x, y - 0.004, Math.sign(q) * z * 0.985, x, y0, Math.sign(q) * z * 0.985); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); b.add(g, col, mat); };
  { const h = Math.min(Bt, deck(fw, 1)[0]) - 0.1 - floor; b.box(0.02, h, inner(fw, metal ? 1 : 0.5)[1] * 2 + (metal ? 0.02 : 0.05), fw + 0.004, floor + h / 2, 0, metal ? paint : 0x1b1b1c, metal ? 'enamel' : 'vinyl'); }
  front(fw, floor, id === 'uaz' ? paint : 0x1b1b1c, id === 'uaz' ? 'enamel' : 'vinyl'); front(fb + 0.055, Bt - 0.16, 0x141415, 'vinyl');
  b.add(new THREE.CylinderGeometry(0.13, 0.13, fw - rear, 14, 1, false, 0, Math.PI), id === 'uaz' ? paint : 0x232221, 'matte', (fw + rear) / 2, floor, 0, 0, 0, Hx);
  if (rear < boot - 0.3) b.box(boot - rear, 0.02, wall(rear) * 2, (boot + rear) / 2, s.wheelR + s.archR + 0.03, 0, id === 'uaz' ? paint : 0x232221, id === 'uaz' ? 'enamel' : 'matte'); // load floor over the arches
  const strip = (t0, t1, col, mat, off = 0) => both((sg) => { // follows the inside of the bodywork
    const p = [], ix = [], n = 26, m = 8; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const x = lerp(rear, fw, i / n), [y, z] = inner(x, lerp(t0, t1, j / m)); p.push(x, y, sg * (z - off)); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, c = a + m + 1; sg > 0 ? ix.push(a, a + 1, c, c, a + 1, c + 1) : ix.push(a, c, a + 1, c, c + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); b.add(g, col, mat);
  });
  const split = { volga: 0.42, pobeda: 0.35, devyatka: 0.34 }[id] ?? 0.2;
  strip(0, split, own.low, metal ? 'enamel' : 'vinyl'); strip(split, 0.86, own.door, metal ? 'enamel' : 'vinyl'); strip(0.86, 1, id === 'devyatka' ? t.door : id === 'zhiguli' ? BLACK : paint, id === 'devyatka' || id === 'zhiguli' ? 'vinyl' : 'enamel');
  const rail = (at, r, col, mat, x0 = -0.75, x1 = f + 0.02) => both((sg) => b.tube(Array.from({ length: 9 }, (_, i) => { const x = lerp(x0, x1, i / 8), [y, z] = inner(x, at); return [x, y, sg * (z - 0.002)]; }), r, col, mat, 6));
  const onDoor = (x, at, fn) => both((sg) => { const [y, z] = inner(x, at); fn(x, y, sg * z, sg); });
  const crank = (x, at, col, mat) => onDoor(x, at, (X, y, z, sg) => { b.cyl(0.02, 0.024, 0.02, X, y, z - sg * 0.012, col, mat, Hx, 0, 0, 16); b.bar([X, y, z - sg * 0.028], [X - 0.07, y - 0.05, z - sg * 0.036], 0.0065, col, mat); b.ball(0.014, X - 0.07, y - 0.05, z - sg * 0.045, metal || mat !== 'chrome' ? BLACK : IVORY, 'lens'); });
  const pull = (x, at, w, col, mat) => onDoor(x, at, (X, y, z, sg) => { rbox(w, 0.035, 0.05, X, y, z - sg * 0.026, col, mat, 0.014); });
  if (id === 'volga' || id === 'pobeda') { rail(split, 0.006, CHROME, 'chrome'); rail(0.86, 0.006, CHROME, 'chrome'); crank(0.3, 0.72, CHROME, 'chrome'); crank(0.12, 0.72, CHROME, 'chrome'); pull(0.02, 0.6, 0.2, id === 'volga' ? BLACK : IVORY, 'vinyl'); }
  if (id === 'zhiguli') { for (const a of [0.86, 0.55, 0.3]) rail(a, 0.005, CHROME, 'chrome'); for (let i = 0; i < 26; i++) onDoor(-0.7 + i * 0.05, 0.7, (X, y, z, sg) => b.box(0.004, (Bt - floor) * 0.27, 0.004, X, y, z - sg * 0.004, t.pipe, 'vinyl')); crank(0.32, 0.45, CHROME, 'chrome'); pull(0.05, 0.6, 0.24, BLACK, 'vinyl'); crank(0.38, 0.74, CHROME, 'chrome'); }
  if (id === 'niva') { rail(0.86, 0.008, BLACK, 'vinyl'); for (let i = 0; i < 7; i++) rail(0.16 + i * 0.035, 0.004, 0x35363a, 'vinyl', -0.3, 0.3); crank(0.2, 0.62, 0x2c2d30, 'lens'); pull(-0.02, 0.6, 0.26, BLACK, 'vinyl'); }
  if (id === 'devyatka') { strip(0.52, 0.8, 0x9a948a, 'matte', 0.004); rail(0.52, 0.007, BLACK, 'vinyl'); rail(0.8, 0.007, BLACK, 'vinyl'); crank(0.42, 0.42, BLACK, 'lens'); pull(0.02, 0.47, 0.42, 0x3d444b, 'vinyl'); onDoor(0.44, 0.66, (X, y, z, sg) => rbox(0.12, 0.05, 0.016, X, y, z - sg * 0.01, BLACK, 'vinyl', 0.008)); onDoor(0.24, 0.58, (X, y, z, sg) => b.bar([X, y - 0.07, z - sg * 0.03], [X + 0.02, y + 0.07, z - sg * 0.02], 0.011, BLACK, 'vinyl')); }
  if (metal) { onDoor(0.15, 0.4, (X, y, z, sg) => rbox(0.5, 0.2, 0.01, X, y, z - sg * 0.004, paint, 'enamel', 0.004)); pull(0.1, 0.78, 0.16, BLACK, 'metal'); }
  ctx.lining(b, t.lining);
  // Visors and mirror.
  const vis = id === 'devyatka' || id === 'niva' ? 0x2b2c2f : metal ? 0x3a3c2f : t.lining;
  for (const z of [-0.33, 0.33]) rbox(0.15, 0.014, 0.36, k.ft - 0.09, k.roof - 0.028, z, vis, 'vinyl', 0.006, 0.12);
  // The mirror is its own part: turned towards the driver, with glass that main.js can feed a live picture of the road behind.
  const MW = 0.2, MH = 0.056, mirror = new THREE.Group(), glassOff = new THREE.MeshStandardMaterial({ color: 0xcfd6da, roughness: 0.03, metalness: 1, envMapIntensity: 1.2 });
  // Hung where the driver can see all of it: far enough from the eye, just behind the sloping glass.
  const ex = sx + 0.04, my = k.roof - ({ uaz: 0.15, niva: 0.13 }[id] ?? 0.115), mx = Math.max(k.ft + 0.02, Math.min(ex + 0.46, k.ft - 0.035 + ((k.roof - my) * (fb - k.ft)) / (k.roof - Bt))), mz = Math.min(-0.03, dz + (mx - ex) * 0.62);
  mirror.position.set(mx, my, mz); mirror.rotation.y = -0.5 * Math.atan2(mz - dz, mx - ex);
  { const m = new Builder(), w = MW / 2, h = MH / 2, r = 0.014, sh = new THREE.Shape(); m.add(new RoundedBoxGeometry(0.024, MH + 0.012, MW + 0.014, 4, 0.011), id === 'volga' || id === 'pobeda' ? 0x9a9c9a : BLACK, 'lens'); mirror.add(m.build(mats));
    sh.moveTo(-w + r, -h); sh.lineTo(w - r, -h); sh.quadraticCurveTo(w, -h, w, -h + r); sh.lineTo(w, h - r); sh.quadraticCurveTo(w, h, w - r, h); sh.lineTo(-w + r, h); sh.quadraticCurveTo(-w, h, -w, h - r); sh.lineTo(-w, -h + r); sh.quadraticCurveTo(-w, -h, -w + r, -h);
    const g = new THREE.ShapeGeometry(sh, 6), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - p.getX(i) / MW, 0.5 + p.getY(i) / MH); // left and right swapped, as in a mirror
    const glass = new THREE.Mesh(g, glassOff); glass.rotation.y = -Hx; glass.position.x = -0.0128; glass.userData.noShadow = true; mirror.add(glass); mirror.userData.glass = glass; kill.push(g, glassOff); }
  root.add(mirror); b.bar([mx + 0.006, my + MH / 2, mz], [k.ft + 0.045, k.roof - 0.015, mz], 0.007, BLACK, 'metal');

  // --- Seats ---
  const seat = (x, z, w, y, back, pleats = 5) => {
    rbox(0.5, 0.15, w, x + 0.02, y, z, t.seat, 'vinyl', 0.055, 0.08); rbox(0.13, back, w, x - 0.27, y + back / 2, z, t.seat, 'vinyl', 0.055, 0.2);
    for (let i = 0; i < pleats; i++) { const q = z + ((i + 0.5) / pleats - 0.5) * w * 0.74; b.box(0.36, 0.004, 0.006, x + 0.04, y + 0.0775, q, t.pipe, 'vinyl', 0, 0, 0.08); b.box(0.004, back * 0.62, 0.006, x - 0.196 - 0.012, y + back * 0.56, q, t.pipe, 'vinyl', 0, 0, 0.2); }
    both((sg) => b.box(0.4, 0.005, 0.006, x + 0.03, y + 0.076, z + sg * w * 0.4, t.pipe, 'vinyl', 0, 0, 0.08));
    b.box(0.4, 0.1, w * 0.86, x, y - 0.11, z, BLACK, 'rubber');
  };
  const eyeY = k.roof - 0.16, sy = eyeY - 0.86, bh = Math.min(0.56, eyeY - 0.12 - sy);
  if (t.bench) seat(sx - 0.02, 0, wall(0) * 1.76, sy, bh, 16); else for (const z of [dz, -dz]) seat(sx - 0.02, z, 0.5, sy, bh + (t.tall ? 0.02 : 0), 6);
  if (t.tall) for (const z of [dz, -dz]) { rbox(0.08, 0.14, 0.26, sx - 0.44, sy + bh + 0.07, z, t.seat, 'vinyl', 0.035, 0.16); both((sg) => b.bar([sx - 0.4, sy + bh - 0.04, z + sg * 0.06], [sx - 0.43, sy + bh + 0.05, z + sg * 0.06], 0.006, CHROME, 'chrome')); }
  if (metal) for (const z of [dz, -dz]) b.tube([[sx - 0.32, sy + bh - 0.04, z - 0.2], [sx - 0.42, sy + bh + 0.02, z - 0.14], [sx - 0.42, sy + bh + 0.02, z + 0.14], [sx - 0.32, sy + bh - 0.04, z + 0.2]], 0.013, 0x5a3a28, 'vinyl', 8); // grab rail
  seat(ctx.rearSeat + 0.27, 0, cut > rear + 0.1 ? wellW * 2 : wall(-0.7) * 1.8, Math.max(sy, 0.55), Math.min(bh, Bt + 0.1 - Math.max(sy, 0.55)), 16);

  { const y0 = Math.max(sy, 0.55), y1 = Math.min(y0 + bh, Bt + (id === 'volga' ? 0.05 : 0.1)), a = Math.max(y0, s.wheelR + s.archR + 0.05), h = y1 - a; if (h > 0.1) rbox(0.12, h, wall(-0.7) * (id === 'volga' ? 1.62 : 1.84), ctx.rearSeat - 0.012 - ((a + y1) / 2 - (y0 + y1) / 2) * 0.2, (a + y1) / 2, 0, t.seat, 'vinyl', 0.05, 0.2); } // rear backrest above the wheel wells

  // --- Pedals, levers ---
  for (const [z, w] of [[dz - 0.13, 0.06], [dz - 0.02, 0.06], [dz + 0.1, 0.045]]) { b.box(0.02, w > 0.05 ? 0.07 : 0.17, w, fw - 0.14, floor + 0.13, z, 0x232323, 'rubber', 0, 0, -0.5); b.bar([fw - 0.12, floor + 0.14, z], [fw - 0.02, floor + 0.32, z], 0.008, 0x2c2c2c, 'metal'); }
  const lever = (x, z, h, lean, col = BLACK, r = 0.022) => { b.cyl(0.022, 0.06, 0.07, x, floor + 0.13, z, 0x161616, 'rubber', 0, 0, 0, 16); b.bar([x, floor + 0.12, z], [x - lean, floor + h, z], 0.0075, 0x2a2a2a, 'metal', 8); b.ball(r, x - lean, floor + h + r * 0.6, z, col, 'lens', 1, 1.1, 1, 16); };
  if (id === 'zhiguli' || id === 'devyatka') lever(f - 0.02, 0, 0.42, 0.1); if (id === 'niva') { rbox(0.5, 0.12, 0.24, f - 0.06, floor + 0.1, 0, 0x232427, 'vinyl', 0.03); lever(f + 0.02, -0.02, 0.42, 0.1); lever(f - 0.14, -0.05, 0.3, 0.06); lever(f - 0.14, 0.05, 0.3, 0.06); }
  if (metal) { lever(f + 0.04, 0, 0.48, 0.1); lever(f - 0.02, 0.1, 0.38, 0.08); lever(f - 0.08, 0.14, 0.34, 0.08); b.bar([f - 0.04, floor + 0.05, -0.1], [f - 0.12, floor + 0.36, -0.1], 0.013, 0x202020, 'metal'); }
  if (!metal && !t.bench) b.bar([sx - 0.05, floor + 0.14, 0.03], [sx + 0.16, floor + 0.3, 0.03], 0.012, BLACK, 'vinyl', 8);

  // --- Dashboards ---
  const hw = inner(f, 0.88)[1] + 0.01;
  if (id === 'pobeda') {
    // Painted steel with a rolled top; strip of oblong gauges, big round speedometer and matching clock.
    sweep([[-0.07, -0.03], [0.02, 0.012], [0.12, 0.015], [0.18, -0.01], [0.2, -0.05], [0.2, -0.19], [0.17, -0.225], [0.1, -0.23]], hw, paint, 'enamel');
    const cream = 0xe9dfc2;
    for (const sg of [-1, 1]) { panel(sg * 0.44, -0.085, 0.44, 0.075, 0.01, cream, 'enamel', 0.006); both((q) => b.box(0.004, 0.004, 0.44, f - 0.011, Y(-0.085 + q * 0.036), sg * 0.44, CHROME, 'chrome')); }
    panel(0, -0.095, 0.24, 0.13, 0.014, cream, 'enamel', 0.01); panel(0, -0.075, 0.13, 0.055, 0.03, 0x3a3430, 'lens', 0.006); both((sg) => knob(sg * 0.085, -0.125, 0.013, 0.025, IVORY, 'lens', 0.014)); knob(0, -0.137, 0.01, 0.02, IVORY, 'lens', 0.014);
    const oldDial = { bg: '#6f665a', ink: '#f6eed8', out: 0.036, rim: 0.09, needle: 0xf2ead2, hub: 0xd8d0b8 };
    for (const z of [-0.165, 0.165]) b.cyl(0.069, 0.073, 0.04, f - 0.0145, Y(-0.085), z, CHROME, 'chrome', 0, 0, Hx, 36);
    dial(-0.165, -0.085, 0.065, { ...oldDial, a0: 215, a1: -35, n: 24, every: 4, lab: upto(120, 20), size: 0.24, title: 'КМ/ЧАС', get: speed(120) }); counter(-0.165, -0.0595, 0.036, 0.0365);
    dial(0.165, -0.085, 0.065, { ...oldDial, a0: 90, a1: -270, n: 60, every: 5, lab: ['', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], size: 0.22, at: 0.7, get: () => 0.42, len: 0.55 });
    [['БЕНЗИН', '0', 'П', fuel], ['ВОДА', '40', '100', warm], ['МАСЛО', '0', '4', warm], ['ЗАРЯД', '–', '+', warm]].forEach(([n, a, c, get], i) => {
      const z = -0.29 - i * 0.092; face(z, -0.085, 0.078, 0.05, 0.0165, (g, W, H) => { g.fillStyle = '#5f574c'; g.fillRect(0, 0, W, H); g.strokeStyle = '#cfc6ae'; g.lineWidth = 10; g.strokeRect(0, 0, W, H); scale(g, W / 2, H * 0.98, H * 0.86, 140, 40, 8, 4, ['', '', ''], '#f6eed8'); g.font = `700 ${H * 0.22}px ${FONT}`; g.fillText(a, W * 0.14, H * 0.42); g.fillText(c, W * 0.86, H * 0.42); g.font = `600 ${H * 0.16}px ${FONT}`; g.fillText(n, W / 2, H * 0.86); });
      needle(z, -0.107, 0.0165, 0.034, arc(140, 40), get, 0xf2ead2, 0.0022); });
    for (let i = 0; i < 9; i++) b.box(0.006, 0.0035, 0.38, f - 0.012, Y(-0.113 + i * 0.007), 0.46, 0x8f866f, 'vinyl'); knob(0.46, -0.085, 0.012, 0.02, IVORY, 'lens', 0.012);
    rbox(0.07, 0.014, 0.17, fb - 0.03, Y(0.03), 0, CHROME, 'chrome', 0.006); for (let i = -3; i <= 3; i++) b.box(0.05, 0.004, 0.014, fb - 0.034, Y(0.037), i * 0.022, BLACK, 'rubber');
    for (const z of [-0.52, -0.2, 0.05, 0.16]) knob(z, -0.175, 0.012, 0.028, IVORY); warning(-0.1, -0.165, 0.007, 0.003);
  } else if (id === 'volga') {
    // Padded top, half-moon speedometer with a green lens, gauge bar under it, speaker, radio and clock.
    sweep([[0.2, -0.045], [0.205, -0.17], [0.18, -0.215], [0.1, -0.225]], hw, paint, 'enamel'); sweep([[-0.07, -0.03], [0.03, 0.018], [0.14, 0.02], [0.2, -0.005], [0.212, -0.03], [0.2, -0.048]], hw, 0x27343f, 'vinyl');
    b.box(0.006, 0.006, hw * 2, f - 0.006, Y(-0.05), 0, CHROME, 'chrome');
    const z0 = dz, R = 0.098, y0 = -0.075; // speedometer dome
    b.add(new THREE.CylinderGeometry(R * 1.1, R * 1.14, 0.09, 40, 1, false, 0, Math.PI), 0x27343f, 'vinyl', f + 0.02, Y(y0 - 0.005), z0, 0, 0, Hx);
    face(z0, y0 + R / 2, R * 2, R, 0.0275, (g, W, H) => { g.clearRect(0, 0, W, H); g.beginPath(); g.arc(W / 2, H, H, Math.PI, 0); g.closePath(); g.clip(); const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#4fc3ae'); q.addColorStop(1, '#0f6a62'); g.fillStyle = q; g.fillRect(0, 0, W, H); scale(g, W / 2, H, H, 172, 8, 32, 4, upto(160, 20), '#effff6', 0.15, 0.68); g.font = `600 ${H * 0.11}px ${FONT}`; g.fillText('км/ч', W / 2, H * 0.6); });
    needle(z0, y0 + 0.004, 0.0275, R * 0.78, arc(172, 8), speed(160), 0xffe9c0, 0.003); b.add(new THREE.TorusGeometry(R * 1.05, 0.006, 8, 36, Math.PI), CHROME, 'chrome', f - 0.029, Y(y0), z0, 0, -Hx); counter(z0, y0 + 0.017, 0.05, 0.028);
    panel(z0, y0 - 0.032, 0.36, 0.058, 0.03, CHROME, 'chrome', 0.014); panel(z0, y0 - 0.032, 0.34, 0.044, 0.032, 0xe9e2cb, 'enamel', 0.008);
    [['БЕНЗИН', '0', 'П', fuel], ['ВОДА', '40', '100', warm], ['МАСЛО', '0', '5', warm], ['АМПЕР', '–', '+', warm]].forEach(([n, a, c, get], i) => { const z = z0 - 0.123 + i * 0.082, y = y0 - 0.032; face(z, y, 0.074, 0.037, 0.034, (g, W, H) => { g.fillStyle = '#efe8d2'; g.fillRect(0, 0, W, H); scale(g, W / 2, H * 1.02, H * 0.9, 140, 40, 8, 4, ['', '', ''], '#2c3a3c'); g.font = `700 ${H * 0.24}px ${FONT}`; g.fillText(a, W * 0.13, H * 0.42); g.fillText(c, W * 0.87, H * 0.42); g.font = `600 ${H * 0.17}px ${FONT}`; g.fillText(n, W / 2, H * 0.86); }); needle(z, y - 0.018, 0.034, 0.027, arc(140, 40), get, 0xc23a22, 0.002); });
    panel(0.03, -0.1, 0.27, 0.085, 0.008, CHROME, 'chrome', 0.006); face(0.03, -0.1, 0.255, 0.072, 0.0095, (g, W, H) => { g.fillStyle = '#8b9698'; g.fillRect(0, 0, W, H); g.fillStyle = '#3f484b'; for (let i = 0; i < W; i += 8) for (let j = 0; j < H; j += 8) g.fillRect(i, j, 5, 5); g.fillStyle = '#f4f6f4'; g.strokeStyle = '#222'; g.lineWidth = 5; g.font = `italic 700 ${H * 0.5}px Georgia,serif`; g.strokeText('Волга', W / 2, H / 2); g.fillText('Волга', W / 2, H / 2); });
    panel(0.03, -0.172, 0.21, 0.04, 0.02, 0xb9bfbf, 'metal', 0.006); for (let i = 0; i < 5; i++) panel(-0.025 + i * 0.0275, -0.175, 0.022, 0.018, 0.03, IVORY, 'lens', 0.003); both((sg) => knob(0.03 + sg * 0.09, -0.172, 0.011, 0.022, IVORY, 'lens', 0.02));
    dial(0.27, -0.11, 0.046, { bg: '#15181a', ink: '#f0eee2', out: 0.014, a0: 90, a1: -270, n: 60, every: 5, lab: ['', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], size: 0.24, at: 0.66, get: () => 0.36, needle: 0xf0eee2, len: 0.55 });
    panel(0.52, -0.115, 0.32, 0.12, 0.004, paint, 'enamel', 0.004); knob(0.52, -0.075, 0.009, 0.014, CHROME, 'chrome', 0.004); for (const z of [-0.6, -0.12, 0.2, 0.33]) knob(z, -0.18, 0.012, 0.028, IVORY); warning(-0.13, -0.115, 0.007, 0.003);
  } else if (id === 'zhiguli') {
    // Stitched black padding, hooded oblong instrument block and the full-width aluminium strip.
    sweep([[-0.07, -0.03], [0.02, 0.014], [0.11, 0.012], [0.2, -0.03], [0.225, -0.07], [0.215, -0.108], [0.18, -0.115]], hw, 0x1b1b1d, 'vinyl'); sweep([[0.18, -0.16], [0.17, -0.22], [0.08, -0.23]], hw, 0x18181a, 'vinyl');
    for (let z = -0.68; z < 0.7; z += 0.055) if (Math.abs(z - dz) > 0.18) b.tube([[fb - 0.11, Y(0.013), z], [fb - 0.2, Y(-0.0285), z], [fb - 0.225, Y(-0.07), z], [fb - 0.216, Y(-0.104), z]], 0.0022, 0x0b0b0c, 'rubber', 4);
    panel(0, -0.138, hw * 2, 0.044, 0.004, 0xc3c6c8, 'metal', 0.004); for (let i = 0; i < 6; i++) b.box(0.003, 0.0016, hw * 2, f - 0.005, Y(-0.155 + i * 0.0065), 0, 0x6e7274, 'metal'); both((sg) => b.box(0.005, 0.004, hw * 2, f - 0.005, Y(-0.138 + sg * 0.021), 0, 0x5b3a22, 'lens'));
    rbox(0.17, 0.16, 0.36, f + 0.045, Y(-0.02), dz, 0x1b1b1d, 'vinyl', 0.03); panel(dz, -0.024, 0.312, 0.118, 0.043, 0xd3d6d7, 'chrome', 0.012); panel(dz, -0.024, 0.296, 0.104, 0.044, 0xd9dbda, 'metal', 0.006);
    const w = 0.28, h = 0.066, yf = -0.01; // straight scale: the pointer pivots below it
    face(dz, yf, w, h, 0.0455, (g, W, H) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#0e0f10'); q.addColorStop(0.36, '#17181a'); q.addColorStop(0.37, '#c9c4b4'); q.addColorStop(1, '#a9a596'); g.fillStyle = q; g.fillRect(0, 0, W, H); g.font = `700 ${H * 0.21}px ${FONT}`; upto(160, 20).forEach((l, i) => { const x = W * (0.15 + (i / 8) * 0.64); g.fillStyle = '#f4f2ea'; g.fillText(l, x, H * 0.18); g.strokeStyle = '#222'; g.lineWidth = 2.5; const px = W * 0.47; g.beginPath(); g.moveTo(x, H * 0.4); g.lineTo(lerp(x, px, 0.16), H * 0.55); g.stroke(); }); g.fillStyle = '#eee'; g.font = `600 ${H * 0.15}px ${FONT}`; g.fillText('км/ч', W * 0.9, H * 0.18); g.fillStyle = '#26231d'; g.fillText('БЕНЗ.', W * 0.075, H * 0.55); g.fillText('ВОДА', W * 0.925, H * 0.55); g.fillStyle = '#b3261c'; g.fillRect(W * 0.02, H * 0.9, W * 0.05, H * 0.06); });
    const p = { z: dz - 0.0085, y: yf - h * 0.46 }; needle(p.z, p.y, 0.0455, 0.05, (q) => Math.atan2(0.05, lerp(-0.0896, 0.0896, q)) / rad, speed(160), 0xe8562a, 0.0026); counter(p.z, yf - 0.021, 0.045, 0.0465, '#1a1a1a');
    needle(dz - 0.119, yf - 0.031, 0.0455, 0.026, arc(150, 40), fuel, 0xd8321c, 0.0022); needle(dz + 0.119, yf - 0.031, 0.0455, 0.026, arc(140, 30), warm, 0xd8321c, 0.0022);
    for (let i = 0; i < 3; i++) { panel(dz - 0.1 + i * 0.03, -0.062, 0.02, 0.007, 0.046, [0x2c2c2c, 0x5a1c16, 0x5a1c16][i], 'lens', 0.002); panel(dz + 0.04 + i * 0.03, -0.062, 0.02, 0.007, 0.046, [0x1c4a2c, 0x1c4a2c, 0x24346a][i], 'lens', 0.002); } warning(dz - 0.005, -0.062, 0.005, 0.047);
    for (const z of [-0.06, 0.12]) { b.cyl(0.052, 0.054, 0.012, fb - 0.12, Y(0.014), z, 0x101011, 'vinyl', 0, 0, 0.24, 28); for (let i = -4; i <= 4; i++) b.box(0.09 * Math.sqrt(1 - (i / 5) ** 2), 0.004, 0.0035, fb - 0.12, Y(0.021), z + i * 0.0105, 0x35363a, 'vinyl', 0, 0, 0.24); }
    panel(-0.03, -0.138, 0.19, 0.04, 0.012, BLACK, 'lens', 0.004); face(-0.03, -0.132, 0.12, 0.018, 0.0135, (g, W, H) => { g.fillStyle = '#101010'; g.fillRect(0, 0, W, H); g.fillStyle = '#e8e4d6'; g.font = `600 ${H * 0.6}px ${FONT}`; g.fillText('55  60  70  80  100  140  160', W / 2, H * 0.4); g.fillStyle = '#d8432a'; g.fillRect(W * 0.6, 0, 4, H); }); both((sg) => knob(-0.03 + sg * 0.08, -0.138, 0.011, 0.02, 0x2a2a2c, 'lens', 0.012));
    panel(0.14, -0.138, 0.11, 0.032, 0.008, 0x9b9fa1, 'metal', 0.004); for (const y of [-0.13, -0.146]) panel(0.14 + (y + 0.138) * 2, y, 0.02, 0.006, 0.02, BLACK, 'lens', 0.002);
    for (let i = 0; i < 3; i++) panel(-0.62 + i * 0.034, -0.138, 0.028, 0.026, 0.012, BLACK, 'lens', 0.003); panel(0.46, -0.19, 0.4, 0.06, -0.01, 0x202022, 'vinyl', 0.006); knob(0.46, -0.178, 0.01, 0.014, CHROME, 'chrome', -0.01);
  } else if (id === 'uaz') {
    // Bare painted steel: speedometer, plate of four gauges, warning lamps, data plate and grab rail.
    sweep([[-0.06, -0.03], [0.04, 0.0], [0.13, -0.002], [0.17, -0.02], [0.2, -0.08], [0.215, -0.16], [0.19, -0.215], [0.12, -0.235], [0.05, -0.22]], hw, paint, 'enamel');
    sweep([[0.05, 0.008], [0.13, 0.008], [0.165, -0.008]], 0.5, 0x2c4a34, 'vinyl', -0.05, 0.6); panel(0.02, -0.112, 0.52, 0.12, 0.012, paint, 'enamel', 0.012);
    const mil = { bg: '#121314', ink: '#eef0e6', out: 0.03, needle: 0xf4f2e6, rimCol: 0x2a2b2a, rimMat: 'metal' };
    dial(-0.155, -0.108, 0.054, { ...mil, a0: 225, a1: -45, n: 24, every: 4, lab: upto(120, 20), size: 0.25, title: 'км/ч', get: speed(120) }); counter(-0.155, -0.13, 0.036, 0.0305); b.cyl(0.055, 0.06, 0.03, f - 0.0135, Y(-0.108), -0.155, 0x2a2b2a, 'metal', 0, 0, Hx, 32);
    panel(0.095, -0.112, 0.345, 0.085, 0.02, 0x8b9089, 'metal', 0.01); both((sg) => both((q) => b.cyl(0.004, 0.004, 0.004, f - 0.021, Y(-0.112 + q * 0.035), 0.095 + sg * 0.163, 0x55585a, 'metal', 0, 0, Hx)));
    [['БЕНЗИН', ['0', '½', 'П'], fuel], ['ВОДА', ['40', '80', '120'], warm], ['МАСЛО', ['0', '2', '6'], warm], ['АМПЕР', ['-20', '0', '20'], warm]].forEach(([n, lab, get], i) => dial(-0.03 + i * 0.083, -0.112, 0.034, { ...mil, out: 0.024, a0: 200, a1: -20, n: 8, every: 4, lab, size: 0.3, at: 0.56, title: n, ts: 0.21, ty: 1.5, get, rim: 0.09 }));
    warning(-0.05, -0.045, 0.007, 0.004); [0x1d5a30, 0x8a1c14, 0x8a1c14, 0x24427a].forEach((c, i) => { b.ball(0.007, f - 0.004, Y(-0.045), 0.02 + i * 0.045, c, 'lens', 0.6, 1, 1); ring(0.02 + i * 0.045, -0.045, 0.008, 0.0018, 0.003); });
    [-0.1, -0.03, 0.03, 0.09, 0.15, 0.21].forEach((z, i) => { b.cyl(0.008, 0.008, 0.02, f - 0.02, Y(-0.195), z, 0x9a9d98, 'metal', 0, 0, Hx, 12); if (i !== 2 && i !== 4) b.cyl(0.013, 0.012, 0.018, f - 0.036, Y(-0.195), z, BLACK, 'lens', 0, 0, Hx, 16); });
    panel(0.33, -0.112, 0.06, 0.08, 0.008, 0x3f472f, 'enamel', 0.006); for (let i = 0; i < 4; i++) b.box(0.006, 0.016, 0.006, f - 0.012, Y(-0.075), 0.31 + i * 0.013, BLACK, 'rubber');
    b.tube([[f + 0.03, Y(-0.075), 0.44], [f - 0.05, Y(-0.07), 0.46], [f - 0.055, Y(-0.07), 0.6], [f - 0.05, Y(-0.07), 0.72], [f + 0.02, Y(-0.075), 0.74]], 0.011, paint, 'enamel', 10); ring(0.6, -0.14, 0.03, 0.004, 0.012); knob(0.6, -0.14, 0.028, 0.012, 0xc8ccc8, 'chrome');
    face(-0.6, -0.11, 0.17, 0.1, 0.021, (g, W, H) => { g.fillStyle = '#c9cbc2'; g.fillRect(0, 0, W, H); g.strokeStyle = g.fillStyle = '#33352e'; g.lineWidth = 3; g.strokeRect(6, 6, W - 12, H - 12); g.font = `700 ${H * 0.12}px ${FONT}`; g.fillText('СКОРОСТИ ДВИЖЕНИЯ', W / 2, H * 0.14); for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(12, H * (0.12 + i * 0.14)); g.lineTo(W - 12, H * (0.12 + i * 0.14)); g.stroke(); } for (const q of [0.3, 0.65]) { g.beginPath(); g.moveTo(W * q, H * 0.26); g.lineTo(W * q, H - 12); g.stroke(); } g.font = `600 ${H * 0.1}px ${FONT}`; ['1', '2', '3', '4'].forEach((r, i) => { g.fillText(r, W * 0.16, H * (0.33 + i * 0.14)); g.fillText(['30', '55', '80', '100'][i], W * 0.47, H * (0.33 + i * 0.14)); g.fillText(['15', '28', '40', '50'][i], W * 0.82, H * (0.33 + i * 0.14)); }); });
    b.tube([[fw - 0.05, Y(-0.22), -0.1], [f + 0.02, Y(-0.32), -0.07], [f, Y(-0.38), 0.05], [f + 0.02, Y(-0.32), 0.2], [fw - 0.05, Y(-0.22), 0.4]], 0.032, 0x55564e, 'rubber', 12); // heater hose
  } else if (id === 'niva') {
    // Deep black hood with two large dials and a small fuel gauge, round vents, padded shelf on the right.
    sweep([[-0.07, -0.03], [0.02, 0.012], [0.12, 0.012], [0.19, -0.015], [0.215, -0.05], [0.205, -0.09]], hw, 0x1f2023, 'vinyl'); sweep([[0.2, -0.085], [0.17, -0.1], [0.1, -0.11]], hw, 0x161719, 'vinyl', 0.12, hw); sweep([[0.2, -0.085], [0.2, -0.2], [0.14, -0.23]], hw, 0x1a1b1d, 'vinyl', -hw, 0.12);
    rbox(0.19, 0.19, 0.54, f + 0.045, Y(-0.055), -0.355, 0x1c1d20, 'vinyl', 0.03); panel(-0.355, -0.06, 0.49, 0.15, 0.051, 0x101113, 'vinyl', 0.02);
    const lada = { bg: '#0c0d0e', ink: '#eef0ea', out: 0.056, needle: 0xf0522c, rimCol: 0x2b2c2f, rimMat: 'lens', rim: 0.1, a0: 225, a1: -45 };
    dial(-0.47, -0.055, 0.062, { ...lada, n: 32, every: 4, lab: [0, 10, 20, 30, 40, 50, 60, 70, 80], title: '×100 об/мин', ts: 0.13, get: rpm, red: [0.69, 0.75] });
    dial(-0.312, -0.055, 0.062, { ...lada, n: 32, every: 4, lab: upto(160, 20), title: 'км/ч', get: speed(160) }); counter(-0.312, -0.031, 0.042, 0.0565);
    dial(-0.175, -0.032, 0.033, { ...lada, a0: 200, a1: -20, n: 8, every: 4, lab: ['0', '½', '1'], size: 0.32, at: 0.55, title: 'БЕНЗИН', ts: 0.2, ty: 1.5, get: fuel }); warning(-0.195, -0.098, 0.009, 0.055); b.ball(0.009, f - 0.055, Y(-0.098), -0.155, 0xc88a1c, 'lens', 0.5, 1, 1); ring(-0.155, -0.098, 0.0105, 0.002, 0.055);
    for (const z of [0.02, 0.18]) { b.cyl(0.05, 0.052, 0.012, fb - 0.11, Y(0.014), z, 0x101113, 'vinyl', 0, 0, 0.12, 28); for (let i = -4; i <= 4; i++) b.box(0.086 * Math.sqrt(1 - (i / 5) ** 2), 0.004, 0.0035, fb - 0.11, Y(0.021), z + i * 0.01, 0x3a3b3f, 'vinyl', 0, 0, 0.12); }
    panel(0.44, -0.06, 0.42, 0.075, 0.02, 0x222327, 'vinyl', 0.016); b.box(0.2, 0.014, 0.52, f + 0.05, Y(-0.2), 0.42, 0x1d1e21, 'vinyl'); b.box(0.02, 0.035, 0.52, f - 0.05, Y(-0.19), 0.42, 0x1d1e21, 'vinyl');
    panel(0.02, -0.15, 0.2, 0.14, 0.012, 0x202124, 'vinyl', 0.01); for (let i = 0; i < 3; i++) { panel(-0.03 + i * 0.05, -0.105, 0.036, 0.022, 0.02, BLACK, 'lens', 0.003); knob(-0.03 + i * 0.05, -0.15, 0.012, 0.018, [0x8a1c14, 0x3a3b3f, 0x2a4a8a][i], 'lens', 0.012); } panel(0.02, -0.192, 0.15, 0.036, 0.016, 0x0c0c0d, 'lens', 0.004); for (const z of [-0.6, -0.54]) knob(z, -0.165, 0.014, 0.022, CHROME, 'chrome');
  } else {
    // Angular grey plastic: tall square instrument hood, stacked centre and oblong vents.
    const grey = 0x5b656d, dark = 0x474f56;
    sweep([[-0.07, -0.03], [0.02, 0.01], [0.1, 0.01], [0.17, -0.012], [0.2, -0.045], [0.2, -0.12], [0.17, -0.135]], hw, grey, 'vinyl'); sweep([[0.17, -0.13], [0.2, -0.145], [0.195, -0.24], [0.1, -0.25]], hw, dark, 'vinyl');
    rbox(0.22, 0.19, 0.46, f + 0.05, Y(-0.02), -0.345, grey, 'vinyl', 0.022); panel(-0.345, -0.03, 0.392, 0.132, 0.061, 0x0d0e10, 'lens', 0.008);
    const w = 0.38, h = 0.12, yf = -0.03;
    face(-0.345, yf, w, h, 0.0625, (g, W, H) => {
      g.fillStyle = '#0d0e10'; g.fillRect(0, 0, W, H); const u = W / w, X = (z) => W / 2 + z * u, Yy = (y) => H / 2 - y * u;
      scale(g, X(-0.045), Yy(0), 0.055 * u, 225, -45, 32, 4, [0, 10, 20, 30, 40, 50, 60, 70, 80], '#e9ebe4', 0.2); scale(g, X(0.11), Yy(0), 0.055 * u, 225, -45, 36, 4, upto(180, 20), '#e9ebe4', 0.18);
      scale(g, X(-0.14), Yy(-0.045), 0.036 * u, 140, 40, 4, 2, ['0', '½', '1'], '#e9ebe4', 0.28, 1.14); scale(g, X(-0.14), Yy(0.01), 0.036 * u, 140, 40, 4, 2, ['50', '90', '130'], '#e9ebe4', 0.24, 1.14);
      g.strokeStyle = '#c8281c'; g.lineWidth = 4; g.beginPath(); g.arc(X(-0.045), Yy(0), 0.05 * u, -lerp(225, -45, 0.72) * rad, -lerp(225, -45, 1) * rad); g.stroke(); g.fillStyle = '#e9ebe4'; g.font = `600 ${0.0085 * u}px ${FONT}`; g.fillText('×100 об/мин', X(-0.045), Yy(-0.034)); g.fillText('км/ч', X(0.11), Yy(-0.04)); });
    needle(-0.39, yf, 0.0625, 0.043, arc(225, -45), rpm, 0xff7a2a, 0.0026); needle(-0.235, yf, 0.0625, 0.043, arc(225, -45), speed(180), 0xff7a2a, 0.0026); needle(-0.485, yf - 0.045, 0.0625, 0.028, arc(140, 40), fuel, 0xff7a2a, 0.0022); needle(-0.485, yf + 0.01, 0.0625, 0.028, arc(140, 40), warm, 0xff7a2a, 0.0022);
    counter(-0.235, yf - 0.027, 0.036, 0.063); warning(-0.515, yf + 0.052, 0.005, 0.063);
    panel(0.03, -0.075, 0.24, 0.2, 0.03, grey, 'vinyl', 0.012); const vent = (z, y, vw, out) => { panel(z, y, vw, 0.042, out, 0x1a1c1f, 'vinyl', 0.004); for (let i = -2; i <= 2; i++) b.box(0.008, 0.003, vw * 0.92, f - out - 0.003, Y(y + i * 0.0078), z, 0x3a4046, 'vinyl'); };
    vent(-0.025, -0.015, 0.095, 0.034); vent(0.085, -0.015, 0.095, 0.034); vent(-0.64, -0.075, 0.09, 0.008); vent(0.64, -0.075, 0.09, 0.008);
    panel(0.03, -0.068, 0.19, 0.045, 0.036, 0x111214, 'lens', 0.004); face(0.03, -0.062, 0.12, 0.018, 0.0375, (g, W, H) => { g.fillStyle = '#16240f'; g.fillRect(0, 0, W, H); g.fillStyle = '#9fe07a'; g.font = `600 ${H * 0.62}px ${FONT}`; g.fillText('МАЯК  101.7', W / 2, H * 0.54); }); both((sg) => knob(0.03 + sg * 0.08, -0.068, 0.011, 0.016, 0x2a2c30, 'lens', 0.036));
    for (let i = 0; i < 3; i++) { panel(0.03, -0.108 - i * 0.017, 0.15, 0.004, 0.033, BLACK, 'rubber', 0.001); panel(0.0 + i * 0.035, -0.108 - i * 0.017, 0.014, 0.012, 0.042, 0xc8cac8, 'lens', 0.002); }
    panel(0.42, -0.075, 0.42, 0.05, 0.006, dark, 'vinyl', 0.008); panel(0.44, -0.19, 0.46, 0.08, 0.006, dark, 'vinyl', 0.008); panel(0.44, -0.165, 0.09, 0.018, 0.012, BLACK, 'vinyl', 0.004);
    panel(-0.57, -0.185, 0.2, 0.085, 0.01, dark, 'vinyl', 0.008); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) b.box(0.004, 0.009, 0.009, f - 0.011, Y(-0.215 + j * 0.019), -0.64 + i * 0.016, 0x2e3439, 'vinyl');
  }

  // --- Steering wheel, column and stalks. Local frame: x right, y up, z towards the driver ---
  const R = t.wheelR, wc = [sx + 0.45, Bt + (k.roof - 0.16 - Bt) - ({ zhiguli: 0.345, devyatka: 0.335, uaz: 0.4 }[id] ?? 0.385), dz], tilt = id === 'uaz' ? 0.62 : 0.45;
  const hold = new THREE.Group(); hold.position.set(...wc); hold.rotation.order = 'YXZ'; hold.rotation.y = -Hx; hold.rotation.x = -tilt; root.add(hold);
  const w = new Builder(), c = new Builder(), ivory = id === 'pobeda' || id === 'volga', rim = ivory ? IVORY : id === 'devyatka' ? 0x33393f : 0x121213;
  w.add(new THREE.TorusGeometry(R, { zhiguli: 0.0095, niva: 0.0135, devyatka: 0.0135 }[id] ?? 0.0115, 12, 64), rim, 'lens');
  const spoke = (deg, r0, r1, a, e, col, mat = 'lens', z = -0.012) => { const sh = new THREE.Shape(); sh.moveTo(r0, -a / 2); sh.lineTo(r1, -e / 2); sh.lineTo(r1, e / 2); sh.lineTo(r0, a / 2); const th = Math.min(0.012, e * 0.8), g = new THREE.ExtrudeGeometry(sh, { depth: th * 0.4, bevelThickness: th * 0.3, bevelSize: Math.min(0.004, e * 0.3), bevelOffset: -Math.min(0.004, e * 0.3), bevelSegments: 3 }); g.translate(0, 0, -th * 0.2); g.rotateY(Math.atan2(z, r1 - r0)); g.rotateZ(deg * rad); w.add(g, col, mat, 0, 0, z * 1.1); };
  const hub = (r, d, col, mat, z = 0) => w.cyl(r, r * 1.08, d, 0, 0, z, col, mat, Hx, 0, 0, 32);
  const badge = (sizeX, sizeY, z, draw, y = 0) => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = Math.round((256 * sizeY) / sizeX); const g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g, cv.width, cv.height); const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.35, transparent: true }), m = new THREE.Mesh(new THREE.PlaneGeometry(sizeX, sizeY), mat); m.position.set(0, y, z); m.userData.noShadow = true; kill.push(map, mat, m.geometry); return m; };
  const marks = [];
  if (id === 'pobeda') {
    for (const d of [0, 180]) spoke(d, 0.03, R, 0.034, 0.02, IVORY); hub(0.045, 0.045, IVORY, 'lens', -0.006); hub(0.031, 0.05, CHROME, 'chrome', -0.004); marks.push(badge(0.046, 0.046, 0.0225, (g, W, H) => { g.fillStyle = '#a01c18'; g.beginPath(); g.arc(W / 2, H / 2, W * 0.46, 0, 7); g.fill(); g.fillStyle = '#f0e6c8'; g.font = `700 ${H * 0.56}px Georgia,serif`; g.fillText('М', W / 2, H * 0.53); }));
  } else if (id === 'volga') {
    for (const d of [12, 168]) spoke(d, 0.03, R, 0.036, 0.022, IVORY); spoke(270, 0.03, R, 0.016, 0.012, CHROME, 'chrome'); hub(0.05, 0.036, IVORY, 'lens', -0.008); hub(0.043, 0.044, CHROME, 'chrome', -0.006);
    w.add(new THREE.TorusGeometry(0.13, 0.0042, 8, 56), CHROME, 'chrome', 0, 0, 0.004); marks.push(badge(0.07, 0.07, 0.0175, (g, W, H) => { const q = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W / 2); q.addColorStop(0, '#f1f3ee'); q.addColorStop(1, '#aeb6b2'); g.fillStyle = q; g.beginPath(); g.arc(W / 2, H / 2, W * 0.48, 0, 7); g.fill(); g.strokeStyle = '#59605f'; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(60, 150); g.quadraticCurveTo(110, 110, 160, 118); g.lineTo(178, 84); g.lineTo(200, 88); g.moveTo(178, 84); g.lineTo(160, 60); g.lineTo(140, 66); g.moveTo(160, 118); g.lineTo(196, 140); g.moveTo(84, 134); g.lineTo(54, 176); g.stroke(); }));
  } else if (id === 'zhiguli') {
    for (const d of [-8, 188]) spoke(d, 0.02, R, 0.044, 0.024, BLACK); w.add(new RoundedBoxGeometry(0.2, 0.046, 0.022, 3, 0.008), BLACK, 'vinyl', 0, -0.012, -0.004); w.add(new THREE.TorusGeometry(0.128, 0.0035, 8, 56), CHROME, 'chrome', 0, 0, -0.008);
    marks.push(badge(0.18, 0.02, 0.0078, (g, W, H) => { g.fillStyle = '#d6d8d8'; g.fillRect(0, 0, W, H); g.fillStyle = '#17181a'; g.fillRect(4, 4, W - 8, H - 8); g.fillStyle = '#e4432c'; g.font = `700 ${H * 0.72}px ${FONT}`; g.fillText('ВАЗ', W * 0.78, H * 0.55); }, -0.012)); c.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 24, 1, false, 0, Math.PI), BLACK, 'vinyl', 0, 0.006, -0.06, Hx, 0, Hx);
  } else if (id === 'uaz') {
    for (const d of [30, 150, 270]) spoke(d, 0.03, R, 0.024, 0.018, 0x141415, 'lens', -0.02); hub(0.056, 0.04, 0x1a1a1b, 'vinyl', -0.012); hub(0.046, 0.05, 0x222223, 'vinyl', -0.011);
  } else if (id === 'niva') {
    for (const d of [14, 166, -34, 214]) spoke(d, 0.05, R, 0.05, 0.034, 0x141516, 'vinyl', -0.006); w.add(new RoundedBoxGeometry(0.2, 0.115, 0.034, 4, 0.016), 0x18191b, 'vinyl', 0, -0.012, -0.006); marks.push(badge(0.036, 0.042, 0.0118, (g, W, H) => { g.strokeStyle = '#c9cdcf'; g.lineWidth = 14; g.strokeRect(20, 20, W - 40, H - 40); g.lineWidth = 16; g.beginPath(); g.moveTo(70, H - 70); g.lineTo(W - 60, H - 70); g.lineTo(W - 90, H - 110); g.lineTo(W / 2, H - 110); g.lineTo(W / 2, 60); g.quadraticCurveTo(W - 60, 90, W / 2 + 6, 170); g.stroke(); }));
  } else {
    for (const d of [-14, 194]) spoke(d, 0.06, R, 0.075, 0.05, 0x535c64, 'vinyl', -0.004); w.add(new RoundedBoxGeometry(0.21, 0.1, 0.038, 4, 0.014), 0x59636b, 'vinyl', 0, -0.03, -0.006); marks.push(badge(0.1, 0.018, 0.0138, (g, W, H) => { g.fillStyle = '#23282d'; g.fillRect(0, 0, W, H); g.fillStyle = '#c9ced2'; g.font = `700 ${H * 0.74}px ${FONT}`; g.fillText('L A D A', W / 2, H * 0.55); }, -0.02));
  }
  const steer = w.build(mats); marks.forEach((m) => steer.add(m)); hold.add(steer);
  // Column behind the wheel, then stalks: the two older saloons change gear on it.
  const colC = ivory ? paint : id === 'devyatka' ? 0x474f56 : metal ? paint : BLACK, colM = ivory || metal ? 'enamel' : 'vinyl';
  c.cyl(ivory || metal ? 0.024 : 0.045, ivory || metal ? 0.024 : 0.052, 0.34, 0, 0, -0.2, colC, colM, Hx, 0, 0, 20);
  if (ivory) { c.bar([0, 0.01, -0.055], [0.19, 0.045, -0.035], 0.006, CHROME, 'chrome', 8); c.ball(0.016, 0.2, 0.047, -0.034, IVORY, 'lens', 1.2, 1, 1, 16); c.bar([0, 0, -0.06], [-0.16, 0.03, -0.045], 0.0045, CHROME, 'chrome', 8); c.ball(0.01, -0.165, 0.031, -0.044, IVORY, 'lens', 1.4, 1, 1, 14); }
  else if (!metal) { for (const [x, y] of [[-0.17, 0.02], [0.17, 0.02], ...(id === 'zhiguli' ? [[-0.15, 0.05]] : [])]) { c.bar([Math.sign(x) * 0.03, 0, -0.06], [x, y, -0.05], 0.006, BLACK, 'vinyl', 8); c.ball(0.009, x, y, -0.05, BLACK, 'vinyl', 2, 1, 0.8); } }
  hold.add(c.build(mats));
  hold.updateMatrix(); const toHold = hold.matrix.clone().invert(), arms = era.still ? { update() {} } : buildArms(id, { R, steer, hold, shoulders: ctx.shoulders.map((p) => p.clone().applyMatrix4(toHold)), room: Math.min(...[0, 0.12, 0.24, 0.34].flatMap((o) => [0.6, 0.8, 1].map((q) => inner(sx + o, q)[1]))) + dz, coat: era.driver.coat, mats });

  const body = b.build(mats); root.add(body);
  return {
    root, mirror: { group: mirror, aspect: MW / MH, rear: ctx.rearWin, show(live) { mirror.userData.glass.material = live ?? glassOff; } }, pitch: { pobeda: 0.24, volga: 0.22, zhiguli: 0.18, uaz: 0.33, niva: 0.22, devyatka: 0.18 }[id],
    update(v, dt, on = 0) {
      for (const [m, a, c] of lit) m.emissiveIntensity = lerp(a, c, on);
      for (const n of needles) { n.v += (clamp(n.get(v), 0, 1.03) - n.v) * Math.min(1, dt * 10); n.m.rotation.z = n.ang(n.v) * rad; }
      steer.rotation.z = -v.steer * 1.25; arms.update(steer.rotation.z);
      lampM.emissiveIntensity = v.fuel < 0.2 && performance.now() % 600 < 380 ? 3 : 0;
      const d = Math.floor(Math.max(0, v.x - 3)); odo.w -= dt;
      if (d !== odo.last && odo.w <= 0) { // redrawn a few times a second at most
        odo.last = d; odo.w = 0.12; const { g, W, H } = odo, s = String(d).padStart(5, '0'); g.fillStyle = odo.bg; g.fillRect(0, 0, W, H); g.font = `700 ${H * 0.86}px ${FONT}`;
        for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect((W / 5) * i + 3, 4, W / 5 - 6, H - 8); g.fillStyle = odo.ink; g.fillText(s[i], (W / 5) * (i + 0.5), H * 0.55); } odo.map.needsUpdate = true;
      }
    },
    dispose() { kill.forEach((o) => o.dispose()); },
  };
}
