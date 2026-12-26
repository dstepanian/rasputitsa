import * as THREE from 'three';
import { clamp, lerp, smooth } from '../util.js';
import { U } from '../world/shared.js';
import { PHONE } from './device.js';
const F = new THREE.Vector3(), W = new THREE.Vector3(), T = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
export const VIEWS = ['chase', 'hood', 'driver'], VIEW_NAMES = { chase: 'Chase camera', hood: 'Bonnet camera', driver: 'Driver camera' };
export class Rig {
  constructor(camera, land, world) { this.cam = camera; this.land = land; this.world = world; this.room = 1; this.view = 'chase'; this.yaw = 0; this.pitch = 0.2; this.dist = 1; this.idle = 9; this.pos = new THREE.Vector3(); this.head = new THREE.Vector3(); this.hv = new THREE.Vector3(); this.lastV = new THREE.Vector3(); this.base = null; this.shake = 0; this.eyeYaw = 0; this.eyePitch = 0; this.fov = 58; this.sens = 1; this.still = false; this.fresh = true; this.menuYaw = 2.9; }
  next() { this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % 3]; this.fresh = true; this.eyeYaw = this.eyePitch = 0; return this.view; }
  // How much of the way from the car back to the camera is free of trunks and walls, 0 to 1.
  free(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, w = this.world; let t = 1; w.near((a.x + b.x) / 2, (a.z + b.z) / 2, L / 2 + 1);
    for (const o of w.circles) { if (o.r < 0.1 || (o.y1 !== undefined && o.y1 < Math.min(a.y, b.y))) continue; const r = o.r + 0.28, ox = o.x - a.x, oz = o.z - a.z, s = (ox * dx + oz * dz) / L, d = Math.abs(ox * dz - oz * dx) / L; if (d >= r || s < 1.2 || s - r > L) continue; t = Math.min(t, (s - Math.sqrt(r * r - d * d)) / L); }
    for (const o of w.boxes) { if (o.y1 < Math.min(a.y, b.y) + 0.2 || o.hx * o.hz < 0.2) continue; const C = Math.cos(o.yaw), S = -Math.sin(o.yaw), px = (a.x - o.x) * C + (a.z - o.z) * S, pz = -(a.x - o.x) * S + (a.z - o.z) * C, vx = dx * C + dz * S, vz = -dx * S + dz * C; let n = 0, f = 1; for (const [p, q, h] of [[px, vx, o.hx + 0.3], [pz, vz, o.hz + 0.3]]) { if (Math.abs(q) < 1e-6) { if (Math.abs(p) > h) f = -1; continue; } const u = (-h - p) / q, m = (h - p) / q; n = Math.max(n, Math.min(u, m)); f = Math.min(f, Math.max(u, m)); } if (n < f && n > 0.05) t = Math.min(t, n); }
    return clamp(t, 0.3, 1);
  }
  update(v, car, dt, look, menu) {
    const c = this.cam, big = v.b.big ? 1.42 : 1; F.set(1, 0, 0).applyQuaternion(v.q); const yaw = Math.atan2(-F.z, F.x); let near = 0.12, fov = 58; const dx = look.dx, dy = look.dy; look.dx = look.dy = 0;
    if (look.zoom) { this.dist = clamp(this.dist * (1 + look.zoom * 0.09), 0.62, 2.1); look.zoom = 0; } this.shake = Math.max(0, this.shake - dt * 2.6);
    if (this.view === 'chase' || menu) {
      if (dx || dy) { this.idle = 0; this.yaw -= dx * 0.0052 * this.sens; this.pitch = clamp(this.pitch + dy * 0.0035 * this.sens, -0.12, 1.15); } else if (!look.held) this.idle += dt;
      this.base ??= yaw; let d = yaw - this.base; d = Math.atan2(Math.sin(d), Math.cos(d)); this.base += d * (1 - Math.exp(-dt * lerp(1.4, 3.6, smooth(1, 9, Math.abs(v.v)))));
      if (this.idle > 2.4 && Math.abs(v.v) > 1.5 && !menu) { const k = 1 - Math.exp(-dt * 1.2); this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)); this.yaw -= this.yaw * k; this.pitch += (0.2 - this.pitch) * k; }
      if (menu) { this.show = (this.show ?? 0) + dt; this.yaw = this.menuYaw + Math.sin(this.show * 0.13) * 0.22; this.pitch = 0.05; } // the title: low, from the front, slowly swaying
      const a = this.base + this.yaw, R = (6.4 + Math.abs(v.v) * 0.05) * (menu ? 0.86 : this.dist) * big, cp = Math.cos(this.pitch); T.copy(v.pos); T.y += 0.42 * big; W.set(T.x - Math.cos(a) * R * cp, T.y + 0.5 + Math.sin(this.pitch) * R, T.z + Math.sin(a) * R * cp); const room = this.free(T, W); this.room = this.fresh ? room : this.room + (room - this.room) * (1 - Math.exp(-dt * (room < this.room ? 14 : 1.8))); W.lerpVectors(T, W, this.room); W.y += (1 - this.room) * 0.7; const g = Math.max(this.land.height(W.x, W.z), this.land.water(W.x, W.z)) + 0.45; if (W.y < g) W.y = g;
      if (this.fresh) this.pos.copy(W); else { const k = 1 - Math.exp(-dt * 11); this.pos.x += (W.x - this.pos.x) * k; this.pos.z += (W.z - this.pos.z) * k; this.pos.y += (W.y - this.pos.y) * (1 - Math.exp(-dt * 6)); } if (this.pos.y < g - 0.1) this.pos.y = g - 0.1;
      c.position.copy(this.pos); U.uPeek.value = this.pos.distanceTo(T); T.addScaledVector(F, 0.9 * big * Math.cos(this.yaw)); T.y += 0.25; c.up.set(0, 1, 0); c.lookAt(T); if (menu && c.aspect > 1.2) c.rotateY(0.23); fov = 54 + smooth(5, 22, Math.abs(v.v)) * 8;
    } else {
      if (dx || dy) { this.idle = 0; this.eyeYaw = clamp(this.eyeYaw - dx * 0.0042 * this.sens, -2.5, 2.5); this.eyePitch = clamp(this.eyePitch - dy * 0.0034 * this.sens, -0.9, 0.6); } else if (!look.held) { this.idle += dt; if (this.idle > 1.6) { const k = 1 - Math.exp(-dt * 2.6); this.eyeYaw -= this.eyeYaw * k; this.eyePitch -= this.eyePitch * k; } }
      U.uPeek.value = 0; const drv = this.view === 'driver'; near = drv ? 0.05 : 0.09; fov = drv ? 72 : 68;
      // The head lags behind the body a little: a soft spring.
      W.copy(v.vel).sub(this.lastV).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 30); this.lastV.copy(v.vel); Q.copy(v.q).invert(); W.applyQuaternion(Q); this.hv.addScaledVector(W, -dt * (drv ? 0.5 : 0.16)); this.hv.addScaledVector(this.head, -dt * 95); this.hv.multiplyScalar(Math.exp(-dt * 11)); this.head.addScaledVector(this.hv, dt).clampLength(0, 0.06);
      T.copy(drv ? car.eye : car.hood).add(this.head); if (drv) { T.z += Math.sin(this.eyeYaw) * -0.08; T.x += Math.abs(Math.sin(this.eyeYaw)) * 0.05; } c.position.copy(T).applyQuaternion(v.q).add(v.pos);
      E.set(0, -Math.PI / 2 + this.eyeYaw - v.steerIn * (drv ? 0.22 : 0.1), 0, 'YXZ'); E.x = (drv ? -car.pitch * 0.55 : -0.09) + this.eyePitch; Q.setFromEuler(E); c.quaternion.copy(v.q).multiply(Q); // the eyes level out part of the roll
      E.setFromQuaternion(c.quaternion, 'YXZ'); E.z *= drv ? 0.72 : 0.85; c.quaternion.setFromEuler(E);
    }
    if (this.shake > 0) { const s = this.shake * this.shake * 0.035, t = performance.now() * 0.03; c.position.x += Math.sin(t * 1.7) * s; c.position.y += Math.sin(t * 2.3) * s; }
    if (PHONE && c.aspect < 1.2) fov = Math.min(88, (Math.atan(Math.tan((fov * Math.PI) / 360) * Math.min(2, 1.2 / c.aspect)) * 360) / Math.PI); this.fov += (fov - this.fov) * (this.fresh ? 1 : 1 - Math.exp(-dt * 4)); if (Math.abs(c.fov - this.fov) > 0.02 || c.near !== near) { c.fov = this.fov; c.near = near; c.updateProjectionMatrix(); } this.fresh = false; c.updateMatrixWorld();
  }
}
