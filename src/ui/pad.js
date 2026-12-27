import './phone.css';
import { el } from './hud.js';
import { APP, APK, IOS } from '../game/device.js';
// Driving with the thumbs. The left one steers, the right one has the pedals and can slide from one to the other. The middle of the screen belongs to the car:
// what is seldom needed waits behind the drive mode button, and the winch buttons come only when there is something to pull.
const doc = document, root = doc.documentElement, HOLD = ['pull', 'slack', 'airDown', 'airUp', 'horn', 'hand'];
export const canFill = !!(root.requestFullscreen ?? root.webkitRequestFullscreen);
export const isFull = () => !!(doc.fullscreenElement ?? doc.webkitFullscreenElement);
// Android can turn the picture by itself, also when the phone's own turning is locked. An iPhone cannot.
const canTurn = canFill && !IOS && !APK && !!screen.orientation?.lock;
const ICON = { menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7.5h14M5 12h14M5 16.5h14"/></svg>', view: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.6L9.4 5.6h5.2L16.4 8H20v10.4H4z"/><circle cx="12" cy="13" r="3.2"/></svg>' };
export class Pad {
  constructor(ui, G) {
    this.G = G; this.t = G.input.touch; this.last = {}; this.by = new Map(); // which control each finger is on
    this.node = el(`<div class="pad2">
      <div class="icons2"><button class="menu2" data-a="pause" aria-label="Menu">${ICON.menu}</button><button data-a="camera" aria-label="Change the view">${ICON.view}</button><button data-car aria-label="Drive mode, locks, tyres, winch, lamps"><b></b></button></div>
      <div class="left2"><div class="more2"><button data-a="winch" data-winch></button><button data-h="pull">Pull in</button><button data-h="slack">Let out</button><button data-a="nextTree">Other tree</button></div><div class="steer2" data-steer role="slider" aria-label="Steer"><u></u><i></i></div></div>
      <div class="right2"><div class="gears2"><button data-a="gearDown">Gear −</button><button data-a="gearUp">Gear +</button></div><div class="pedal2 brake2" data-p="back"><span>Brake</span></div><div class="pedal2 go2" data-p="gas"><span>Go</span></div></div>
      <div class="car2" hidden><div class="row2"><span>Drive</span><div data-modes></div></div><div class="row2"><span>Locks</span><div data-locks></div></div><div class="row2"><span>Tyres</span><div class="air2"><button data-h="airDown" aria-label="Let air out">−</button><b></b><button data-h="airUp" aria-label="Pump up">+</button></div></div>
        <div class="four2"><button data-a="winch">Winch</button><button data-a="lights" data-lit>Lamps</button><button data-h="hand">Handbrake</button><button data-h="horn">Horn</button><button data-a="backtrack">Back 20 m</button><button data-a="recover">To the road</button><button data-a="jobs">Orders</button></div></div>
    </div>`); ui.append(this.node);
    const $ = (s) => this.node.querySelector(s); this.steer = $('.steer2'); this.knob = $('.steer2 i'); this.pedals = [...this.node.querySelectorAll('.pedal2')]; this.car = $('.car2'); this.carB = $('[data-car]'); this.winchB = $('[data-winch]'); this.more = $('.more2'); this.lit = $('[data-lit]');
    // Every finger is followed by itself, so steering, throttle and winch work together. Buttons answer when touched, not when let go.
    ui.addEventListener('pointerdown', (e) => this.down(e)); for (const n of ['pointermove', 'pointerup', 'pointercancel']) addEventListener(n, (e) => (n === 'pointermove' ? this.move(e) : this.up(e)));
    addEventListener('blur', () => this.letGo()); doc.addEventListener('visibilitychange', () => { this.letGo(); this.awake(); });
    // Two fingers on the picture bring the camera closer or further.
    const view = G.quality.view, on = new Map(); view.addEventListener('pointerdown', (e) => { on.set(e.pointerId, [e.clientX, e.clientY]); this.car.hidden = true; }); view.addEventListener('pointermove', (e) => { const p = on.get(e.pointerId); if (!p) return; if (on.size === 2) { const o = [...on].find(([i]) => i !== e.pointerId)[1], a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(e.clientX - o[0], e.clientY - o[1]); G.input.look.zoom += Math.log(Math.max(20, a) / Math.max(20, b)) * 9; G.input.look.dx = G.input.look.dy = 0; } p[0] = e.clientX; p[1] = e.clientY; }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => on.delete(e.pointerId));
    // The browser must not zoom, select text, open its own menus or scroll the page while someone drives.
    for (const n of ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart', 'dragstart']) doc.addEventListener(n, (e) => { if (!e.target.closest?.('input')) e.preventDefault(); }, { passive: false }); for (const n of ['touchstart', 'touchmove']) { this.node.addEventListener(n, (e) => e.preventDefault(), { passive: false }); view.addEventListener(n, (e) => e.preventDefault(), { passive: false }); }
    addEventListener('pointerdown', () => { const c = G.sound.ctx; if (c && c.state !== 'running') c.resume(); }, true); // sound may start only after a touch, also after a phone call
    this.turnBox(ui); let wait = 0; const fit = () => { clearTimeout(wait); wait = setTimeout(() => { this.shape(); G.quality.resize(); G.menus.mapDraw?.(); }, 120); }; new ResizeObserver(fit).observe(view); doc.addEventListener('fullscreenchange', fit); this.shape(); this.show(false);
  }
  show(on) { this.node.style.visibility = on ? '' : 'hidden'; if (!on) { this.car.hidden = true; this.letGo(); } this.awake(); }

  down(e) {
    const b = e.target.closest?.('[data-a],[data-h],[data-p],[data-steer],[data-car],[data-m],[data-l]'); if (!b || b.closest('.sheet,.title,.mapview') || (e.pointerType === 'mouse' && e.button)) return; e.preventDefault(); const id = e.pointerId;
    try { b.releasePointerCapture?.(id); } catch { /* it was never held */ } const d = b.dataset; if ('steer' in d) { this.by.set(id, 'steer'); this.turn(e); } else if (d.p) { this.by.set(id, 'pedal'); this.press(e); } else if (d.h) { this.by.set(id, d.h); this.held(d.h, true); }
    else if ('car' in d) { this.car.hidden = !this.car.hidden; this.G.S.hints.mode = 1; } else if (d.m) this.mode(d.m); else if ('l' in d) this.lock(+d.l); else { b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 140); this.G.act(d.a); if (d.a !== 'lights') this.car.hidden = true; } this.update();
  }
  move(e) { const k = this.by.get(e.pointerId); if (k === 'steer') this.turn(e); else if (k === 'pedal') this.press(e); }
  up(e) { const k = this.by.get(e.pointerId); if (!k) return; this.by.delete(e.pointerId); if (k === 'steer') this.centre(); else if (k === 'pedal') this.pedal(e.pointerId, null); else if (![...this.by.values()].includes(k)) this.held(k, false); }
  letGo() { this.by.clear(); this.foot?.clear(); this.centre(); this.pedal(-1, null); for (const k of HOLD) this.held(k, false); }
  held(k, on) { this.t[k] = on ? 1 : 0; for (const b of document.querySelectorAll(`[data-h="${k}"]`)) b.classList.toggle('on', on); }
  turn(e) { const r = this.steer.getBoundingClientRect(), v = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2.5)); this.t.steer = Math.abs(v) < 0.05 ? 0.001 : Math.sign(v) * Math.abs(v) ** 1.35; this.knob.style.transform = `translateX(${v * 37 * (r.width / 100)}px)`; this.steer.classList.add('on'); }
  centre() { this.t.steer = 0; this.knob.style.transform = ''; this.steer.classList.remove('on'); }
  // The pedal nearest to the finger, so a thumb can roll from one to the other without looking.
  press(e) { let best = null, d = 1e9; for (const p of this.pedals) { const r = p.getBoundingClientRect(), q = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)); if (q < d) { d = q; best = p; } } this.pedal(e.pointerId, d < 70 ? best.dataset.p : null); }
  pedal(id, k) { const f = (this.foot ??= new Map()); if (k) f.set(id, k); else f.delete(id); const on = [...f.values()]; for (const p of this.pedals) { const a = on.includes(p.dataset.p); p.classList.toggle('on', a); this.t[p.dataset.p] = a ? 1 : 0; } if (this.t.back) this.t.gas = 0; }
  mode(m) { const G = this.G, v = G.veh; for (let i = 0; i < 3 && v.mode !== m; i++) { const was = v.mode; G.act('mode'); if (v.mode === was) break; } }
  lock(n) { const G = this.G; for (let i = 0; i < n; i++) G.act('locks'); }

  // Labels follow the car. Called about ten times a second.
  set(k, v, f) { if (this.last[k] !== v) { this.last[k] = v; f(v); } }
  update() {
    const G = this.G, v = G.veh, R = v.rope, S = v.sim, hi = v.id === 'gaz66' ? 2.8 : 2.2, bar = (v.air * hi).toFixed(1); this.set('car', `${v.mode}|${bar}|${v.lockF}${v.lockC}${v.lockR}|${v.id}`, () => {
      this.carB.querySelector('b').textContent = v.mode; this.carB.classList.toggle('held', v.lockF || v.lockC || v.lockR); this.car.querySelector('.air2 b').textContent = `${bar} bar`; this.car.querySelector('[data-modes]').innerHTML = S.modes.map((m) => `<button data-m="${m}" class="${m === v.mode ? 'sel' : ''}">${m}</button>`).join('');
      const steps = { uaz: [['Open', !v.lockR], ['Rear', v.lockR && !v.lockF], ['Both', v.lockR && v.lockF]], niva: [['Open', !v.lockC], ['Centre', v.lockC]] }[v.id]; const at = steps?.findIndex((q) => q[1]) ?? 0; this.car.querySelector('[data-locks]').innerHTML = steps ? steps.map(([n, on], i) => `<button data-l="${(i - at + steps.length) % steps.length}" class="${on ? 'sel' : ''}">${n}</button>`).join('') : '<em>Lock by themselves</em>'; });
    this.set('winch', R ? 'on' : G.aim ? 'aim' : '', (k) => { this.winchB.textContent = k === 'on' ? 'Unhook' : 'Hook'; this.winchB.classList.toggle('hot', k === 'aim'); this.more.dataset.now = k; if (k !== 'on') { this.held('pull', false); this.held('slack', false); } });
    this.set('lit', G.lamps.want, (on) => this.lit.classList.toggle('sel', on)); this.set('gears', !v.auto, (on) => this.node.classList.toggle('manual', on));
  }

  // Held upright the picture is narrow, so the game asks to turn the phone; whoever wants to can still play that way.
  turnBox(ui) { this.box = el('<div class="turn2" hidden><svg viewBox="0 0 120 90" aria-hidden="true"><rect x="10" y="14" width="34" height="62" rx="6"/><rect x="58" y="42" width="58" height="34" rx="6"/><path d="M52 20c14-8 30-2 34 12m0 0 7-8m-7 8-9-5"/></svg><h2>Turn your phone</h2><p>The valley is wide. Hold the phone sideways to see the road and have room for both thumbs.</p>' + (canTurn ? '<button class="btn red" data-turn>Turn the picture for me</button>' : IOS ? '<p>If the picture does not follow, switch off the rotation lock in Control Centre.</p>' : '') + '<button class="btn line" data-tall>Play upright</button></div>'); this.box.querySelector('[data-tall]').onclick = () => { this.G.S.set.upright = true; this.G.save?.(); this.shape(); }; const t = this.box.querySelector('[data-turn]'); if (t) t.onclick = async () => { if (!APP) await this.fill(true); if (!(await this.side())) t.textContent = 'Turn the phone by hand'; }; ui.append(this.box); }
  // Fixes the picture sideways, or lets it follow the phone when the player chose to play upright. Works in full screen and in the installed app.
  async side() { try { await screen.orientation.lock(this.G.S.set.upright ? 'any' : 'landscape'); return true; } catch { return false; } }
  shape() { const v = this.G.quality.view, w = v.clientWidth, h = v.clientHeight, tall = h > w * 1.02, ask = tall && !this.G.S.set.upright && w < 700; root.classList.toggle('tall', tall); this.box.hidden = !ask; if (this.G.hold !== ask) { this.G.hold = ask; if (ask) this.letGo(); } }
  // The screen stays on while driving, where the browser can do that. It needs a safe (https) address.
  async awake() { const on = this.G.playing && !document.hidden; try { if (on && !this.lock_ && navigator.wakeLock) { this.lock_ = await navigator.wakeLock.request('screen'); this.lock_.addEventListener('release', () => (this.lock_ = null)); } else if (!on) { await this.lock_?.release(); this.lock_ = null; } } catch { this.lock_ = null; } }
  async fill(on = !isFull()) { try { if (on) { await (root.requestFullscreen?.({ navigationUI: 'hide' }) ?? root.webkitRequestFullscreen?.()); await this.side(); } else await (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.()); } catch { /* the phone does not allow it */ } }
  // The first tap on "Start driving" may also fill the screen.
  begin() { if (canFill && !APP && !isFull() && this.G.S.set.fill !== false) this.fill(true); }
}
