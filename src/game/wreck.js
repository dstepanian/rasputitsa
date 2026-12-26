import * as THREE from 'three';
import { PHONE } from './device.js';
import { lighten } from '../cars/lite.js';
import { buildCar } from '../cars/cars.js';
import { CARS } from '../cars/specs.js';
import { ROADS } from '../world/map.js';
import { clamp, lerp } from '../util.js';
const N = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), F = new THREE.Vector3(), R16 = ROADS[16];
// The postman's Zhiguli: too heavy to push, not too heavy for a winch.
export class Wreck {
  constructor(scene, world) {
    this.world = world; this.car = buildCar('zhiguli', CARS.zhiguli, { lights: true, still: PHONE, driver: { hat: 'cap', coat: 0x31465e } }); if (PHONE) lighten(this.car, true); this.scene = scene; scene.add(this.car.obj); this.car.mud.uMud.value.set(0.75, 0.9, 1, 0);
    // Beside the track at its lowest wet point, nose towards the track.
    let k = 0, best = 1e9; R16.pts.forEach(([x, z], i) => { const d = Math.hypot(x + 128, z - 266); if (d < best) { best = d; k = i; } }); const a = R16.pts[k], b = R16.pts[k + 6], l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l; let sd = 1; const at = (s, o) => [a[0] - tz * o * s, a[1] + tx * o * s]; if (world.terrain.height(...at(1, 7)) > world.terrain.height(...at(-1, 7))) sd = -1; const [px, pz] = at(sd, 6.4); world.forest.clear(px, pz, 4.5);
    this.pos = new THREE.Vector3(px, 0, pz); this.yaw = Math.atan2(-(a[1] - pz), a[0] - px) + 0.35; this.vel = new THREE.Vector3(); this.start = this.pos.clone(); this.free = 0; this.near = 0; this.q = new THREE.Quaternion(); this.box = { x: 0, z: 0, yaw: 0, hx: 2, hz: 0.8, y0: -99, y1: 999, box: true, id: -7 }; world.moving.push(this.box); this.veh = { pos: new THREE.Vector3(), q: this.q, vel: new THREE.Vector3(), v: 0, rpm: 0, fuel: 0.5, steerIn: 0, wheels: [0, 1, 2, 3].map(() => ({ steer: 0.3, rot: 0, c: 0 })) }; this.settle(); this.start.copy(this.pos); this.force = new THREE.Vector3();
  }
  mudAt() { return this.world.terrain.mud(this.pos.x, this.pos.z); }
  hook(out) { F.set(1, 0, 0).applyQuaternion(this.q); return out.copy(this.pos).addScaledVector(F, 1.75).setY(this.pos.y + 0.34); }
  pull(f, dt) { this.force.addScaledVector(f, -dt); this.took = (this.took ?? 0) + dt; } // the rope pulls the car the other way
  settle() { const t = this.world.terrain, { x, z } = this.pos, out = clamp(Math.abs(t.latAt(x, z)) / 6, 0, 1), sink = lerp(0.04, 0.3, out); this.pos.y = t.height(x, z) - sink; t.normal(x, z, N); X.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); X.addScaledVector(N, -N.dot(X)).normalize(); Z.crossVectors(X, N); M.makeBasis(X, N, Z); this.q.setFromRotationMatrix(M); Object.assign(this.box, { x: this.pos.x, z: this.pos.z, yaw: this.yaw }); }
  update(dt) {
    if (this.took > 0) { const m = 1000, f = this.force, soft = clamp(Math.abs(this.world.terrain.latAt(this.pos.x, this.pos.z)) / 5, 0, 1), hold = lerp(2200, 7200, soft), P = Math.hypot(f.x, f.z) / this.took; this.vel.x += (f.x / this.took / m) * dt; this.vel.z += (f.z / this.took / m) * dt; const s = Math.hypot(this.vel.x, this.vel.z), dr = ((hold + 4200 * s) / m) * dt; if (s > 0) { const k = Math.max(0, s - dr) / s; this.vel.x *= k; this.vel.z *= k; } if (P > 300) { let a = Math.atan2(-f.z, f.x) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); this.yaw += a * Math.min(1, s * dt * 0.6); } }
    else { this.vel.multiplyScalar(Math.exp(-dt * 6)); } this.force.set(0, 0, 0); this.took = 0; const s = Math.min(1.6, Math.hypot(this.vel.x, this.vel.z)); if (s > 0.002) { this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.settle(); }
    const v = this.veh; v.v = s; for (const w of v.wheels) w.rot += (s * dt) / 0.29; v.pos.copy(this.pos); X.set(0, 1, 0).applyQuaternion(this.q); v.pos.addScaledVector(X, 0.52); this.car.update(v, dt, 0, 0); if (Math.abs(this.world.terrain.latAt(this.pos.x, this.pos.z)) < 3.4 || this.start.distanceTo(this.pos) > 5.4) this.free += dt; // wheels on firm ground again
  }
  dispose() { this.scene.remove(this.car.obj); this.car.dispose(); const i = this.world.moving.indexOf(this.box); if (i >= 0) this.world.moving.splice(i, 1); }
}
