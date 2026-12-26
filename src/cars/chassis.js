import * as THREE from 'three';
import { Builder } from './builder.js';
const Hx = Math.PI / 2, DARK = 0x1b1c1b, A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// A rod that is stretched between two moving points every frame: propeller shafts, half shafts.
function rod(root, mat, r, col = DARK) { const b = new Builder(); b.cyl(r, r, 1, 0, 0, 0, col, 'metal', 0, 0, 0, 10); b.ball(r * 1.6, 0, 0.5, 0, col, 'metal', 1, 0.02, 1); const g = b.build(mat); root.add(g); return (ax, ay, az, bx, by, bz) => { A.set(ax, ay, az); B.set(bx, by, bz); D.subVectors(B, A); const l = D.length(); g.position.copy(A).addScaledVector(D, 0.5); g.scale.set(1, l, 1); g.quaternion.setFromUnitVectors(UP, D.divideScalar(l)); }; }

// Axles, differentials, springs and shafts, following the wheels.
export function undercarriage(id, s, sim, root, mats) {
  const xF = s.axleF, xR = s.axleR, r = s.wheelR, tr = sim.track, big = id === 'gaz66', dz = id === 'niva' ? 0 : big ? 0.25 : 0.14, k = big ? 1.55 : 1, solid = [id !== 'niva', true], parts = [];
  const axle = (front) => { const b = new Builder(), sg = front ? 1 : -1; b.bar([0, 0, -tr + 0.12], [0, 0, tr - 0.12], 0.042 * k, DARK, 'metal', 12); b.ball(0.135 * k, 0, 0.005, dz * (front ? 1 : 1), DARK, 'metal', 0.95, 1, 0.85, 18); b.cyl(0.115 * k, 0.115 * k, 0.02, sg * 0.1 * k, 0, dz, 0x2a2b2a, 'metal', 0, 0, Hx, 18); b.cyl(0.05 * k, 0.07 * k, 0.16, -sg * 0.17 * k, 0, dz, DARK, 'metal', 0, 0, Hx, 12); for (const z of [-1, 1]) { b.cyl(0.075 * k, 0.075 * k, 0.05, 0, 0, z * (tr - 0.13), DARK, 'metal', Hx, 0, 0, 16);
      const zs = z * (tr - 0.28 * k), L = big ? 0.72 : 0.56; for (let i = 0; i < 4; i++) { const q = 1 - i * 0.2; b.tube([[-L * q, 0.15 - 0.012 * i, zs], [-L * 0.5 * q, 0.095 - 0.012 * i, zs], [0, 0.078 - 0.012 * i, zs], [L * 0.5 * q, 0.095 - 0.012 * i, zs], [L * q, 0.15 - 0.012 * i, zs]], 0.0085 * k, 0x232322, 'metal', 5); } b.box(0.12, 0.03, 0.09, 0, 0.045, zs, 0x232322, 'metal'); } const g = b.build(mats); g.position.set(front ? xF : xR, r, 0); root.add(g); return g; };
  const gF = solid[0] ? axle(true) : null, gR = axle(false), tcase = [0.05, r + (big ? 0.42 : 0.2), dz * 0.9]; { const b = new Builder(); b.box(0.34 * k, 0.24 * k, 0.3 * k, ...tcase, 0x20211f, 'metal'); b.cyl(0.06 * k, 0.09 * k, 0.34, tcase[0] - 0.02, tcase[1] - 0.02, tcase[2], 0x20211f, 'metal', 0, 0, Hx, 12); if (!solid[0]) { b.ball(0.12, xF - 0.02, r + 0.05, 0.02, DARK, 'metal', 1.2, 0.9, 0.9, 16); b.box(0.1, 0.06, 1.0, xF, r - 0.08, 0, 0x20211f, 'metal'); } root.add(b.build(mats)); }
  const pF = rod(root, mats, 0.026 * k), pR = rod(root, mats, 0.026 * k), half = solid[0] ? null : [1, -1].map((z) => [z, rod(root, mats, 0.018), rod(root, mats, 0.026)]);
  const lay = (g, a, b) => { g.position.y = (a.position.y + b.position.y) / 2; g.rotation.x = -Math.atan2(a.position.y - b.position.y, 2 * tr); };
  return { update(w) { if (gF) { lay(gF, w[0], w[1]); pF(tcase[0] + 0.12, tcase[1], tcase[2], xF - 0.22 * k, gF.position.y, dz); } else { pF(tcase[0] + 0.12, tcase[1], 0, xF - 0.1, r + 0.05, 0.02); half.forEach(([z, a, b], i) => { a(xF, r + 0.05, z * 0.1, xF, w[i].position.y, z * (tr - 0.1)); b(xF - 0.02, r - 0.08, z * 0.32, xF, w[i].position.y - 0.1, z * (tr - 0.08)); }); } lay(gR, w[2], w[3]); pR(tcase[0] - 0.12, tcase[1], tcase[2], xR + 0.22 * k, gR.position.y, dz); }, parts };
}

// Winch between the bumper and the grille. `out` is where the rope leaves.
export function winchGear(id, s, root, mats) {
  const b = new Builder(), F = s.front, big = id === 'gaz66', y = big ? 0.92 : id === 'niva' ? 0.655 : 0.715, x = F + (big ? 0.02 : 0.1), w = big ? 0.3 : 0.2, r = big ? 0.075 : 0.05;
  if (!big) { b.box(0.2, 0.018, w * 2 + 0.24, x - 0.01, y - 0.055, 0, 0x26282a, 'metal'); for (const z of [-1, 1]) { b.box(0.13, 0.12, 0.09, x - 0.02, y, z * (w + 0.05), 0x2e3032, 'metal'); b.cyl(0.055, 0.055, 0.1, x - 0.02, y, z * (w + 0.12), 0x24272a, 'metal', Hx, 0, 0, 16); } }
  b.cyl(r, r, w * 2, x - 0.02, y, 0, 0x6d6a62, 'metal', Hx, 0, 0, 20); for (let i = 0; i < 15; i++) b.add(new THREE.TorusGeometry(r + 0.004, 0.009, 6, 20), i % 2 ? 0x8b8b86 : 0x72726d, 'metal', x - 0.02, y, -w * 0.8 + (i / 14) * w * 1.6); // rope on the drum
  b.box(0.02, 0.1, 0.24, x + 0.09, y, 0, 0x2a2c2e, 'metal'); for (const z of [-0.075, 0.075]) b.cyl(0.013, 0.013, 0.09, x + 0.108, y, z, 0xb9bcbc, 'chrome'); for (const q of [-0.035, 0.035]) b.cyl(0.013, 0.013, 0.15, x + 0.108, y + q, 0, 0xb9bcbc, 'chrome', Hx); root.add(b.build(mats));
  const h = new Builder(); h.tube([[0, 0, 0], [0.05, 0, 0], [0.09, -0.025, 0], [0.1, -0.055, 0], [0.075, -0.075, 0], [0.045, -0.06, 0]], 0.011, 0xc0452a, 'metal', 8); const hook = h.build(mats); hook.position.set(x + 0.115, y, 0); root.add(hook); return { x: x + 0.12, y, hook };
}

// Parts that can be bolted on at the motor pool.
export function extras(id, s, root, mats) {
  const k = s.cabin, F = s.front, big = id === 'gaz66', snork = new Builder(), fog = new Builder(), z = big ? 1.02 : k.hwB + 0.05, xb = big ? -0.1 : k.fb;
  if (big) { snork.tube([[s.cabin.rt - 0.12, 1.3, 0.9], [s.cabin.rt - 0.12, 2.2, 0.92], [s.cabin.rt - 0.1, 2.75, 0.92]], 0.06, 0x1d1e1c, 'rubber', 12); snork.cyl(0.1, 0.085, 0.14, s.cabin.rt - 0.1, 2.8, 0.92, 0x1d1e1c, 'rubber', 0, 0, 0, 18); }
  else { snork.tube([[xb + 0.5, k.belt - 0.12, z - 0.08], [xb + 0.32, k.belt - 0.03, z + 0.03], [xb + 0.02, k.belt + 0.06, z + 0.045], [lerpN(k.fb, k.ft, 0.7), lerpN(k.belt, k.roof, 0.72), k.hwT + 0.1], [k.ft + 0.02, k.roof + 0.05, k.hwT + 0.09], [k.ft, k.roof + 0.2, k.hwT + 0.09]], 0.032, 0x17181a, 'rubber', 12); snork.box(0.11, 0.12, 0.09, k.ft + 0.02, k.roof + 0.24, k.hwT + 0.09, 0x17181a, 'rubber'); }
  const g1 = snork.build(mats); g1.visible = false; root.add(g1);
  const y = big ? 1.12 : id === 'niva' ? 0.7 : 0.79, X = big ? F + 0.03 : F + 0.13; for (const q of [-1, 1]) { const Z = q * (big ? 0.42 : 0.38); fog.cyl(0.075, 0.06, 0.06, X, y, Z, 0x202224, 'metal', 0, 0, -Hx, 22); fog.add(new THREE.SphereGeometry(0.07, 20, 10, 0, 6.283, 0, Hx).scale(1, 0.3, 1), 0xffd98a, 'lamp', X + 0.03, y, Z, 0, 0, -Hx); fog.bar([X, y - 0.07, Z], [X - 0.02, y - 0.14, Z], 0.012, 0x202224, 'metal'); }
  const g2 = fog.build(mats); g2.visible = false; root.add(g2);
  return { snorkel: g1, fog: g2, lamps: { x: F + 0.06, y: id === 'niva' ? 0.765 : 0.93, z: id === 'niva' ? 0.645 : 0.565 } };
}
const lerpN = (a, b, t) => a + (b - a) * t;
