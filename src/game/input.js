// Keyboard, gamepad and touch, turned into one set of controls.
const KEYS = { gas: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], hand: ['Space'], pull: ['KeyE'], slack: ['KeyQ'], airDown: ['BracketLeft', 'Minus'], airUp: ['BracketRight', 'Equal'], horn: ['KeyH'] };
const TAPS = { KeyF: 'winch', KeyT: 'nextTree', KeyG: 'mode', KeyX: 'locks', KeyL: 'lights', KeyC: 'camera', KeyV: 'camera', KeyM: 'map', KeyR: 'recover', KeyZ: 'backtrack', Escape: 'pause', KeyJ: 'jobs', Tab: 'jobs', Enter: 'accept', ShiftLeft: 'gearUp', ControlLeft: 'gearDown', KeyP: 'photo' };
const PAD = { 2: 'winch', 3: 'camera', 1: 'backtrack', 8: 'map', 9: 'pause', 12: 'mode', 14: 'locks', 15: 'lights', 11: 'recover', 10: 'nextTree' };
export class Input {
  constructor(view, on) {
    this.k = new Set(); this.on = on; this.c = { drive: 0, steer: 0, hand: false, analog: false, pull: false, slack: false, air: 0, horn: false }; this.look = { x: 0, y: 0, dx: 0, dy: 0, zoom: 0, held: false }; this.touch = { gas: 0, back: 0, steer: 0, hand: 0, pull: 0, slack: 0, airDown: 0, airUp: 0, on: false }; this.enabled = true; this.last = 'keys'; this.padWas = [];
    addEventListener('keydown', (e) => { if (e.target.closest?.('input,select')) return; if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) { if (!e.target.closest?.('button') || e.code !== 'Space') e.preventDefault(); } if (e.repeat || e.ctrlKey && e.code !== 'ControlLeft' || e.metaKey || e.altKey) return; this.last = 'keys'; this.k.add(e.code); const t = TAPS[e.code]; if (t) on(t, e); });
    addEventListener('keyup', (e) => this.k.delete(e.code)); addEventListener('blur', () => this.k.clear());
    let id = null, px = 0, py = 0; view.addEventListener('pointerdown', (e) => { id = e.pointerId; px = e.clientX; py = e.clientY; this.look.held = true; try { view.setPointerCapture(id); } catch { /* synthetic pointer */ } });
    view.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; this.look.dx += e.clientX - px; this.look.dy += e.clientY - py; px = e.clientX; py = e.clientY; }); const up = (e) => { if (e.pointerId === id) { id = null; this.look.held = false; } }; view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up); view.addEventListener('contextmenu', (e) => e.preventDefault());
    view.addEventListener('wheel', (e) => { this.look.zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }
  held(n) { return KEYS[n].some((c) => this.k.has(c)); }
  read() {
    const c = this.c, t = this.touch, h = (n) => (this.held(n) ? 1 : 0); c.drive = h('gas') - h('back'); c.steer = h('right') - h('left'); c.hand = this.held('hand') || !!t.hand; c.pull = this.held('pull') || !!t.pull; c.slack = this.held('slack') || !!t.slack; c.air = h('airUp') - h('airDown') + t.airUp - t.airDown; c.horn = this.held('horn') || !!t.horn; c.analog = false;
    if (t.gas || t.back) c.drive = t.gas - t.back; if (t.steer) { c.steer = t.steer; c.analog = true; }
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g && g.connected && g.buttons.length > 9); if (p) {
      const b = p.buttons, dz = (v) => (Math.abs(v) < 0.13 ? 0 : (v - Math.sign(v) * 0.13) / 0.87), st = dz(p.axes[0]), dr = b[7].value - b[6].value; if (Math.abs(dr) > 0.03) { c.drive = dr; this.last = 'pad'; } if (st) { c.steer = Math.sign(st) * Math.abs(st) ** 1.5; c.analog = true; this.last = 'pad'; }
      if (b[0].pressed) c.hand = true; if (b[5].pressed) c.pull = true; if (b[4].pressed) c.slack = true; if (b[13]?.pressed) c.air = -1; this.look.dx += dz(p.axes[2] ?? 0) * 13; this.look.dy += dz(p.axes[3] ?? 0) * 7; b.forEach((q, i) => { if (q.pressed && !this.padWas[i]) { this.last = 'pad'; if (PAD[i]) this.on(PAD[i]); if (i === 0) this.on('accept'); } this.padWas[i] = q.pressed; }); }
    if (!this.enabled) { c.drive = c.steer = c.air = 0; c.hand = c.pull = c.slack = c.horn = false; } return c;
  }
}
