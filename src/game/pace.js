import { Quality } from './quality.js';
// Quality for phones. The picture is measured in pixels, not in screen sizes, because phone screens have far more of them than the eye needs.
export const PHONE_LEVELS = [
  { name: 'Low', px: 420e3, msaa: 0, plants: 0, near: 15, mid: 46, far: 520, shadow: 1024, span: 26, shafts: true, R0: 4.7, amount: 0.4, lampShadow: false, mirror: 5, mirrorW: 224, reach: 0.62, rain: 1800 },
  { name: 'Medium', px: 640e3, msaa: 0, plants: 1, near: 20, mid: 64, far: 700, shadow: 1024, span: 30, shafts: true, R0: 5.6, amount: 0.55, lampShadow: false, mirror: 4, mirrorW: 288, reach: 0.8, rain: 2600 },
  { name: 'High', px: 1050e3, msaa: 0, plants: 2, near: 30, mid: 100, far: 900, shadow: 2048, span: 38, shafts: true, R0: 7, amount: 0.8, lampShadow: false, mirror: 3, mirrorW: 384, reach: 1, rain: 3600 },
];
const STEPS = [1, 0.87, 0.76, 0.66, 0.58]; // how much of the picture is kept when the phone falls behind, before anything else is taken away
// The phone took the graphics chip away twice in a row: begin with a smaller picture this time.
let lost = 0; try { lost = +(sessionStorage.getItem('lost') ?? 0); setTimeout(() => sessionStorage.removeItem('lost'), 180e3); } catch { /* private window */ }
// Phones aim for an even pace. It starts at 60 pictures a second; one that cannot hold that gets a steady 30, never something in between.
export class PhoneQuality extends Quality {
  constructor(parts, set) { super(parts, set, PHONE_LEVELS, 0); this.slow = set.fps === 30; this.hz = 60; this.gaps = []; this.drawn = -1e9; this.rest = 6; this.lost = {}; this.step = 0;
    if (set.quality === 'auto') { try { const k = JSON.parse(localStorage.getItem('rasputitsa-pace') ?? 'null'); if (k && Date.now() - k.at < 864e5) { this.slow ||= k.slow; this.step = Math.min(k.step, 2); this.resize(); } } catch { /* nothing kept */ } } if (lost > 1) { this.step = 3; this.resize(); } }
  keep() { try { localStorage.setItem('rasputitsa-pace', JSON.stringify({ slow: this.slow, step: this.level ? 0 : this.step, at: Date.now() })); } catch { /* private window */ } } // for a day, so the next start is smooth at once
  get want() { return this.set.fps === 60 ? 60 : this.set.fps === 30 || this.slow ? 30 : 60; }
  get every() { return Math.max(1, Math.round(this.hz / this.want)); } // draw on every first, second or fourth turn of the screen
  get goal() { return Math.min(this.want, this.hz / this.every); }
  choose(q) { this.step = 0; this.lost = {}; this.rest = 2; super.choose(q); }
  frames(v) { this.set.fps = v; this.slow = false; this.step = 0; this.rest = 2; this.good = this.bad = 0; this.resize(); }
  resize() {
    const L = this.levels[this.level], c = this.view, w = c?.clientWidth || innerWidth, h = c?.clientHeight || innerHeight, k = STEPS[this.step ?? 0], pr = Math.min(devicePixelRatio || 1, Math.sqrt((L.px * k) / (w * h))); this.p.post.size(w, h, pr); this.p.camera.aspect = w / h; this.p.camera.updateProjectionMatrix();
  }
  // Is it time for the next picture? `idle` is a menu lying over the game: then four times fewer are enough.
  due(now, idle) {
    const g = now - (this.at ?? now); this.at = now; if (g > 3 && g < 60) { this.gaps.push(g); if (this.gaps.length > 90) { const s = this.gaps.slice().sort((a, b) => a - b); this.hz = [144, 120, 90].find((r) => s[30] < 1080 / r) ?? 60; this.gaps.length = 0; } } // the shorter gaps tell how fast the screen itself is
    const turn = 1000 / this.hz; if (now - this.drawn < turn * (this.every * (idle ? 4 : 1) - 0.5)) return false; this.drawn = now; return true; // by the clock, because a busy chip skips turns
  }
  tick(dt, quiet) {
    if (dt > 0.4 || document.hidden || quiet) { this.acc = this.n = 0; return; } this.acc += dt; this.n++; if (this.acc < 1) return; const fps = this.n / this.acc; this.fps = fps; this.acc = this.n = 0; if (this.rest > 0) { this.rest--; return; }
    const goal = this.goal, auto = this.set.quality === 'auto'; if (fps < goal * 0.86) { this.good = 0; if ((this.bad += fps < goal * 0.7 ? 2 : 1) >= 3) { this.bad = 0; this.down(auto); this.keep(); } } else { this.bad = 0; if (fps > goal * 0.95 && ++this.good > 20) { this.good = 0; if (auto) { this.up(); this.keep(); } } }
  }
  down(auto) {
    const free = this.set.fps !== 30 && this.set.fps !== 60; this.rest = 2; if (free && !this.slow && (!auto || (this.level === 0 && this.step >= 2))) { this.slow = true; if (auto) { this.step = 0; this.resize(); } return; } if (!auto) return;
    if (this.step < (this.level > 0 ? 2 : STEPS.length - 1)) { this.step++; this.lost['s' + this.level + (this.step - 1)] = (this.lost['s' + this.level + (this.step - 1)] ?? 0) + 1; this.resize(); } else if (this.level > 0) { this.lost['l' + this.level] = 9; this.step = 0; this.apply(this.level - 1); }
  }
  up() { this.rest = 2; if (this.step > 0) { if ((this.lost['s' + this.level + (this.step - 1)] ?? 0) < 2) { this.step--; this.resize(); } } else if (this.level < 2 && !this.lost['l' + (this.level + 1)] && !this.slow) { this.step = 1; this.apply(this.level + 1); } }
}
