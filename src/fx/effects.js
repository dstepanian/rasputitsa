import * as THREE from 'three';
import { U } from '../world/shared.js';
import { PHONE } from '../game/device.js';
import { clamp, smooth } from '../util.js';
const P = new THREE.Vector3(), F = new THREE.Vector3(), R = () => Math.random(), S = () => Math.random() - 0.5;
// Mud, water, dust and exhaust thrown up by the car, and the dirt that stays on it.
export class Effects {
  constructor(parts, water, terrain, dust) { this.parts = parts; this.dust = dust; this.film = 0; this.puffs = new Float32Array(4); this.water = water; this.land = terrain; this.acc = new Float32Array(8); this.amount = 1; this.dirt = 0.12; this.wheelDirt = 0.2; this.damp = 0.6; }
  update(v, car, dt) {
    const p = this.parts, land = this.land, k = this.amount, lum = 1, dry = 1 - smooth(0.16, 0.5, U.uWet.value); let splash = 0, hitMud = 0; F.set(1, 0, 0).applyQuaternion(v.q);
    v.wheels.forEach((w, i) => {
      const vr = Math.abs(w.om) * w.r, spin = w.om * w.r - v.v, dir = Math.sign(w.om) || 1, W = this.water.wakes[i], deep = w.wet > (w.mud > 0.15 ? 0.5 : 0.02) && v.waterY > -1e8; // in a bog the wheels throw mud, not water
      W.set(w.at.x, w.at.z, 0, deep ? clamp(vr * 0.16 + Math.abs(v.v) * 0.12, 0, 1) * clamp(w.wet * 5, 0, 1) : 0);
      if (!w.on) return; const x = w.at.x, y = w.at.y, z = w.at.z, fx = F.x * dir, fz = F.z * dir;
      if (deep) { // spray off the tyre and a sheet of water to the side
        this.acc[i] += dt * k * clamp(vr - 0.8, 0, 9) * 22; splash = Math.max(splash, clamp(vr / 6, 0, 1)); const side = i & 1 ? -1 : 1; while (this.acc[i] > 1) { this.acc[i]--; const a = R(), sp = vr * (0.28 + 0.4 * R()), sx = -F.z * side, sz = F.x * side; if (R() < 0.62) p.emit(1, x + S() * 0.3, v.waterY + 0.04, z + S() * 0.3, sx * sp * a * 0.8 - fx * sp * 0.5 + v.vel.x * 0.4, 0.8 + sp * 0.65 * R(), sz * sp * a * 0.8 - fz * sp * 0.5 + v.vel.z * 0.4, 0.018 + R() * 0.03, 0, 1, 0.62 * lum, 0.66 * lum, 0.66 * lum, 0.7); else p.emit(0, x + sx * 0.2, v.waterY + 0.12, z + sz * 0.2, sx * sp * 0.5 + v.vel.x * 0.4, 0.5 + sp * 0.2, sz * sp * 0.5 + v.vel.z * 0.4, 0.18, 0.75, 0.55, 0.66 * lum, 0.7 * lum, 0.7 * lum, 0.3); }
        this.wheelDirt = Math.max(0.04, this.wheelDirt - dt * 0.12 * w.wet); this.dirt = Math.max(0.05, this.dirt - dt * 0.03 * clamp(v.wade / 0.8, 0, 1)); return;
      }
      const soft = clamp((w.mud - 0.05 - dry * 0.16) * 4, 0, 1), churn = clamp(vr * 0.10 + Math.abs(spin) * 0.42 - 0.25, 0, 3.4) * soft; hitMud = Math.max(hitMud, churn * soft);
      if (churn > 0.05) { this.acc[i] += dt * k * churn * 78; while (this.acc[i] > 1) { this.acc[i]--; const sp = Math.max(1, vr * (0.35 + 0.5 * R())), up = 0.25 + R() * 0.85, sh = (0.7 + R() * 0.6) * lum; p.emit(1, x - fx * w.r * 0.75 + S() * 0.12, y + 0.05 + R() * 0.22, z - fz * w.r * 0.75 + S() * 0.12, -fx * sp * (1 - up * 0.45) + v.vel.x * 0.5 + S() * 0.9, sp * up * 0.75, -fz * sp * (1 - up * 0.45) + v.vel.z * 0.5 + S() * 0.9, 0.018 + R() * R() * 0.105, 0, 1.6, 0.085 * sh, 0.056 * sh, 0.034 * sh, 1); if (R() < 0.13) p.emit(0, x - fx * w.r, y + 0.2, z - fz * w.r, -fx * sp * 0.35 + v.vel.x * 0.6, sp * 0.3, -fz * sp * 0.35 + v.vel.z * 0.6, 0.12, 0.6, 0.5, 0.13 * sh, 0.092 * sh, 0.062 * sh, 0.42); }
        this.wheelDirt = Math.min(1, this.wheelDirt + dt * churn * 0.12); this.dirt = Math.min(1, this.dirt + dt * churn * 0.028); }
      else if (dry > 0.02 && !deep) this.dusty(v, w, i, x, y, z, vr, spin, dir, dry * (1 - soft), dt);
      else if (vr > 6 && U.uWet.value > 0.6) { this.acc[i] += dt * k * vr * 0.9; while (this.acc[i] > 1) { this.acc[i]--; p.emit(0, x - fx * 0.35, y + 0.14, z - fz * 0.35, v.vel.x * 0.45 + S() * 0.5, 0.35, v.vel.z * 0.45 + S() * 0.5, 0.18, 0.8, 0.5, 0.6 * lum, 0.62 * lum, 0.64 * lum, 0.1); } }
    });
    this.acc[5] += dt * (v.engine ? (v.throttle > 0.3 ? 15 : 6) : 0); while (this.acc[5] > 1) { this.acc[5]--; v.local(v.b.rear - 0.06, v.b.sill * 0.8, 0.42, P); const g = v.throttle > 0.6 ? 0.42 : 0.72; p.emit(0, P.x, P.y, P.z, v.vel.x * 0.5 - F.x * 0.8 + S() * 0.2, 0.25, v.vel.z * 0.5 - F.z * 0.8 + S() * 0.2, 0.09, 0.62, 1.1, g * lum, g * lum, (g + 0.02) * lum, 0.12 + v.throttle * 0.14); }
    if (v.stalled === 'water' && !v.engine) { this.acc[6] += dt * 12; while (this.acc[6] > 1) { this.acc[6]--; v.local(v.b.front - 0.5, v.b.sill + 0.6, S() * 0.8, P); p.emit(0, P.x, P.y, P.z, S() * 0.3, 0.8, S() * 0.3, 0.2, 1.3, 1.8, 0.8 * lum, 0.8 * lum, 0.8 * lum, 0.25); } }
    // Rain slowly washes the paint, puddles keep the mud dark.
    if (U.uRain.value > 0.3) this.dirt = Math.max(0.1, this.dirt - dt * 0.0011); this.damp += ((hitMud > 0.1 || U.uRain.value > 0.3 || splash ? 1 : 0.15) - this.damp) * (1 - Math.exp(-dt * (hitMud > 0.1 ? 1.5 : 0.02)));
    const m = car.mud.uMud.value; m.x += (this.dirt - m.x) * Math.min(1, dt * 3); m.y += (this.wheelDirt - m.y) * Math.min(1, dt * 3); m.z = this.damp; if (U.uRain.value > 0.2 || splash) this.film = Math.max(0, this.film - dt * (splash ? 0.09 : 0.03)); m.w += (this.film - m.w) * Math.min(1, dt * 2); this.splash = splash; this.churn = hitMud;
  }
  // Dry ground under a turning wheel: a cloud of dust, and small stones off a gravel road.
  dusty(v, w, i, x, y, z, vr, spin, dir, dry, dt) {
    const land = this.land, gr = land.chan(0, x, z), di = land.chan(2, x, z), ro = land.chan(3, x, z), k = dry * Math.min(1, di * 1.05 + gr * 0.8 + ro * 0.3 + 0.07), slide = clamp(Math.abs(spin) - 0.7, 0, 7) + clamp(Math.abs(w.fy ?? 0) / (w.load + 1) - 0.45, 0, 1) * vr * 0.3, q = clamp((vr - 1.4) / 11, 0, 1) ** 1.1 + slide * 0.13; if (q <= 0 || k < 0.03) return;
    this.film = Math.min(1, this.film + dt * k * q * 0.02); const rear = i > 1, a = this.puffs; a[i] += dt * k * this.amount * (vr * (rear ? 1.35 : 0.4) + slide * 3.2) * (PHONE ? 0.62 : 1); let n = 0; const s = gr + di + ro + 0.15, cr = (gr * 0.47 + di * 0.44 + ro * 0.45 + 0.055) / s, cg = (gr * 0.405 + di * 0.335 + ro * 0.42 + 0.044) / s, cb = (gr * 0.33 + di * 0.235 + ro * 0.38 + 0.03) / s;
    while (a[i] > 1 && n++ < 4) { a[i]--; const b = R(), side = i & 1 ? -1 : 1, back = dir * w.r * (0.5 + R() * 0.8), ov = clamp(q, 0, 1.25), sx = -F.z * side, sz = F.x * side, t = 0.85 + R() * 0.3; this.dust.puff(x - F.x * back - v.vel.x * dt * b, y + 0.12 + R() * 0.16, z - F.z * back - v.vel.z * dt * b, v.vel.x * (0.2 + 0.24 * R()) - F.x * dir * slide * 0.45 + sx * (R() * 1.9 - 0.75) + S() * 0.9, 0.45 + ov * (0.5 + R() * 1.3), v.vel.z * (0.2 + 0.24 * R()) - F.z * dir * slide * 0.45 + sz * (R() * 1.9 - 0.75) + S() * 0.9, 0.5 + R() * 0.45, (1.6 + ov * 3.1) * (0.65 + R() * 0.7), (PHONE ? 2.1 : 3) + ov * (PHONE ? 2 : 3.6) * (0.6 + R() * 0.7), cr * t, cg * t, cb * t, ((PHONE ? 0.32 : 0.24) + 0.3 * ov) * (0.7 + R() * 0.5)); }
    if (gr > 0.3 && vr > 4) { this.acc[i] += dt * this.amount * gr * vr * 0.55; while (this.acc[i] > 1) { this.acc[i]--; const sp = vr * (0.15 + 0.3 * R()), c = 0.14 + R() * 0.18; this.parts.emit(1, x - F.x * dir * w.r * 0.7, y + 0.04, z - F.z * dir * w.r * 0.7, v.vel.x * 0.55 - F.x * dir * sp + S() * 1.6, 0.7 + R() * 2.2, v.vel.z * 0.55 - F.z * dir * sp + S() * 1.6, 0.012 + R() * R() * 0.03, 0, 1.1, c, c * 0.93, c * 0.84, 1); } }
  }
  thud(v, p) { const dry = 1 - smooth(0.16, 0.5, U.uWet.value); if (dry > 0.3 && this.film > 0.05) { for (let i = 0; i < 4; i++) { v.local(S() * 3, 0.35, S() * 1.5, P); this.dust.puff(P.x, P.y, P.z, v.vel.x * 0.6 + S() * 1.6, 0.4, v.vel.z * 0.6 + S() * 1.6, 0.4, 1.1, 1.8, 0.44, 0.35, 0.26, 0.2 * p); } return; }  for (let i = 0; i < 5; i++) { v.local(S() * 3, 0.3, S() * 1.4, P); this.parts.emit(0, P.x, P.y, P.z, v.vel.x * 0.3 + S() * 2, 0.6, v.vel.z * 0.3 + S() * 2, 0.3, 1.3, 0.8, 0.3, 0.25, 0.2, 0.12 * p); } }
}
