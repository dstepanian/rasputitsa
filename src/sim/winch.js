import * as THREE from 'three';
const A = new THREE.Vector3(), B = new THREE.Vector3(), F = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Vector3(), U1 = new THREE.Vector3(), REACH = 26, SEG = 22, RAD = 5;
// Picks something solid ahead of the car, runs the rope to it and draws it.
export class Winch {
  constructor(scene, world, mat) {
    this.world = world; this.list = []; this.pick = 0; this.anchors = []; this.targets = []; // fixed anchors from props, and vehicles waiting for help
    const g = (this.geo = new THREE.BufferGeometry()), n = (SEG + 1) * RAD, ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < SEG; i++) for (let j = 0; j < RAD; j++) { const a = i * RAD + j, b = i * RAD + ((j + 1) % RAD); ix.push(a, a + RAD, b, b, a + RAD, b + RAD); } g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x8e8d86, roughness: 0.5, metalness: 0.5 })); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.visible = false; scene.add(this.mesh);
    this.strap = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.09, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xc8502c, roughness: 0.9, side: THREE.DoubleSide })); this.strap.visible = false; scene.add(this.strap);
  }
  nose(v) { return v.local(this.car.winch.x, this.car.winch.y, 0, A); }
  scan(v) { // best first: near, and roughly where the car is pointing
    const n = this.nose(v), out = []; F.set(1, 0, 0).applyQuaternion(v.q);
    const add = (o, x, y, z, r, extra = 0) => { const dx = x - n.x, dz = z - n.z, d = Math.hypot(dx, dz), c = (dx * F.x + dz * F.z) / (d * Math.hypot(F.x, F.z) + 1e-6); if (d > REACH || d < 1.6 || c < -0.1) return; out.push({ o, x, y, z, r, d, s: Math.abs(d - 13) * 0.05 + Math.max(0, 7 - d) * 0.4 + (1 - c) * 2.4 + extra }); };
    for (const t of this.world.forest.around(n.x, n.z, REACH, this.tmp ?? (this.tmp = []))) if (t.solid && !t.gone && t.r > 0.085) add(t, t.x, t.y + 0.75, t.z, t.r, t.r < 0.14 ? 0.5 : 0);
    for (const t of this.anchors) add(t, t.x, t.y, t.z, t.r ?? 0.12, -0.3); for (const t of this.targets) { const h = t.hook(B); add({ body: t }, h.x, h.y, h.z, 0.05, -3); }
    out.sort((a, b) => a.s - b.s); this.list = out.slice(0, 7); if (this.pick >= this.list.length) this.pick = 0; return this.list[this.pick] ?? null;
  }
  next() { if (this.list.length) this.pick = (this.pick + 1) % this.list.length; }
  attach(v) {
    const t = this.scan(v); if (!t) return null; const n = this.nose(v), at = new THREE.Vector3(t.x, t.y, t.z), dir = at.clone().sub(n).setY(0).normalize(); if (!t.o.body) at.addScaledVector(dir, -t.r - 0.02);
    v.rope = { at, body: t.o.body ?? null, len: n.distanceTo(at) + 0.05, lx: this.car.winch.x, ly: this.car.winch.y, speed: v.sim.air === 'move' ? 0.42 : v.upgrades.winch ? 0.62 : 0.46, pull: false, slack: false, tension: 0, now: n.distanceTo(at) };
    if (!t.o.body) { this.strap.visible = true; this.strap.position.set(t.x, t.y, t.z); this.strap.scale.set(t.r + 0.02, 1, t.r + 0.02); } this.mesh.visible = true; this.car.winch.hook.visible = false; this.pick = 0; return t;
  }
  release(v) { if (v) v.rope = null; this.mesh.visible = this.strap.visible = false; if (this.car) this.car.winch.hook.visible = true; }
  update(v) {
    const R = v.rope; if (!R) { if (this.mesh.visible) this.release(v); return; } const a = v.local(R.lx, R.ly, 0, A), b = R.body ? R.body.hook(B) : B.copy(R.at), L = a.distanceTo(b), slack = Math.max(0, R.len - L), sag = Math.min(1.1, Math.sqrt(slack * L * 0.375) + 0.012 * L * (R.tension > 500 ? 0.2 : 1)), p = this.geo.attributes.position.array, q = this.geo.attributes.normal.array, land = this.world.terrain, shake = R.tension > 0 ? Math.min(0.006, R.tension * 2e-7) * Math.sin(performance.now() * 0.11) : 0;
    S.subVectors(b, a).normalize(); U1.set(0, 1, 0).addScaledVector(S, -S.y).normalize(); const W = P.crossVectors(S, U1).clone();
    for (let i = 0; i <= SEG; i++) { const t = i / SEG, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; let y = a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t) + shake * Math.sin(t * 3.14); if (i && i < SEG) y = Math.max(y, land.height(x, z) + 0.02); for (let j = 0; j < RAD; j++) { const an = (j / RAD) * 6.283, c = Math.cos(an), s = Math.sin(an), o = (i * RAD + j) * 3, nx = U1.x * c + W.x * s, ny = U1.y * c + W.y * s, nz = U1.z * c + W.z * s; p[o] = x + nx * 0.0095; p[o + 1] = y + ny * 0.0095; p[o + 2] = z + nz * 0.0095; q[o] = nx; q[o + 1] = ny; q[o + 2] = nz; } }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true; if (L > 40) this.release(v);
  }
}
