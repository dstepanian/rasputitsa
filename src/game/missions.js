import { placeById as P, route } from '../world/map.js';
// Where to stop at each place to load, unload or refuel.
export const STOPS = { village: [-18, 115], sawmill: [-345, 27], camp: [234, -205], hut: [417, 290], lookout: [106, 398], lake: [321, -345], quarry: [20, -328], mast: [-270, -399], gully: [-128, 266] };
const BRIDGE = 2, FORD = 8, MAST = 5, BOG = 14, LOOK = 13, GULLY = 16;

export const JOBS = [
  { id: 'valves', title: 'Valves for the mast', from: 'village', to: 'mast', pay: 60, car: 'Any car', time: 'dawn', sky: 'mist', kind: 'radio', load: 90, fragile: 1.3, dry: true,
    text: 'The mast went silent at four in the morning. Eight glass valves in sawdust, one spare transformer. The technician is already up there and has nothing to do but drink tea.', cargo: 'Radio valves, glass',
    ways: [{ name: 'Bridge and switchbacks', avoid: [FORD], note: 'Longer. Dry wheels, steep at the end.' }, { name: 'Ford and the rock road', avoid: [BRIDGE, MAST], note: 'Water, then ledges. Hard on glass.' }],
    say: { load: 'Valves are in. Glass, remember. Drive as if you were carrying eggs.', done: 'I hear music. The mast is working. Thank you, driver.' } },
  { id: 'diesel', title: 'Diesel for the drill', from: 'sawmill', to: 'camp', pay: 75, car: 'Any car, a truck is easier', time: 'day', sky: 'overcast', kind: 'drums', load: 330, fragile: 0.5,
    text: 'Party No. 7 has stopped drilling. The barrels are at the sawmill, behind the shed. The geologists promise fish soup, which has never yet been a lie.', cargo: 'Diesel, two drums',
    ways: [{ name: 'Over the bridge', avoid: [FORD], note: 'The usual way. Mud after the junction.' }, { name: 'Through the ford', avoid: [BRIDGE], note: 'Past Kedrovka, then half a metre of fast water.' }],
    say: { load: 'Drums are roped down. She will feel heavy in the corners now.', done: 'Camp reports the drill is turning. They saved you some soup.' } },
  { id: 'postman', title: 'The post is late', from: 'gully', to: 'gully', pay: 70, car: 'UAZ or GAZ-66', time: 'day', sky: 'rain', kind: 'rescue',
    text: 'Semyon the postman took a short cut through the wet gully in a Zhiguli. On summer tyres. With forty letters and somebody\'s birthday cake. Take the winch.', cargo: 'One postman, one Zhiguli',
    ways: [{ name: 'From the sawmill', avoid: [LOOK, BOG], note: 'Downhill into the gully.' }, { name: 'From the lookout', avoid: [], note: 'Short clay climb. You arrive from above.', end: 'lookout' }],
    say: { load: 'You found him? Good. Point your bonnet at the Zhiguli, hook the winch to it and pull it on to the track.', done: 'Semyon says the cake is only a little bit flat. Well done.' } },
  { id: 'doctor', title: 'Doctor to the winter hut', from: 'village', to: 'hut', pay: 90, car: 'Any car', time: 'dusk', sky: 'overcast', kind: 'person', load: 80, fragile: 0.7, limit: 540,
    text: 'A hunter has a fever and a bad leg. Vera Pavlovna is packed and waiting by the motor pool. Be there within nine minutes if you can. The bog is short. The road is long. You decide.', cargo: 'Vera Pavlovna, doctor',
    ways: [{ name: 'Straight through the bog', avoid: [LOOK], note: 'A third of the distance. Low tyres, locks on, winch ready.' }, { name: 'Round by the lookout', avoid: [BOG], note: 'Safe and long. You will have to hurry.' }],
    say: { load: 'Vera Pavlovna is with you. She says she has seen worse drivers. Not often.', done: 'The fever is going down. The doctor will stay until morning.' } },
  { id: 'watch', title: 'Night watch', from: 'village', to: 'lookout', pay: 95, car: 'Any car with good lamps', time: 'night', sky: 'rain', kind: 'crates', load: 160, fragile: 0.8, dry: true,
    text: 'The lookout has no batteries, no bread and no patience left. It rains, it is dark, and the clay on that hill shines like soap. Lamps on.', cargo: 'Bread, batteries, a new kettle',
    ways: [{ name: 'The hill road', avoid: [GULLY, BOG], note: 'Direct. Slippery climb in the forest.' }, { name: 'Through the wet gully', avoid: [LOOK, BOG], note: 'By the sawmill. Only with a winch.' }],
    say: { load: 'Everything is under the tarpaulin. Watch the edges, the rain has washed them out.', done: 'I can see a lamp on the tower from here. Good night, driver.' } },
  { id: 'boards', title: 'Boards for the landing stage', from: 'sawmill', to: 'lake', pay: 130, car: 'GAZ-66 only', need: 'gaz66', time: 'dawn', sky: 'clear', kind: 'boards', load: 1400, fragile: 0.4,
    text: 'One and a half tonnes of larch boards to Deaf lake, before the ice takes the old landing stage. This is work for the Shishiga. She can change her tyre pressure while moving. Use it.', cargo: 'Larch boards, 1.4 t',
    ways: [{ name: 'Bridge and camp', avoid: [FORD], note: 'The bridge holds five tonnes. You weigh five point seven. It has held so far.' }, { name: 'Ford and camp', avoid: [BRIDGE], note: 'The truck stands taller than the water.' }],
    say: { load: 'Loaded and chained. Slowly over the bridge, please, I grew up with that bridge.', done: 'Boards are at the lake. The valley owes you a swim.' } },
];
export const jobById = Object.fromEntries(JOBS.map((j) => [j.id, j]));

// Runs one order from accepting it to the last signature.
export class Runner {
  constructor(game) { this.g = game; this.job = null; }
  get active() { return !!this.job; }
  get target() { if (!this.job) return null; const id = this.step === 'load' ? this.job.from : this.job.to; return { id, x: STOPS[id][0], z: STOPS[id][1], name: P[id].name }; }
  start(id, way, there) {
    const g = this.g, j = jobById[id]; this.cancel(true); this.job = j; this.way = way; this.step = 'load'; this.cond = 100; this.t = 0; this.wait = 0; this.warn = 0; g.sky.set(j.time, j.sky); g.S.time = j.time; g.S.sky = j.sky; g.weatherT = 600; if (j.kind === 'rescue') g.placeWreck(); if (there) g.goTo(j.kind === 'rescue' ? (way ? 'lookout' : 'sawmill') : j.from, j.to, j.ways[way].avoid); this.guide(); g.ui.job(this); g.S.job = this.pack(); g.save();
    g.say(j.kind === 'rescue' ? 'Order accepted. He is somewhere in the wet gully, look for orange paint.' : there ? `Order accepted. Stop on the mark and they will load you.` : `Order accepted. Collect it at: ${P[j.from].name}.`);
  }
  pack() { return this.job && { id: this.job.id, way: this.way, step: this.step, cond: this.cond, t: this.t }; }
  resume(o) { const j = jobById[o?.id]; if (!j) return; Object.assign(this, { job: j, way: o.way, step: o.step, cond: o.cond, t: o.t, wait: 0, warn: 0 }); if (j.kind === 'rescue') this.g.placeWreck(); if (this.step === 'go') this.g.setCargo(j); this.guide(); this.g.ui.job(this); }
  guide() { const j = this.job, t = this.target, w = j.ways[this.way]; this.g.guide.set(this.g.veh, t.x, t.z, this.step === 'load' && j.kind !== 'rescue' ? [] : w.avoid, t.name); this.plan = this.step === 'load' && j.kind !== 'rescue' ? route(...STOPS[j.from], ...STOPS[j.to], { avoid: w.avoid }) : null; } // the way after loading, shown on the map
  choose(way) { this.way = way; this.guide(); this.g.ui.job(this); }
  cancel(quiet) { if (!this.job) return; this.job = null; this.g.setCargo(null); this.g.guide.clear(); this.g.dropWreck(); this.g.S.job = null; this.g.ui.job(null); if (!quiet) this.g.say('Order cancelled. It stays on the board.'); }
  hurt(n, why) { const j = this.job; if (!j || this.step !== 'go' || j.kind === 'rescue') return; this.cond = Math.max(0, this.cond - n); if (this.warn <= 0 && n > 2) { this.warn = 9; this.g.say(why === 'water' ? 'Water is getting at the load!' : j.kind === 'person' ? 'Vera Pavlovna asks you to drive like a human being.' : 'Careful, I can hear the load from here!'); } if (this.cond <= 0 && j.kind !== 'person') { this.g.say('Nothing left worth delivering. Come back and take a new one.'); this.g.sound.bad(); const id = j.id; this.cancel(true); this.g.ui.failed(id); } }
  update(dt) {
    const j = this.job, g = this.g, v = g.veh; if (!j) return; this.warn -= dt; if (this.step === 'go') this.t += dt;
    if (j.kind === 'rescue') { const w = g.wreck; if (!w) return; const d = Math.hypot(w.pos.x - v.pos.x, w.pos.z - v.pos.z); if (this.step === 'load' && d < 24) { this.step = 'go'; this.guide(); g.say(j.say.load); g.ui.job(this); } if (this.step === 'go') { this.t += 0; if (w.free > 1.2) this.finish(); } return; }
    const t = this.target, d = Math.hypot(t.x - v.pos.x, t.z - v.pos.z), here = d < 7.5 && Math.abs(v.v) < 0.6; if (j.need && v.id !== j.need && this.step === 'load' && d < 30 && this.warn <= 0) { this.warn = 20; g.say('That load needs the GAZ-66. Change vehicles at the motor pool or in the pause menu.'); }
    if (here && (!j.need || v.id === j.need || this.step === 'go')) { this.wait += dt; g.ui.progress(this.wait / 2.6, this.step === 'load' ? (j.kind === 'person' ? 'Doctor is getting in' : 'Loading') : j.kind === 'person' ? 'Doctor is getting out' : 'Unloading'); if (this.wait > 2.6) { this.wait = 0; g.ui.progress(0); if (this.step === 'load') { this.step = 'go'; g.setCargo(j); this.guide(); g.say(j.say.load); g.sound.clunk(); g.ui.job(this); g.S.job = this.pack(); g.save(); } else this.finish(); } }
    else if (this.wait) { this.wait = 0; g.ui.progress(0); }
    if (this.step === 'go') { if (g.veh.knock > 2.4) this.hurt((g.veh.knock - 2.2) * 5 * j.fragile, 'knock'); if (j.dry && v.wade > (v.id === 'gaz66' ? 1.25 : 0.82)) this.hurt(dt * 7, 'water'); if (j.limit && this.t > j.limit && !this.late) { this.late = true; g.say('Nine minutes are gone. Go on anyway, he is still waiting.'); } }
  }
  finish() { const j = this.job, g = this.g, inTime = !j.limit || this.t <= j.limit, k = j.kind === 'rescue' ? 1 : 0.4 + (0.6 * this.cond) / 100, again = g.S.done[j.id] ? 0.5 : 1, pay = Math.round(j.pay * k * again * (j.limit ? (inTime ? 1.25 : 0.75) : 1)), best = g.S.done[j.id]; g.S.money += pay; g.S.done[j.id] = { t: Math.min(best?.t ?? 1e9, this.t), cond: Math.max(best?.cond ?? 0, Math.round(this.cond)), n: (best?.n ?? 0) + 1 }; const r = { job: j, t: this.t, cond: Math.round(this.cond), pay, way: j.ways[this.way].name, inTime, limit: j.limit }; this.cancel(true); this.late = false; g.sound.good(); g.say(j.say.done); g.save(); g.ui.report(r); }
}
