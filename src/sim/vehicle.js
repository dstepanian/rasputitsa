import * as THREE from 'three';
import { clamp, lerp, smooth } from '../util.js';

const V = () => new THREE.Vector3(), up = V(), fwd = V(), right = V(), F = V(), T = V(), A = V(), B = V(), C = V(), D = V(), n = V(), t = V(), s = V(), rc = V(), vc = V(), flow = V(), q0 = new THREE.Quaternion(), hubV = V(), fh = V(), rh = V();
const OFF = [-0.9, -0.68, -0.44, -0.21, 0, 0.21, 0.44, 0.68, 0.9], ARC = OFF.map((o) => Math.sqrt(1 - o * o));
const curve = (pts, x) => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])); return pts[pts.length - 1][1]; };

// A rigid body on four sprung wheels, driven through a real clutch, gearbox, transfer case and differentials.
export class Vehicle {
  constructor(body, sim, world) {
    this.b = body; this.sim = sim; this.world = world; this.pos = V(); this.q = new THREE.Quaternion(); this.vel = V(); this.w = V(); this.m = new THREE.Matrix4();
    const r = body.wheelR; this.wheels = [[body.axleF, 1], [body.axleF, -1], [body.axleR, 1], [body.axleR, -1]].map(([x, z], i) => ({ i, x, z: z * sim.track, front: i < 2, r, c: 0, pc: 0, cv: 0, om: 0, rot: 0, steer: 0, load: 0, slip: 0, sink: 0, mud: 0, on: false, wet: 0, px: null, pz: 0, at: V(), nrm: V().set(0, 1, 0), fx: 0, fy: 0, kind: 0 }));
    const [hx, hy, hz, ht] = sim.hull, F1 = body.front, B1 = body.rear, y = -sim.comY; // points of the body that can touch the ground
    this.points = [[F1, hy + 0.05, hz * 0.9], [F1, hy + 0.05, -hz * 0.9], [B1, hy + 0.05, hz * 0.9], [B1, hy + 0.05, -hz * 0.9], [0.1, hy - 0.12, hz * 0.85], [0.1, hy - 0.12, -hz * 0.85], [body.axleF, sim.clearance, 0.08], [body.axleR, sim.clearance, 0.08], [0, hy - 0.16, 0], [body.cabin.ft, body.cabin.roof, 0.6], [body.cabin.ft, body.cabin.roof, -0.6], [body.cabin.rt, body.cabin.roof, 0.6], [body.cabin.rt, body.cabin.roof, -0.6], [F1 * 0.9, ht, hz], [F1 * 0.9, ht, -hz]].map(([a, b, c]) => new THREE.Vector3(a, b + y, c));
    this.floats = []; for (const x of [-0.75, 0, 0.75]) for (const z of [-0.7, 0.7]) for (const h of [hy, (hy + ht) / 2]) this.floats.push(new THREE.Vector3(x * hx, h + y, z * hz)); this.half = [(F1 - B1) / 2, hz]; this.midX = (F1 + B1) / 2;
    this.mode = sim.start; this.lockF = this.lockC = this.lockR = false; this.air = 1; this.gear = 1; this.auto = true; this.fuel = 1; this.upgrades = {}; this.load = 0; this.rope = null; this.aids = { hold: true, traction: false };
    this.we = sim.idle; this.engine = true; this.shift = 0; this.locked = false; this.dist = 0; this.knock = 0; this.steerIn = 0; this.stuck = 0; this.wetT = 0; this.input = { drive: 0, steer: 0, hand: false };
  }
  get mass() { return this.sim.mass + this.load; }
  get speed() { return this.vel.length(); }
  get rpm() { return (this.we * 30) / Math.PI; }
  local(x, y, z, out) { return out.set(x, y - this.sim.comY, z).applyQuaternion(this.q).add(this.pos); }
  reset(x, z, yaw, y = null) {
    this.q.setFromAxisAngle(A.set(0, 1, 0), yaw); const g = y ?? this.world.top(x, z, 1e9); this.pos.set(x, g + this.sim.comY + 0.12, z); // lie along the slope
    const f = A.set(1, 0, 0).applyQuaternion(this.q), W = this.world, hf = W.top(x + f.x * 1.3, z + f.z * 1.3, y ? y + 2 : 1e9), hb = W.top(x - f.x * 1.3, z - f.z * 1.3, y ? y + 2 : 1e9), hr = W.top(x - f.z * 0.8, z + f.x * 0.8, y ? y + 2 : 1e9), hl = W.top(x + f.z * 0.8, z - f.x * 0.8, y ? y + 2 : 1e9);
    this.q.multiply(q0.setFromAxisAngle(B.set(0, 0, 1), Math.atan((hf - hb) / 2.6))).multiply(q0.setFromAxisAngle(B.set(1, 0, 0), -Math.atan((hl - hr) / 1.6) * -1)); this.pos.y = Math.max(g, (hf + hb) / 2) + this.sim.comY + 0.1;
    this.vel.set(0, 0, 0); this.w.set(0, 0, 0); this.we = this.sim.idle; this.engine = true; this.v = 0; this.gear = 1; this.locked = false; this.stuck = 0; this.wetT = 0; this.rope = null; for (const w of this.wheels) { w.om = 0; w.c = w.pc = 0; w.sink = 0; w.px = null; } this.m.compose(this.pos, this.q, ONE);
  }

  update(dt, inp) { this.input = inp; const k = Math.max(1, Math.ceil(dt * 240 - 1e-6)); this.knock = 0; this.prepare(dt); for (let i = 0; i < k; i++) this.step(dt / k); this.leave(dt); this.m.compose(this.pos, this.q, ONE); }

  // Things that change slowly: what is nearby, water, gears.
  prepare(dt) {
    const S = this.sim, inp = this.input; fwd.set(1, 0, 0).applyQuaternion(this.q); const v = this.vel.dot(fwd); this.v = v; this.world.near(this.pos.x, this.pos.z, 9);
    const water = this.world.terrain.water(this.pos.x, this.pos.z); this.waterY = water; if (water > -1e8) this.world.terrain.flow(this.pos.x, this.pos.z, flow); else flow.set(0, 0, 0); this.flow = (this.flow ?? V()).copy(flow);
    // Steering: slower and smaller at speed.
    const lim = S.steer * lerp(1, 0.24, smooth(3, 22, Math.abs(v))), want = clamp(inp.steer, -1, 1) * lim, rate = (inp.analog ? 3.4 : Math.abs(want) < Math.abs(this.steerIn) || want * this.steerIn < 0 ? 2.1 : 1.15) * lerp(1, 0.6, smooth(3, 20, Math.abs(v))); this.steerIn += clamp(want - this.steerIn, -rate * dt, rate * dt);
    const wb = this.b.axleF - this.b.axleR, tn = Math.tan(this.steerIn); for (const w of this.wheels) w.steer = w.front ? Math.atan((wb * tn) / (wb - tn * w.z)) : 0; // the inner wheel turns more
    // Pedals: the same key brakes and then reverses.
    let th = 0, br = 0; const d = inp.drive; if (this.gear >= 0) { if (d > 0) th = d; else if (d < 0) { if (v > 0.6) br = -d; else if (this.shift <= 0) { this.gear = -1; this.shift = 0.25; this.locked = false; th = 0; } } } else { if (d < 0) th = -d; else if (d > 0) { if (v < -0.6) br = d; else if (this.shift <= 0) { this.gear = 1; this.shift = 0.25; this.locked = false; } } }
    if (inp.throttle !== undefined) th = Math.max(th, inp.throttle); this.throttle = this.engine && this.fuel > 0 ? th : 0; this.brake = br; this.hold = this.aids.hold && !d && Math.abs(v) < 0.5 && !(this.rope && this.rope.pull && !this.rope.body);
    // Automatic gear changes. Judged from road speed as well as engine speed, so spinning wheels do not cause an upshift.
    this.shift -= dt; const low = this.mode === '4L', tr = S.transfer[low ? 'L' : 'H'] * S.final; this.ratioAt = (g) => (g < 0 ? -S.reverse : g ? S.gears[g - 1] : 0) * tr;
    if (this.auto && this.gear > 0 && this.shift <= 0) { const we = (Math.abs(v) / this.b.wheelR) * 1, red = S.redline, upAt = red * lerp(0.52, 0.86, th), dn = red * lerp(0.3, 0.44, th); if (this.gear < S.gears.length && this.we > upAt && we * this.ratioAt(this.gear + 1) > dn * 1.02 && this.wheels[0].sink < 0.16) { this.gear++; this.shift = 0.3; this.locked = false; } else if (this.gear > 1 && we * this.ratioAt(this.gear) < dn * 0.86) { this.gear--; this.shift = 0.22; this.locked = false; } }
    this.ratio = this.shift > 0 ? 0 : this.ratioAt(this.gear); this.rear = this.mode === '2H';
    // Drowning the engine.
    const inY = this.local(this.b.front * 0.55, S.intake + (this.upgrades.snorkel ? 0.75 : 0), 0, A).y; this.wade = Math.max(0, water - this.local(0, 0, 0, B).y); if (water > inY && water > -1e8) { this.wetT += dt; if (this.wetT > 0.8 && this.engine) { this.engine = false; this.stalled = 'water'; } } else this.wetT = 0;
    if (this.engine && this.fuel > 0) this.fuel = Math.max(0, this.fuel - dt * (0.00006 + 0.0009 * this.throttle * (this.we / S.redline)) * 0.6);
    this.stuck = Math.abs(d) > 0.4 && Math.abs(v) < 0.45 && this.engine ? this.stuck + dt : Math.max(0, this.stuck - dt * 2);
  }

  step(dt) {
    const S = this.sim, M = this.mass, W = this.world, land = W.terrain, wet = land.wet; up.set(0, 1, 0).applyQuaternion(this.q); fwd.set(1, 0, 0).applyQuaternion(this.q); right.set(0, 0, 1).applyQuaternion(this.q); F.set(0, -9.81 * M, 0); T.set(0, 0, 0);
    // --- Engine and clutch ---
    const drv = this.wheels.filter((w) => !this.rear || !w.front), nd = drv.length, ratio = this.ratio, rp = this.we * 9.5493; let avg = 0; for (const w of drv) avg += w.om / nd; const wi = avg * ratio;
    let Te = this.engine && this.fuel > 0 ? this.throttle * curve(S.torque, rp) * (this.upgrades.engine ? 1.18 : 1) : 0; if (this.we > S.redline) Te *= clamp(1 - (this.we - S.redline) / 14, 0, 1); const drag = 9 + this.we * 0.07 * (S.torque[2][1] / 160); if (this.engine && this.we < S.idle * 1.15) Te += clamp((S.idle - this.we) * 6, 0, S.torque[1][1] * 0.8); Te -= drag * (this.engine ? clamp(this.we / (S.idle * 1.2), 0, 1) : 1);
    let Tw = 0, Is = 0; const cut = !ratio || (this.throttle < 0.03 && (Math.abs(this.v) < 1.6 || wi < S.idle * 0.85));
    if (cut) { this.locked = false; this.we = Math.max(this.engine ? 5 : 0, this.we + (Te / S.Ie) * dt); }
    else if (this.locked) { if (wi < S.idle * 0.72) this.locked = false; else { this.we = wi; Tw = (Te * ratio * 0.88) / nd; Is = (S.Ie * ratio * ratio) / nd; } }
    if (!cut && !this.locked) { const cap = S.torque[2][1] * 1.7, sl = this.we - wi, Tc = Math.sign(sl) * Math.min(cap, sl > 0 ? Math.max(0, this.we - S.idle * 0.72) * (S.torque[2][1] / 85) : cap, Math.abs(sl) * 9); this.we = Math.max(0, this.we + ((Te - Tc) / S.Ie) * dt); Tw = (Tc * ratio * 0.88) / nd; Is = 0.4; if (Math.abs(this.we - wi) < 7 && wi > S.idle * 0.8) this.locked = true; }
    // --- Wheels ---
    const F0 = (M * 9.81) / 4, Iw = 0.55 * 24 * (this.b.wheelR ** 2) * (S.tyreW / 0.2), lug = this.upgrades.tyres ? 0.13 : 0; let anyOn = 0;
    for (const w of this.wheels) {
      const r = w.r; hubV.set(w.x, r - S.comY, w.z).applyQuaternion(this.q); A.copy(hubV).add(this.pos); const cs = Math.cos(w.steer), sn = Math.sin(w.steer); fh.copy(fwd).multiplyScalar(cs).addScaledVector(right, sn); const hx = fh.x, hz = fh.z, hl = Math.hypot(hx, hz) || 1, ux = hx / hl, uz = hz / hl; // heading on the flat
      const deck = W.deck(A.x, A.z, A.y - r), m = deck ? 0 : land.mud(A.x, A.z); w.mud = m; const zc = Math.min(w.sink, m), droop = Math.min(0.17, F0 / S.k); let H = -1e9, HL = -1e9, HR = -1e9, so = 0, sw = 0; const ys = YS;
      for (let i = 0; i < 9; i++) for (let e = 0; e < 2; e++) { const o = OFF[i] * r, lz = (e ? 1 : -1) * S.tyreW * 0.36, x = A.x + ux * o - uz * lz, z = A.z + uz * o + ux * lz; let y; if (deck) y = W.top(x, z, A.y - r + 0.7); else { const df = land.deform(x, z); y = land.height(x, z) + (m > 0.01 ? Math.min(df, -zc) : df); } y += ARC[i] * r; ys[i * 2 + e] = y; if (y > H) H = y; if (e) { if (y > HR) HR = y; } else if (y > HL) HL = y; }
      for (let i = 0; i < 18; i++) { const k = Math.exp((ys[i] - H) * 55); sw += k; so += k * OFF[i >> 1]; }
      const tan = so / sw, c = (H - A.y) / Math.max(0.4, up.y); w.kind = deck ? 9 : land.kindAt(A.x, A.z);
      if (c <= -droop || up.y < 0.25) { w.on = false; w.c = Math.max(-droop, w.c - dt * 2.5); w.pc = w.c; w.cv = 0; w.load = 0; w.fx = w.fy = 0; const I = Iw + Is, dr = !this.rear || !w.front; w.om += ((dr ? Tw : 0) / I) * dt; w.om *= 1 - dt * 0.4; const tb = (this.brake * S.brake + (this.input.hand && !w.front ? S.brake * 1.4 : 0) + (this.hold ? S.brake : 0)) * dt / I; w.om = Math.sign(w.om) * Math.max(0, Math.abs(w.om) - tb); w.slip = Math.abs(w.om * r); w.rot += w.om * dt; continue; }
      const cv = clamp((c - w.pc) / dt, -2.6, 2.6); w.cv += (cv - w.cv) * 0.35; w.pc = c; w.c = Math.min(c, S.bump + 0.03); w.on = true; anyOn++;
      const mate = this.wheels[w.i ^ 1]; let N = F0 + S.k * Math.min(c, S.bump) + S.damp * w.cv * (w.cv > 0 ? 0.75 : 1.15) + S.roll * (c - mate.c) * (w.front ? 1 : 0.5); if (c > S.bump) N += (c - S.bump) * S.k * 9 * (w.cv < 0 ? 0.3 : 1); N = clamp(N, 0, F0 * 7);
      // Direction the ground pushes: tilted back by a step in front, sideways by a bank or the wall of a rut.
      const lat = clamp((HR - HL) / (S.tyreW * 0.72), -0.7, 0.7) * 0.55; n.set(-ux * tan + uz * lat, Math.sqrt(Math.max(0.05, 1 - tan * tan)), -uz * tan - ux * lat).normalize(); w.nrm.copy(n); N = Math.min(N / Math.max(0.55, n.dot(up)), F0 * 7); w.load = N;
      rc.copy(hubV).addScaledVector(up, w.c).addScaledVector(n, -r); w.at.copy(rc).add(this.pos); vc.crossVectors(this.w, rc).add(this.vel); t.copy(fh).addScaledVector(n, -n.dot(fh)).normalize(); s.crossVectors(t, n); const vl = vc.dot(t), vs = vc.dot(s);
      // --- Soft ground ---
      const df0 = m > 0.01 ? -land.deform(w.at.x, w.at.z) : 0, area = S.tyreW * r * (0.85 + 0.95 * (1 - this.air)) * (this.upgrades.tyres ? 1.1 : 1), press = N / area / 1e5, zq = Math.min(m, Math.max(m * clamp(press * 0.95 - 0.19, 0.06, 0.95), df0 + 0.03 * (1 - df0 / (m + 0.01)))), slipV = Math.abs(w.om * r - vl);
      w.sink += (w.sink < zq ? (zq - w.sink) * 3.2 : 0) * dt + (zq - w.sink) * clamp((Math.abs(vl) * dt) / 0.8, 0, 1); if (m > 0.05 && slipV > 0.4) w.sink += slipV * 0.072 * m * clamp(press * press * 3.3, 0.3, 1.4) * Math.max(0, 1 - w.sink / m) * dt; w.sink = clamp(w.sink, 0, m); const fresh = Math.max(0, w.sink - df0), soft = smooth(0.06, 0.32, m);
      // --- Grip ---
      const base = deck ? lerp(0.72, 0.56, wet) : this.grip(land, w, wet), low = 1 - this.air; let mu = lerp(base, 0.4 + lug * 1.35, soft) * (1 + low * lerp(0.05, 0.2, soft)) + lug * 0.25 * (1 - soft); mu += soft * 0.1 * clamp(slipV / 5, 0, 1); if (w.wet > 0.25) mu *= 0.92; if (N > F0) mu *= Math.pow(F0 / N, 0.12);
      const vr = Math.max(Math.abs(vl), Math.abs(w.om * r) * 0.8, 0.7), sx = w.om * r - vl, sy = -vs, sm = Math.hypot(sx, sy) + 1e-6, sg = sm / vr, f = lerp(sg < 0.14 ? sg / 0.14 : lerp(1, 0.84, clamp((sg - 0.14) / 0.6, 0, 1)), 1 - Math.exp(-sg * 4.5), Math.max(soft, 0.25)), share = Math.max(60, N / 9.81), K = Math.min((mu * N * f) / sm, (0.62 * share) / dt), I = Iw + (!this.rear || !w.front ? Is : 0), Fm = mu * N;
      const Tq = !this.rear || !w.front ? Tw : 0; let om = (w.om + (dt / I) * (Tq + K * r * vl)) / (1 + (dt * K * r * r) / I); const tb = ((this.brake * (w.front ? 1.15 : 0.85) * S.brake + (this.input.hand && !w.front ? S.brake * 1.4 : 0) + (this.hold ? S.brake : 0)) * dt) / I; om = Math.sign(om) * Math.max(0, Math.abs(om) - tb);
      let Fx = K * (om * r - vl); if (Math.abs(Fx) > Fm) { Fx = Math.sign(Fx) * Fm; if (tb < 1e-6) om = w.om + (dt / I) * (Tq - Fx * r); } const wall = 1 + 2.2 * clamp(Math.max(df0, w.sink) / r, 0, 1) * soft; let Fy = clamp(K * sy * wall, -Fm * wall, Fm * wall); { const e = Math.hypot(Fx, Fy / wall); if (e > Fm) { Fx *= Fm / e; Fy *= Fm / e; } } Fy = clamp(Fy, (-Math.abs(vs) * share * 0.62) / dt, (Math.abs(vs) * share * 0.62) / dt);
      w.om = om; w.rot += om * dt; w.slip = Math.abs(om * r - vl); w.fx = Fx; w.fy = Fy;
      // Pushing mud out of the way costs force; an aired-down tyre rolls heavier on hard ground.
      const res = N * (0.016 + 0.02 * low * (1 - soft) + 0.92 * Math.pow(fresh / r, 1.15) + 0.16 * (Math.max(df0, w.sink) / r) * soft) * Math.tanh(vl / 0.12) + (w.wet > 0 ? w.wet * 260 * vl * Math.abs(vl) * S.tyreW : 0);
      B.copy(n).multiplyScalar(N).addScaledVector(t, Fx - clamp(res, (-Math.abs(vl) * share * 0.5) / dt, (Math.abs(vl) * share * 0.5) / dt)).addScaledVector(s, Fy); F.add(B); T.add(C.crossVectors(rc, B));
      w.wet = this.waterY > -1e8 ? clamp((this.waterY - w.at.y) / (2 * r), 0, 1) : 0;
    }
    // --- Differentials: a lock forces two shafts to turn together ---
    const [a, b2, c2, d2] = this.wheels, tie = (p, q, k) => { const e = (p.om - q.om) * 0.5 * k; p.om -= e; q.om += e; };
    if (this.lockF) tie(a, b2, 1); else if (S.lsd[0]) tie(a, b2, S.lsd[0] * 0.3); if (this.lockR) tie(c2, d2, 1); else if (S.lsd[1]) tie(c2, d2, S.lsd[1] * 0.3);
    if (!this.rear && (S.partTime || this.lockC)) { const e = (a.om + b2.om - c2.om - d2.om) * 0.25; a.om -= e; b2.om -= e; c2.om += e; d2.om += e; }
    // --- Belly, bumpers and roof against the ground ---
    this.belly = 0; const kb = M * 95, cb = M * 5;
    for (let i = 0; i < this.points.length; i++) {
      rc.copy(this.points[i]).applyQuaternion(this.q); const x = rc.x + this.pos.x, z = rc.z + this.pos.z, y = rc.y + this.pos.y, deck = W.deck(x, z, y); let g, m = 0; if (deck) g = W.top(x, z, y + 0.6); else { g = land.height(x, z); if (y > g + 0.5) continue; g += land.deform(x, z); m = land.mud(x, z); } const pen = g - y; if (pen <= 0) continue;
      vc.crossVectors(this.w, rc).add(this.vel); land.normal(x, z, n); if (deck) n.set(0, 1, 0); const firm = Math.max(0, pen - m * 0.8), vn = vc.dot(n); let N = Math.min(pen, m * 0.8) * kb * 0.17 + firm * kb - vn * cb * (firm > 0 ? 1 : 0.35); if (N <= 0) continue; N = Math.min(N, M * 60); this.belly = Math.max(this.belly, pen); if (firm > 0 && vn < -1.2) this.knock = Math.max(this.knock, -vn);
      t.copy(vc).addScaledVector(n, -vn); const v = t.length(), fr = Math.min(N * 0.45 + Math.min(pen, 0.3) * m * M * 1.6, (v * M * 0.1) / dt); B.copy(n).multiplyScalar(N); if (v > 1e-4) B.addScaledVector(t, -fr / v); F.add(B); T.add(C.crossVectors(rc, B));
    }
    // --- Water: lift, drag and the push of the current ---
    if (this.waterY > -1e8) { const part = (S.volume * M) / 1000 / this.floats.length, hgt = (S.hull[3] - S.hull[1]) / 2; for (const p of this.floats) { rc.copy(p).applyQuaternion(this.q); const dep = clamp((this.waterY - rc.y - this.pos.y + hgt * 0.4) / hgt, 0, 1); if (dep <= 0) continue; vc.crossVectors(this.w, rc).add(this.vel).sub(this.flow); const v = vc.length(); B.set(0, 9810 * part * 1.5 * dep, 0); const sd = Math.abs(vc.dot(right)), k = 52 * dep * (S.hull[0] / 1.9) * (1 + (sd / (v + 0.01)) * 2.1); B.addScaledVector(vc, -k * v - 60 * dep); F.add(B); T.add(C.crossVectors(rc, B)); } }
    F.addScaledVector(this.vel, -0.75 * S.hull[2] * this.vel.length());
    // --- Winch rope: pulls, never pushes ---
    const R = this.rope; if (R) { this.local(R.lx, R.ly, 0, A); rc.copy(A).sub(this.pos); B.copy(R.body ? R.body.hook(D) : R.at).sub(A); const L = B.length(); R.now = L; if (R.pull) R.len = Math.max(1.2, Math.min(R.len, L + 0.05) - R.speed * dt); else if (R.slack) R.len += 0.9 * dt; const ext = L - R.len; R.tension = 0; if (ext > 0) { vc.crossVectors(this.w, rc).add(this.vel); let f = ext * M * 60 - vc.dot(B) / L * M * 1.4; const mx = this.sim.winch * (this.upgrades.winch ? 1.4 : 1); if (f > mx) { f = mx; R.len = Math.max(R.len, L - mx / (M * 60)); } f = Math.max(0, f); R.tension = f; B.multiplyScalar(f / L); F.add(B); T.add(C.crossVectors(rc, B)); R.body?.pull(B, dt); } }
    // --- Move ---
    this.vel.addScaledVector(F, dt / M); q0.copy(this.q).invert(); T.applyQuaternion(q0); const k = 0.62 + 0.38 * (M / S.mass); T.set(T.x / (S.inertia[0] * k), T.y / (S.inertia[1] * k), T.z / (S.inertia[2] * k)).applyQuaternion(this.q); this.w.addScaledVector(T, dt); this.w.multiplyScalar(1 - dt * 0.35);
    if (this.w.lengthSq() > 64) this.w.setLength(8); this.bump(dt);
    if ((this.hold || this.input.hand) && anyOn > 2 && this.vel.lengthSq() < 0.02 && this.w.lengthSq() < 0.02 && !(this.rope && this.rope.tension > 0) && this.wade < 0.7) { this.vel.x *= 0.6; this.vel.z *= 0.6; this.w.multiplyScalar(0.9); if (Math.hypot(this.vel.x, this.vel.z) < 0.03) this.vel.x = this.vel.z = 0; }
    this.pos.addScaledVector(this.vel, dt); const wl = this.w.length(); if (wl > 1e-6) this.q.premultiply(q0.setFromAxisAngle(A.copy(this.w).divideScalar(wl), wl * dt)).normalize(); this.dist += Math.abs(this.vel.dot(fwd)) * dt;
  }
  grip(land, w, wet) { const g = land.chan(0, w.at.x, w.at.z), d = land.chan(2, w.at.x, w.at.z), r = land.chan(3, w.at.x, w.at.z); let mu = lerp(0.62, 0.47, wet); mu = lerp(mu, lerp(0.74, 0.58, wet), d); mu = lerp(mu, lerp(0.78, 0.7, wet), g); return lerp(mu, lerp(0.86, 0.72, wet), Math.min(1, r * 1.3)); }

  // Tree trunks and walls: push the box out and take the speed off.
  bump() {
    const yaw = Math.atan2(-fwd.z, fwd.x), c = Math.cos(yaw), s1 = -Math.sin(yaw), [hx, hz] = this.half, ox = this.pos.x + c * this.midX, oz = this.pos.z + s1 * this.midX, lowY = this.pos.y - this.sim.comY + 0.35, topY = lowY + 1.3, M = this.mass;
    const hit = (nx, nz, pen, px, pz, soft) => { // nx, nz points out of the obstacle
      this.pos.x += nx * pen * 0.6; this.pos.z += nz * pen * 0.6; const rx = px - this.pos.x, rz = pz - this.pos.z, vx = this.vel.x + this.w.y * rz, vz = this.vel.z - this.w.y * rx, vn = vx * nx + vz * nz; if (vn >= 0) return; const rn = rz * nx - rx * nz, Iy = this.sim.inertia[1], j = (-vn * (1 + 0.08)) / (1 / M + (rn * rn) / Iy) * (soft ?? 1), tx = -nz, tz = nx, vt = vx * tx + vz * tz, jt = clamp(-vt * M * 0.3, -j * 0.35, j * 0.35);
      this.vel.x += (nx * j + tx * jt) / M; this.vel.z += (nz * j + tz * jt) / M; this.w.y += (rn * j + (rz * tx - rx * tz) * jt) / Iy; this.knock = Math.max(this.knock, -vn);
    };
    for (const o of this.world.circles) { if (o.y0 !== undefined && (topY < o.y0 || lowY > o.y1)) continue; const dx = o.x - ox, dz = o.z - oz, lx = dx * c + dz * s1, lz = -dx * s1 + dz * c, qx = clamp(lx, -hx, hx), qz = clamp(lz, -hz, hz); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez); if (d >= o.r) continue; let pen = o.r - d, nx, nz; if (d > 1e-4) { ex /= -d; ez /= -d; } else { const a = hx - Math.abs(lx), b = hz - Math.abs(lz); if (a < b) { ex = -Math.sign(lx); ez = 0; pen = a + o.r; } else { ex = 0; ez = -Math.sign(lz); pen = b + o.r; } } nx = ex * c - ez * s1; nz = ex * s1 + ez * c; hit(nx, nz, Math.min(pen, 0.25), ox + qx * c - qz * s1, oz + qx * s1 + qz * c); }
    for (const o of this.world.boxes) { if (topY < o.y0 || lowY > o.y1) continue; const C1 = Math.cos(o.yaw), S1 = -Math.sin(o.yaw), dx = ox - o.x, dz = oz - o.z; let best = 1e9, bx = 0, bz = 0; // separating axes of the two rectangles
      for (const [ax, az] of [[c, s1], [-s1, c], [C1, S1], [-S1, C1]]) { const ra = hx * Math.abs(c * ax + s1 * az) + hz * Math.abs(-s1 * ax + c * az), rb = o.hx * Math.abs(C1 * ax + S1 * az) + o.hz * Math.abs(-S1 * ax + C1 * az), d = dx * ax + dz * az, p = ra + rb - Math.abs(d); if (p <= 0) { best = -1; break; } if (p < best) { best = p; const sg = d < 0 ? -1 : 1; bx = ax * sg; bz = az * sg; } } if (best <= 0) continue;
      let px = 0, pz = 0, k = 0; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = ox + a * hx * c - b * hz * s1, z = oz + a * hx * s1 + b * hz * c, lx = (x - o.x) * C1 + (z - o.z) * S1, lz = -(x - o.x) * S1 + (z - o.z) * C1; if (Math.abs(lx) <= o.hx + 0.02 && Math.abs(lz) <= o.hz + 0.02) { px += x; pz += z; k++; } const X = o.x + a * o.hx * C1 - b * o.hz * S1, Z = o.z + a * o.hx * S1 + b * o.hz * C1, mx = (X - ox) * c + (Z - oz) * s1, mz = -(X - ox) * s1 + (Z - oz) * c; if (Math.abs(mx) <= hx + 0.02 && Math.abs(mz) <= hz + 0.02) { px += X; pz += Z; k++; } } if (!k) { px = ox; pz = oz; k = 1; }
      hit(bx, bz, Math.min(best, 0.25), px / k, pz / k); }
  }
  // Tyre marks for this frame.
  leave() {
    const land = this.world.terrain; for (const w of this.wheels) { if (!w.on || w.kind === 9 || w.load < 100) { w.px = null; continue; } const x = w.at.x, z = w.at.z; if (w.px === null || Math.hypot(x - w.px, z - w.pz) > 2.5) { w.px = x; w.pz = z; }
      const sink = Math.max(w.sink, 0.004), m = w.mud, moved = Math.hypot(x - w.px, z - w.pz); if (moved < 0.015 && w.slip < 0.3 && this.speed < 0.05) continue; land.press(w.px, w.pz, x, z, this.sim.tyreW * 0.5, sink, clamp(m * 3.2 * (0.55 + w.slip * 0.25), 0.06, 1), clamp(sink * 0.35 * Math.min(1, moved * 5 + w.slip * 0.12), 0, 0.03)); w.px = x; w.pz = z; }
  }
}
const YS = new Float64Array(18), ONE = new THREE.Vector3(1, 1, 1);
