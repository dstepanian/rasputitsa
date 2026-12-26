import * as THREE from 'three';
import { Builder, MATS } from '../cars/builder.js';
import { rng } from '../util.js';
const Hx = Math.PI / 2;
// Where each vehicle carries things, in car space: the UAZ behind the seats, the Niva on its roof, the truck on its bed.
const SPOT = { uaz: { x: -1.42, y: 0.93, z: 0, s: 0.62 }, niva: { x: -0.62, y: 1.72, z: 0, s: 0.62, rack: true }, gaz66: { x: -1.25, y: 1.19, z: 0, s: 1 } };
const KIND = {
  radio(b) { for (const [x, y, z] of [[-0.35, 0, -0.35], [0.35, 0, -0.3], [-0.3, 0, 0.4], [0.32, 0, 0.38], [0, 0.42, 0]]) { b.box(0.62, 0.4, 0.58, x, y + 0.2, z, 0x8a7650); for (const s of [-1, 1]) b.box(0.64, 0.05, 0.6, x, y + 0.2 + s * 0.14, z, 0x6b5a3c); b.box(0.2, 0.12, 0.005, x, y + 0.2, z + 0.302, 0xb8321e); } },
  drums(b) { for (const z of [-0.36, 0.36]) { b.cyl(0.29, 0.29, 0.88, 0, 0.3, z, z < 0 ? 0x6d2f22 : 0x4a5f58, 'metal', 0, 0, Hx, 22); for (const x of [-0.42, -0.15, 0.15, 0.42]) b.cyl(0.3, 0.3, 0.025, x, 0.3, z, z < 0 ? 0x6d2f22 : 0x4a5f58, 'metal', 0, 0, Hx, 22); } b.box(0.9, 0.08, 0.1, 0, 0.05, 0, 0x5a4a38); for (const x of [-0.25, 0.25]) b.tube([[x, 0.02, -0.74], [x, 0.6, -0.4], [x, 0.62, 0], [x, 0.6, 0.4], [x, 0.02, 0.74]], 0.012, 0xa08a5a, 'matte', 6); },
  crates(b) { const q = rng(4); for (let i = 0; i < 7; i++) { const x = ((i % 3) - 1) * 0.52, z = (Math.floor(i / 3) % 2 ? 0.3 : -0.3), y = i > 5 ? 0.4 : 0; b.box(0.48, 0.36, 0.54, x + q() * 0.03, y + 0.18, z, q() < 0.5 ? 0x8a7650 : 0x5a6146); } b.ball(0.9, 0, 0.25, 0, 0x5d6142, 'matte', 0.96, 0.42, 0.72, 20); },
  boards(b) { const q = rng(9); for (let k = 0; k < 2; k++) for (let y = 0; y < 9; y++) for (let i = 0; i < 5; i++) b.box(3.1, 0.045, 0.165, 0.05 + q() * 0.05, 0.05 + y * 0.052, (k ? 0.08 : -0.93) + i * 0.172 + 0.06, q() < 0.5 ? 0xb8925e : 0xa8834f); for (const x of [-1, 0.9]) { b.box(0.05, 0.03, 1.95, x, 0.51, 0, 0x4a4c4a, 'metal'); for (const z of [-0.97, 0.97]) b.box(0.05, 0.5, 0.03, x, 0.26, z, 0x4a4c4a, 'metal'); } },
};
export function putCargo(car, id, kind) {
  car.cargoObj?.removeFromParent(); car.cargoObj?.traverse((o) => o.geometry?.dispose()); car.cargoObj = null; car.passenger.visible = kind === 'person'; if (!KIND[kind]) return; const s = SPOT[id], b = new Builder(), g = new THREE.Group(); KIND[kind](b); const m = b.build(MATS); m.scale.setScalar(s.s); m.position.set(s.x, s.y, s.z); g.add(m);
  if (s.rack) { const r = new Builder(); for (const z of [-0.56, 0.56]) { r.bar([-1.2, 1.7, z], [-0.05, 1.7, z], 0.012, 0x8b8d8c, 'metal'); for (const x of [-1.1, -0.15]) r.bar([x, 1.7, z], [x, 1.56, z * 1.08], 0.011, 0x8b8d8c, 'metal'); } for (let i = 0; i < 6; i++) r.bar([-1.2 + i * 0.23, 1.7, -0.56], [-1.2 + i * 0.23, 1.7, 0.56], 0.009, 0x8b8d8c, 'metal'); g.add(r.build(MATS)); } car.root.add(g); car.cargoObj = g;
}
