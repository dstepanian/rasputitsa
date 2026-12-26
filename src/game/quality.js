// Picture quality, and the part that picks it by itself from the measured frame rate.
export const LEVELS = [
  { name: 'Low', scale: 0.7, msaa: 0, plants: 0, near: 20, mid: 70, shadow: 1024, span: 34, shafts: false, R0: 6.2, amount: 0.5, lampShadow: false, mirror: 4 },
  { name: 'Medium', scale: 0.85, msaa: 4, plants: 1, near: 34, mid: 120, shadow: 2048, span: 42, shafts: true, R0: 7.4, amount: 0.8, lampShadow: false, mirror: 3 },
  { name: 'High', scale: 1, msaa: 4, plants: 2, near: 58, mid: 175, shadow: 3072, span: 54, shafts: true, R0: 9.4, amount: 1, lampShadow: true, mirror: 2, sharp: 1.25 },
  { name: 'Ultra', scale: 1, msaa: 4, plants: 3, near: 78, mid: 230, shadow: 4096, span: 70, shafts: true, R0: 11, amount: 1.2, lampShadow: true, mirror: 1, sharp: 2 },
];
export class Quality {
  constructor(parts, set, levels = LEVELS, first = 2) { this.p = parts; this.set = set; this.levels = levels; this.level = first; this.view = document.getElementById('view'); this.acc = 0; this.n = 0; this.good = 0; this.bad = 0; this.failed = {}; this.fps = 60; this.apply(set.quality === 'auto' ? first : Math.min(+set.quality, levels.length - 1)); }
  choose(q) { this.set.quality = q; this.failed = {}; this.good = this.bad = 0; this.apply(q === 'auto' ? this.level : +q); }
  get name() { return this.levels[this.level].name; }
  apply(i) {
    this.level = i; const L = this.levels[i], { post, plants, forest, sky, ground, effects, lamps } = this.p; post.scale = L.scale ?? 1; post.samples = L.msaa; post.shafts = L.shafts; plants.quality(L.plants, L.reach); forest.near = L.near; forest.mid = L.mid; if (L.far) forest.far = L.far; ground.R0.value = L.R0; effects.amount = L.amount; const s = sky.sun.shadow; if (s.mapSize.x !== L.shadow) { s.mapSize.set(L.shadow, L.shadow); s.map?.dispose(); s.map = null; } sky.shadowSpan(L.span); forest.span = L.span; if (L.rain) this.p.rain.mesh.geometry.instanceCount = L.rain; lamps.shadows(L.lampShadow); this.resize();
  }
  resize() { const L = LEVELS[this.level], w = innerWidth, h = innerHeight; this.p.post.size(w, h, Math.min(devicePixelRatio || 1, L.sharp ?? 1)); this.p.camera.aspect = w / h; this.p.camera.updateProjectionMatrix(); }
  // Called every frame with the real time it took.
  tick(dt, quiet) {
    if (dt > 0.25 || document.hidden) { this.acc = this.n = 0; return; } this.acc += dt; this.n++; if (this.acc < 1) return; const fps = this.n / this.acc; this.fps = fps; this.acc = this.n = 0; if (this.set.quality !== 'auto' || quiet) return;
    if (fps < 48) { this.good = 0; if (++this.bad >= 3 && this.level > 0) { this.failed[this.level] = (this.failed[this.level] ?? 0) + 1; this.bad = 0; this.apply(this.level - 1); } } else { this.bad = 0; if (fps > 57 && ++this.good > 25 && this.level < 2 && (this.failed[this.level + 1] ?? 0) < 2) { this.good = 0; this.apply(this.level + 1); } }
  }
}
