// Development only: a careful robot driver that plays the game through the same buttons as a person.
// In the console: await import('/tools/pilot.js'); await pilot('valves', 0)
const G = window.G, zz = (ms) => new Promise((r) => setTimeout(r, ms)), log = []; window.plog = log;
const F = new G.THREE.Vector3();
const steer = (tx, tz) => { const v = G.veh; F.set(1, 0, 0).applyQuaternion(v.q); const dx = tx - v.pos.x, dz = tz - v.pos.z, a = Math.atan2(F.x * dz - F.z * dx, F.x * dx + F.z * dz); return [Math.max(-1, Math.min(1, a * 1.9)), a]; };
const want = (mode, lock) => { const v = G.veh; if (v.sim.modes.includes(mode)) for (let i = 0; i < 4 && v.mode !== mode; i++) G.act('mode'); if (lock !== undefined && (v.sim.lock.r || v.sim.lock.c)) for (let i = 0; i < 4 && !!(v.lockR || v.lockC) !== lock; i++) G.act('locks'); };
export async function drive({ vmax = 9, max = 900, stop = () => false, tag = '', soft = false } = {}) {
  const v = () => G.veh; let t = 0, stuckN = 0, winchT = 0, winches = 0, recov = 0, rev = 0, wait = 0, top = 0, air = v().air; const dt = 1 / 60;
  while (t < max && !stop()) {
    const c = v(), way = G.guide.way, tgt = G.runner.target ?? G.guide.goal; if (!way && !tgt) break; let inp = { drive: 0, steer: 0, pull: false, air: 0 }; const d = tgt ? Math.hypot(tgt.x - c.pos.x, tgt.z - c.pos.z) : 99; top = Math.max(top, c.v * 3.6);
    if (c.rope) { winchT += dt; const [s] = way ? steer(...way.pts[Math.min(way.pts.length - 1, G.guide.i + 8)]) : [0]; inp = { drive: 0.55, steer: s, pull: true }; if (c.rope.now < 3.2 || winchT > 26) { G.act('winch'); winchT = 0; stuckN = 0; } }
    else if (rev > 0) { rev -= dt; inp.drive = -0.8; }
    else if (d < 6 && G.runner.job?.kind !== 'rescue') { inp.drive = Math.abs(c.v) > 0.3 ? (c.v > 0 ? -1 : 1) : 0; inp.hand = Math.abs(c.v) < 1; }
    else {
      const p = way.pts, i = G.guide.i, a = p[Math.min(p.length - 1, i + 3 + Math.round(Math.abs(c.v) * 0.42))], e = p[Math.min(p.length - 1, i + 14)], [s, ang] = steer(...a), turn = Math.abs(steer(...e)[1]); const mud = G.terrain.mud(c.pos.x, c.pos.z), wet = c.wade > 0.2, lim = Math.min(vmax, 11 - turn * 8, d < 40 ? 2 + d * 0.16 : 99, mud > 0.3 ? 5.5 : 99, wet ? 3 : 99), aim = Math.max(2.2, lim);
      inp.steer = s; inp.drive = Math.abs(ang) > 1.9 ? 0.5 : c.v < aim ? Math.min(1, (aim - c.v) * 0.8 + 0.25) : c.v > aim + 1 ? -0.7 : 0; if (soft && c.air > 0.5 && Math.abs(c.v) < 0.5) { inp.drive = 0; inp.air = -1; }
      if (c.stuck > 2.2) { stuckN++; if (stuckN === 1) { want('4L', true); log.push(`${tag} t${t.toFixed(0)} stuck at ${c.pos.x.toFixed(0)},${c.pos.z.toFixed(0)}: 4L + locks`); for (let k = 0; k < 240 && c.air > 0.5; k++) { G.tick(dt, false, { drive: 0, steer: 0, hand: true, air: -1 }); t += dt; } } else if (stuckN === 2) { rev = 2.2; } else if (stuckN <= 7) { G.act('winch'); if (!G.veh.rope) G.act('winch'); if (G.veh.rope) { winches++; log.push(`${tag} t${t.toFixed(0)} winch ${G.veh.rope.now.toFixed(0)} m at ${c.pos.x.toFixed(0)},${c.pos.z.toFixed(0)}`); } else { rev = 2; } } else { recov++; stuckN = 0; log.push(`${tag} t${t.toFixed(0)} RECOVER at ${c.pos.x.toFixed(0)},${c.pos.z.toFixed(0)}`); G.act('recover'); await zz(1500); if (recov > 6) break; } c.stuck = 0; }
      else if (stuckN && c.v > 2.5) { wait += dt; if (wait > 6) { stuckN = 0; wait = 0; want('4H', false); } }
    }
    if (G.flipped > 2.5) { recov++; log.push(`${tag} t${t.toFixed(0)} FLIP at ${c.pos.x.toFixed(0)},${c.pos.z.toFixed(0)}`); G.flipped = 0; G.act('recover'); await zz(1500); if (recov > 6) break; }
    if (!c.engine && c.stalled) { recov++; log.push(`${tag} t${t.toFixed(0)} ENGINE ${c.stalled} at ${c.pos.x.toFixed(0)},${c.pos.z.toFixed(0)}`); G.act('recover'); await zz(1500); if (recov > 6) break; }
    G.tick(dt, false, { drive: 0, steer: 0, hand: false, analog: true, pull: false, slack: false, air: 0, horn: false, ...inp }); t += dt; if (Math.floor(t * 60) % 3600 === 0) await zz(0);
  }
  return { t: Math.round(t), winches, recov, top: Math.round(top), air: v().air, was: air };
}
window.drive = drive;
window.pilot = async (id, way = 0, car = null, opt = {}) => { G.manual = true; if (G.menus.open) G.menus.close(); G.playing = true; G.runner.cancel(true); if (car && G.S.car !== car) G.useCar(car); let out = null; const rep = G.ui.report; G.ui.report = (r) => { out = r; }; G.veh.air = 1; G.runner.start(id, way, true); const res = await drive({ tag: `${id}/${way}/${G.veh.id}`, stop: () => !!out || !G.runner.job, ...opt }); G.ui.report = rep; return { id, way, car: G.veh.id, ok: !!out, cond: out?.cond, jobT: out && Math.round(out.t), pay: out?.pay, ...res, left: Math.round(G.guide.left ?? 0) }; };
// The rescue: find the Zhiguli, hook it, drag it on to the track.
window.rescue = async (way = 0, car = 'uaz') => {
  G.manual = true; if (G.menus.open) G.menus.close(); G.playing = true; G.runner.cancel(true); if (G.S.car !== car) G.useCar(car); G.veh.air = 1; let out = null; const rep = G.ui.report; G.ui.report = (r) => { out = r; }; G.runner.start('postman', way, true); const start = G.wreck.pos.clone();
  const a = await drive({ tag: `postman/${way}/${car}`, stop: () => G.runner.step === 'go' && Math.hypot(G.wreck.pos.x - G.veh.pos.x, G.wreck.pos.z - G.veh.pos.z) < 13 }); const idle = { drive: 0, steer: 0, hand: true, analog: true, pull: false, slack: false, air: 0, horn: false }; for (let i = 0; i < 120; i++) G.tick(1 / 60, false, idle); G.act('winch'); if (!G.veh.rope) G.act('winch'); const body = !!G.veh.rope?.body; let t = 0; const d0 = G.veh.rope?.now;
  while (!out && t < 120 && G.veh.rope) { G.tick(1 / 60, false, { ...idle, pull: true }); t += 1 / 60; }
  G.ui.report = rep; return { ok: !!out, drive: a.t, body, rope: d0, pullT: Math.round(t), wreckMoved: +start.distanceTo(G.wreck?.pos ?? start).toFixed(1), lat: G.wreck && +G.terrain.latAt(G.wreck.pos.x, G.wreck.pos.z).toFixed(1), pay: out?.pay, carAt: [G.veh.pos.x, G.veh.pos.z].map(Math.round) };
};
window.runs = async (L) => { plog.length = 0; const R = []; for (const [a, b, c] of L) { const r = await pilot(a, b, c); R.push([a, b, c, r.ok ? 'OK' : 'FAIL', 'cond' + r.cond, 't' + r.t, 'winch' + r.winches, 'rec' + r.recov, 'left' + r.left].join(' ')); } return R.join('\n') + '\n' + plog.slice(0, 60).join('\n'); };
