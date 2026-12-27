import { clamp, smooth } from '../util.js';
// One car's engine from real recordings. Each loop holds whole turns of the engine at one speed, pulling or coasting; all of them run together, in step,
// a little faster or slower as needed, and only the two nearest to the present speed are heard.
export class Engine {
  constructor(ctx, out, bank, id) {
    this.ctx = ctx; this.out = out; const L = bank.cars[id].map(([name, kind, f]) => ({ name, kind, f })), t = ctx.currentTime + 0.03; this.all = L;
    for (const q of L) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bank.sounds[q.name]; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(out); s.start(t); q.s = s; q.g = g.gain; q.r = s.playbackRate; }
    const idle = L.find((q) => q.kind === 'idle'), pull = L.filter((q) => q.kind === 'pull'), coast = L.filter((q) => q.kind === 'coast'), top = coast.at(-1).f; this.pull = [idle, ...pull]; this.coast = [idle, ...coast, ...pull.filter((q) => q.f > top * 1.35)];
  }
  // f: firings a second, load 0..1
  update(f, load) {
    const t = this.ctx.currentTime, w = new Map(), k = smooth(0.08, 0.5, load);
    for (const [chain, part] of [[this.pull, k], [this.coast, 1 - k]]) { let i = 0; while (i < chain.length - 2 && f > chain[i + 1].f) i++; const a = chain[i], b = chain[i + 1], x = smooth(0.2, 0.8, clamp(Math.log(f / a.f) / Math.log(b.f / a.f), 0, 1)); w.set(a, (w.get(a) ?? 0) + part * (1 - x)); w.set(b, (w.get(b) ?? 0) + part * x); }
    for (const q of this.all) { q.r.setTargetAtTime(clamp(f / q.f, 0.25, 2.4), t, 0.035); q.g.setTargetAtTime((w.get(q) ?? 0) ** 0.75, t, 0.05); }
  }
  stop() { for (const q of this.all) { q.g.setTargetAtTime(0, this.ctx.currentTime, 0.05); q.s.stop(this.ctx.currentTime + 0.4); } }
}
