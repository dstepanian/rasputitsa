// Drives the physics without a screen: node tools/drive.mjs [uaz|niva|gaz66] [test]
import { Terrain } from '../src/world/terrain.js';
import { World } from '../src/sim/world.js';
import { Vehicle } from '../src/sim/vehicle.js';
import { SIM } from '../src/sim/specs.js';
import { ROADS, roadIndex, FORD } from '../src/world/map.js';
import * as THREE from 'three';
const CARS = { ...(await import('../src/cars/specs.js')).CARS };
const land = new Terrain(); await land.build(async () => {}); const world = new World(land, { around: (x, z, R, o) => ((o.length = 0), o) });
const id = process.argv[2] ?? 'uaz', test = process.argv[3] ?? 'all', f = (x, n = 2) => (+x).toFixed(n), F = new THREE.Vector3();
const make = () => new Vehicle(CARS[id], SIM[id], world);
const line = (v, t) => `${f(t, 1)}s x${f(v.pos.x, 1)} z${f(v.pos.z, 1)} y${f(v.pos.y)} v${f(v.v * 3.6, 1)}km/h g${v.gear} ${f(v.rpm, 0)}rpm ${v.locked ? 'L' : 's'} c[${v.wheels.map((w) => f(w.c, 3))}] sink[${v.wheels.map((w) => f(w.sink))}]/${f(v.wheels[2].mud)} slip[${v.wheels.map((w) => f(w.slip, 1))}] belly${f(v.belly)} N[${v.wheels.map((w) => f(w.load / 1000, 1))}]`;
const run = (v, sec, inp, every = 1, stop) => { let n = 0; for (let t = 0; t < sec; t += 1 / 60) { v.update(1 / 60, typeof inp === 'function' ? inp(t, v) : inp); if (t >= n) { console.log('  ' + line(v, t)); n += every; } if (stop?.(v, t)) { console.log('  stop ' + line(v, t)); break; } } return v; };
// Steers along a road, like a careful driver.
export const follow = (r, dir = 1, vmax = 8) => { const pts = dir > 0 ? r.pts : r.pts.slice().reverse(); let i = 0; return (t, v) => { let best = 1e9; for (let k = i; k < Math.min(pts.length, i + 40); k++) { const d = Math.hypot(pts[k][0] - v.pos.x, pts[k][1] - v.pos.z); if (d < best) { best = d; i = k; } } const a = pts[Math.min(pts.length - 1, i + 8 + Math.round(Math.abs(v.v || 0) * 1.2))]; F.set(1, 0, 0).applyQuaternion(v.q); const dx = a[0] - v.pos.x, dz = a[1] - v.pos.z, l = Math.hypot(dx, dz), cr = (F.x * dz - F.z * dx) / l; v.at = i / pts.length; return { drive: Math.max(-1, Math.min(1, (vmax - (v.v || 0)) * 0.5)), steer: Math.max(-1, Math.min(1, cr * 2.2)), analog: true, hand: false }; }; };
const onRoad = (r, k, dir = 1) => { const [x, z] = r.pts[k], [a, b] = r.pts[Math.max(0, Math.min(r.pts.length - 1, k + dir * 4))]; return [x, z, Math.atan2(-(b - z), a - x)]; };
const tests = {
  rest() { const v = make(); v.reset(...onRoad(ROADS[0], 60)); run(v, 3, { drive: 0, steer: 0 }); },
  gravel() { const v = make(); v.reset(...onRoad(ROADS[0], 20)); run(v, 16, follow(ROADS[0], 1, 30), 1); console.log(' brake'); run(v, 5, { drive: -1, steer: 0 }, 0.5, (q) => q.v < 0.1); },
  climb() { const r = ROADS[5], v = make(); v.reset(...onRoad(r, 10)); run(v, 200, follow(r, 1, 7), 8, (q) => q.at > 0.97 || q.stuck > 5); },
  bog() { const r = ROADS[14], v = make(); v.mode = process.argv[4] ?? v.mode; v.air = +(process.argv[5] ?? 1); if (process.argv[6]) v.lockF = v.lockR = v.lockC = true; v.reset(...onRoad(r, +(process.env.FROM ?? 130))); run(v, 120, follow(r, 1, 5.6), 3, (q) => q.at > 0.9 || q.stuck > 6); },
  ford() { const r = ROADS[8], v = make(); v.reset(...onRoad(r, 60)); run(v, 40, follow(r, 1, 5), 1.5, (q) => q.at > 0.85 || q.stuck > 5); },
  bridge() { const v = make(); v.reset(...onRoad(ROADS[1], 40)); run(v, 12, follow(ROADS[1], 1, 7), 1, (q) => q.at > 0.96); run(v, 14, follow(ROADS[2], 1, 7), 1, (q) => q.at > 0.95); run(v, 10, follow(ROADS[3], 1, 7), 1, (q) => q.at > 0.9); },
  drop() { const v = make(); v.reset(...onRoad(ROADS[0], 60)); v.pos.y += 1.2; run(v, 2.5, { drive: 0, steer: 0 }, 0.15); },
  winch() { const r = ROADS[14], v = make(); v.reset(...onRoad(r, 130)); run(v, 60, follow(r, 1, 6), 100, (q) => q.stuck > 5); const pull = () => { F.set(1, 0, 0).applyQuaternion(v.q); const x = v.pos.x + F.x * 14, z = v.pos.z + F.z * 14, at = new THREE.Vector3(x, land.height(x, z) + 0.8, z), n = v.local(CARS[id].front, 0.7, 0, new THREE.Vector3()); v.rope = { at, body: null, len: n.distanceTo(at), lx: CARS[id].front, ly: 0.7, speed: 0.46, pull: true, slack: false, tension: 0, now: 0 }; }; for (let i = 0; i < 2; i++) { const x0 = v.pos.x; pull(); run(v, 28, { drive: +(process.argv[4] ?? 0), steer: 0 }, 7, (q) => q.rope.now < 2.5); console.log('  moved', f(v.pos.x - x0), 'rope', f(v.rope.now), 'tension', f(v.rope.tension / 1000)); } },
  tree() { const v = make(), [x, z, yaw] = onRoad(ROADS[0], 60); v.reset(x, z, yaw); F.set(1, 0, 0).applyQuaternion(v.q); world.circle(x + F.x * 25, z + F.z * 25, 0.3, -99, 999); run(v, 7, { drive: 1, steer: 0 }, 0.5); },
  wall() { const v = make(), [x, z, yaw] = onRoad(ROADS[0], 60); v.reset(x, z, yaw); F.set(1, 0, 0).applyQuaternion(v.q); world.box(x + F.x * 25, z + F.z * 25, yaw + 0.5, 1, 6, -99, 999); run(v, 7, { drive: 1, steer: 0 }, 0.5); },
  all() { for (const k of ['rest', 'gravel', 'climb', 'ford', 'bridge', 'bog']) { console.log(k); tests[k](); } },
};
console.log(id, test); tests[test]();
