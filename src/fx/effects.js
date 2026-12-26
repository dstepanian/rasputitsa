import * as THREE from 'three';
import { U } from '../world/shared.js';
import { clamp } from '../util.js';
const P = new THREE.Vector3(), F = new THREE.Vector3(), R = () => Math.random(), S = () => Math.random() - 0.5;
// Mud, water, dust and exhaust thrown up by the car, and the dirt that stays on it.
export class Effects {
  constructor(parts, water, terrain) { this.parts = parts; this.water = water; this.land = terrain; this.acc = new Float32Array(8); this.amount = 1; this.dirt = 0.12; this.wheelDirt = 0.2; this.damp = 0.6; }
  update(v, car, dt) {
    const p = this.parts, land = this.land, k = this.amount, lum = 1; let splash = 0, hitMud = 0; F.set(1, 0, 0).applyQuaternion(v.q);
    v.wheels.forEach((w, i) => {
      const vr = Math.abs(w.om) * w.r, spin = w.om * w.r - v.v, dir = Math.sign(w.om) || 1, W = this.water.wakes[i], deep = w.wet > (w.mud > 0.15 ? 0.5 : 0.02) && v.waterY > -1e8; // in a bog the wheels throw mud, not water W.set(w.at.x, w.at.z, 0, deep ? clamp(vr * 0.16 + Math.abs(v.v) * 0.12, 0, 1) * clamp(w.wet * 5, 0, 1) : 0);
      if (!w.on) return; const x = w.at.x, y = w.at.y, z = w.at.z, fx = F.x * dir, fz = F.z * dir;
      if (deep) { // spray off the tyre and a sheet of water to the side
        this.acc[i] += dt * k * clamp(vr - 0.8, 0, 9) * 22; splash = Math.max(splash, clamp(vr / 6, 0, 1)); const side = i & 1 ? -1 : 1; while (this.acc[i] > 1) { this.acc[i]--; const a = R(), sp = vr * (0.28 + 0.4 * R()), sx = -F.z * side, sz = F.x * side; if (R() < 0.62) p.emit(1, x + S() * 0.3, v.waterY + 0.04, z + S() * 0.3, sx * sp * a * 0.8 - fx * sp * 0.5 + v.vel.x * 0.4, 0.8 + sp * 0.65 * R(), sz * sp * a * 0.8 - fz * sp * 0.5 + v.vel.z * 0.4, 0.018 + R() * 0.03, 0, 1, 0.62 * lum, 0.66 * lum, 0.66 * lum, 0.7); else p.emit(0, x + sx * 0.2, v.waterY + 0.12, z + sz * 0.2, sx * sp * 0.5 + v.vel.x * 0.4, 0.5 + sp * 0.2, sz * sp * 0.5 + v.vel.z * 0.4, 0.18, 0.75, 0.55, 0.66 * lum, 0.7 * lum, 0.7 * lum, 0.3); }
        this.wheelDirt = Math.max(0.04, this.wheelDirt - dt * 0.12 * w.wet); this.dirt = Math.max(0.05, this.dirt - dt * 0.03 * clamp(v.wade / 0.8, 0, 1)); return;
      }
      const soft = clamp((w.mud - 0.05) * 4, 0, 1), churn = clamp(vr * 0.10 + Math.abs(spin) * 0.42 - 0.25, 0, 3.4) * soft; hitMud = Math.max(hitMud, churn * soft);
      if (churn > 0.05) { this.acc[i] += dt * k * churn * 78; while (this.acc[i] > 1) { this.acc[i]--; const sp = Math.max(1, vr * (0.35 + 0.5 * R())), up = 0.25 + R() * 0.85, sh = (0.7 + R() * 0.6) * lum; p.emit(1, x - fx * w.r * 0.75 + S() * 0.12, y + 0.05 + R() * 0.22, z - fz * w.r * 0.75 + S() * 0.12, -fx * sp * (1 - up * 0.45) + v.vel.x * 0.5 + S() * 0.9, sp * up * 0.75, -fz * sp * (1 - up * 0.45) + v.vel.z * 0.5 + S() * 0.9, 0.018 + R() * R() * 0.105, 0, 1.6, 0.085 * sh, 0.056 * sh, 0.034 * sh, 1); if (R() < 0.13) p.emit(0, x - fx * w.r, y + 0.2, z - fz * w.r, -fx * sp * 0.35 + v.vel.x * 0.6, sp * 0.3, -fz * sp * 0.35 + v.vel.z * 0.6, 0.12, 0.6, 0.5, 0.13 * sh, 0.092 * sh, 0.062 * sh, 0.42); }
        this.wheelDirt = Math.min(1, this.wheelDirt + dt * churn * 0.12); this.dirt = Math.min(1, this.dirt + dt * churn * 0.028); }
      else if (vr > 5 && U.uWet.value < 0.5 && soft < 0.6) { this.acc[i] += dt * k * vr * 0.45; while (this.acc[i] > 1) { this.acc[i]--; p.emit(0, x - fx * 0.3, y + 0.1, z - fz * 0.3, v.vel.x * 0.25 + S(), 0.5 + R() * 0.5, v.vel.z * 0.25 + S(), 0.35, 1.9, 1.5, 0.46 * lum, 0.38 * lum, 0.29 * lum, 0.16); } }
      else if (vr > 6 && U.uWet.value > 0.6) { this.acc[i] += dt * k * vr * 0.9; while (this.acc[i] > 1) { this.acc[i]--; p.emit(0, x - fx * 0.35, y + 0.14, z - fz * 0.35, v.vel.x * 0.45 + S() * 0.5, 0.35, v.vel.z * 0.45 + S() * 0.5, 0.18, 0.8, 0.5, 0.6 * lum, 0.62 * lum, 0.64 * lum, 0.1); } }
    });
    this.acc[5] += dt * (v.engine ? (v.throttle > 0.3 ? 15 : 6) : 0); while (this.acc[5] > 1) { this.acc[5]--; v.local(v.b.rear - 0.06, v.b.sill * 0.8, 0.42, P); const g = v.throttle > 0.6 ? 0.42 : 0.72; p.emit(0, P.x, P.y, P.z, v.vel.x * 0.5 - F.x * 0.8 + S() * 0.2, 0.25, v.vel.z * 0.5 - F.z * 0.8 + S() * 0.2, 0.09, 0.62, 1.1, g * lum, g * lum, (g + 0.02) * lum, 0.12 + v.throttle * 0.14); }
    if (v.stalled === 'water' && !v.engine) { this.acc[6] += dt * 12; while (this.acc[6] > 1) { this.acc[6]--; v.local(v.b.front - 0.5, v.b.sill + 0.6, S() * 0.8, P); p.emit(0, P.x, P.y, P.z, S() * 0.3, 0.8, S() * 0.3, 0.2, 1.3, 1.8, 0.8 * lum, 0.8 * lum, 0.8 * lum, 0.25); } }
    // Rain slowly washes the paint, puddles keep the mud dark.
    if (U.uRain.value > 0.3) this.dirt = Math.max(0.1, this.dirt - dt * 0.0011); this.damp += ((hitMud > 0.1 || U.uRain.value > 0.3 || splash ? 1 : 0.15) - this.damp) * (1 - Math.exp(-dt * (hitMud > 0.1 ? 1.5 : 0.02)));
    const m = car.mud.uMud.value; m.x += (this.dirt - m.x) * Math.min(1, dt * 3); m.y += (this.wheelDirt - m.y) * Math.min(1, dt * 3); m.z = this.damp; this.splash = splash; this.churn = hitMud;
  }
  thud(v, p) { for (let i = 0; i < 5; i++) { v.local(S() * 3, 0.3, S() * 1.4, P); this.parts.emit(0, P.x, P.y, P.z, v.vel.x * 0.3 + S() * 2, 0.6, v.vel.z * 0.3 + S() * 2, 0.3, 1.3, 0.8, 0.3, 0.25, 0.2, 0.12 * p); } }
}
