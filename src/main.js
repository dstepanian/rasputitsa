import * as THREE from 'three';
import '@fontsource/pt-sans-narrow/latin-400.css'; import '@fontsource/pt-sans-narrow/latin-700.css'; import '@fontsource/pt-sans-narrow/cyrillic-400.css'; import '@fontsource/pt-sans-narrow/cyrillic-700.css';
import '@fontsource/pt-sans/latin-400.css'; import '@fontsource/pt-sans/cyrillic-400.css'; import '@fontsource/pt-mono/latin-400.css'; import '@fontsource/pt-mono/cyrillic-400.css';
import './ui/style.css';
import { U } from './world/shared.js';
import { Terrain } from './world/terrain.js';
import { workOut } from './world/land.js';
import { bakeGround, bakeRipples } from './world/bake.js';
import { Ground } from './world/ground.js';
import { Sky } from './world/sky.js';
import { Water } from './world/water.js';
import { Forest } from './world/trees.js';
import { Plants } from './world/plants.js';
import { plantTextures } from './world/plantTex.js';
import { Props } from './world/props.js';
import { PLACES, ROADS, route } from './world/map.js';
import { World } from './sim/world.js';
import { SIM } from './sim/specs.js';
import { Vehicle } from './sim/vehicle.js';
import { Winch } from './sim/winch.js';
import { Rain } from './fx/rain.js';
import { Stones } from './world/stones.js';
import { Dust } from './fx/dust.js';
import { Particles } from './fx/particles.js';
import { Effects } from './fx/effects.js';
import { Lamps } from './fx/lights.js';
import { Post } from './fx/post.js';
import { PhonePost } from './fx/post-phone.js';
import { PHONE } from './game/device.js';
import { keep } from './game/install.js';
import { PhoneQuality } from './game/pace.js';
import { lighten, ready } from './cars/lite.js';
import { buildCar } from './cars/cars.js';
import { CARS } from './cars/specs.js';
import { Input } from './game/input.js';
import { Rig, VIEW_NAMES } from './game/camera.js';
import { Sound } from './game/audio.js';
import { Mirror } from './game/mirror.js';
import { Quality } from './game/quality.js';
import { Guide } from './game/route.js';
import { Runner, STOPS } from './game/missions.js';
import { putCargo } from './game/cargo.js';
import { Wreck } from './game/wreck.js';
import { portrait } from './game/portrait.js';
import { load, store } from './game/save.js';
import { Hud, el } from './ui/hud.js';
import { Menus } from './ui/menus.js';
import { Touch } from './ui/touch.js';
import { Pad } from './ui/pad.js';
import { paintMap } from './ui/map.js';
import { clamp, smooth } from './util.js';

const view = document.getElementById('view'), ui = document.getElementById('ui'), S = load(), ERA = { lights: true, driver: { hat: 'cap', coat: 0x4c5238 }, dust: 0x5a4630 };
const boot = el('<div class="boot"><h1>Rasputitsa</h1><div class="bar"><i></i></div><p>Laying out the valley</p></div>'), curtain = el('<div class="fade"></div>'); ui.append(curtain, boot);
const step = async (p, s) => { boot.querySelector('i').style.width = `${Math.round(p * 100)}%`; if (s) boot.querySelector('p').textContent = s; await new Promise((r) => setTimeout(r, 0)); };
// A phone may take the graphics chip away, mostly while another app is open. Save, load again, and start lighter if it keeps happening.
const lost = () => { if (window.G0?.playing) window.G0.save(); let n = 1; try { n = +(sessionStorage.getItem('lost') ?? 0) + 1; sessionStorage.setItem('lost', n); } catch { /* private window */ } if (n > 3) { ui.append(boot); boot.classList.remove('off'); fail('The picture was lost', 'The phone keeps taking the graphics chip away from the game. Your progress is saved. Close other apps and open the page again.'); return; } const go = () => location.reload(); if (document.hidden) document.addEventListener('visibilitychange', go, { once: true }); else go(); };
const fail = (h, t) => { boot.innerHTML = `<h1>${h}</h1><p style="max-width:34em">${t}</p>`; };

async function start() {
  const early = PHONE ? workOut((p) => { land = p; }) : null; let land = 0; if (PHONE) await ready; // phones: a second core works out the land while this one builds the cars
  await step(0.02); await Promise.all(['700 40px "PT Sans Narrow"', '400 40px "PT Sans Narrow"', '400 20px "PT Sans"'].flatMap((f) => [document.fonts.load(f, 'Kedrovka'), document.fonts.load(f, 'Кедровка')])).catch(() => {});
  let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: view, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch { fail('No 3D here', 'This game needs WebGL 2. Turn on hardware acceleration in the browser settings, or try another browser.'); return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PHONE ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false; view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (PHONE) lost(); else location.reload(); });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.12, 1600), make = (id, still) => (PHONE ? lighten(buildCar(id, CARS[id], still ? { ...ERA, still } : ERA, still ? undefined : SIM[id]), still) : buildCar(id, CARS[id], ERA, still ? undefined : SIM[id]));
  let sky, tex, got = null; const built = {}, clouds = () => { sky = new Sky(scene, renderer); tex = plantTextures(); };
  if (PHONE) { await step(0.08, 'Rolling out the cars'); const mine = CARS[S.car] && SIM[S.car] ? S.car : 'uaz'; for (const [i, [id, still]] of [[mine], ['volga', true], ['pobeda', true]].entries()) { built[id] = make(id, still); await step(0.16 + i * 0.08); } clouds(); while (!(got = await Promise.race([early, new Promise((r) => setTimeout(r, 80, 0))])) && got !== null) await step(0.34 + land * 0.18, 'Laying out the valley'); }
  const terrain = new Terrain(got); if (!terrain.done) await terrain.build((p) => step(0.05 + p * 0.4)); if (!sky) { await step(0.47, 'Hanging the clouds'); clouds(); } await step(0.55, 'Planting the forest'); const forest = new Forest(scene, terrain, tex, renderer); await step(0.66, 'Building the village'); const world = new World(terrain, forest), props = new Props(scene, terrain, world, forest);
  await step(0.76, 'Mixing the mud'); terrain.bakeCanopy(); terrain.textures(); U.tH.value = terrain.tH; U.tN.value = terrain.tN; U.tS.value = terrain.tS; U.tD.value = terrain.tD; const baked = bakeGround(renderer, PHONE ? 512 : 1024); U.tA.value = baked.albedo; U.tNr.value = baked.normal; const ground = new Ground(scene, terrain); if (PHONE) ground.paintFar(renderer); const water = new Water(scene, terrain, bakeRipples(renderer)), plants = new Plants(scene, tex, terrain), rain = new Rain(scene), parts = new Particles(scene, (x, z) => Math.max(terrain.height(x, z), terrain.water(x, z))), dust = new Dust(scene, renderer, terrain), stones = new Stones(scene, terrain);
  await step(0.84, 'Printing the map'); const sheet = paintMap(terrain); await step(0.9, 'Warming up the engine'); const post = PHONE ? new PhonePost(renderer) : new Post(renderer), effects = new Effects(parts, water, terrain, dust), lamps = new Lamps(scene), rig = new Rig(camera, terrain, world), sound = new Sound(), mirror = new Mirror(), winch = new Winch(scene, world), guide = new Guide(); winch.anchors = props.anchors;

  const G = { renderer, scene, camera, terrain, sky, forest, ground, water, plants, rain, parts, dust, stones, world, props, post, effects, lamps, rig, sound, mirror, winch, guide, sheet, S, U, THREE, focus: new THREE.Vector3(), fwd: new THREE.Vector3(1, 0, 0), playing: false, aim: null, aimT: 0, flipped: 0, weatherT: 240, frames: 0, time: 0, STOPS };
  if (import.meta.env.DEV) window.G = G; if (PHONE) window.G0 = { get playing() { return G.playing; }, save: () => G.save(), back: () => { const m = G.menus, k = m?.open; if (!m || k === 'title' || (!k && !G.playing)) return false; if (k === 'ask' || k === 'report') m.node.querySelector('[data-n],[data-x]')?.click(); else act('pause'); return true; } }; // back: the Back button of the Android app; false lets it close
  G.act = (a) => act(a); G.input = new Input(view, (a) => act(a)); G.quality = new (PHONE ? PhoneQuality : Quality)({ post, plants, forest, sky, ground, effects, lamps, camera, rain }, S.set); G.runner = new Runner(G); const hud = (G.hud = new Hud(ui, G)), menus = (G.menus = new Menus(ui, G)); if (PHONE) G.pad = new Pad(ui, G); else new Touch(ui, G); ui.append(curtain, boot); addEventListener('resize', () => { G.quality.resize(); menus.mapDraw?.(); });
  G.ui = { job: (r) => hud.job(r), progress: (k, t) => hud.progress(k, t), report: (r) => setTimeout(() => menus.report(r), 1500), failed: (id) => menus.failed(id) }; G.say = (t, w) => hud.say(t, w); G.portrait = (id) => (PHONE ? `./phone/${id}.jpg` : portrait(G, id, ERA)); /* phones show ready photographs, taken by tools/art.mjs */

  // --- Vehicles ---
  const garage = {}; for (const id in built) if (SIM[id]) garage[id] = built[id]; G.useCar = (id, at) => {
    const old = G.veh; if (old) { S.fuel[old.id] = old.fuel; winch.release(old); scene.remove(G.car.obj); putCargo(G.car, old.id, null); } const car = (garage[id] ??= make(id)), v = new Vehicle(CARS[id], SIM[id], world); v.id = id; G.car = car; G.veh = v; winch.car = car; scene.add(car.obj); car.obj.traverse((o) => { if (o.isMesh && o.userData.noShadow) o.castShadow = false; }); S.car = id; v.fuel = S.fuel[id] ?? 1; sound.voice(id);
    const p = at ?? (old ? { x: old.pos.x, z: old.pos.z, yaw: Math.atan2(-G.fwd.z, G.fwd.x), y: world.onDeck(old.pos.x, old.pos.z) ? world.bridge.y : null } : { x: -6, z: 112, yaw: 2.83 }); if (old && !at) { const q = clearSpot(p.x, p.z, id === 'gaz66' ? 3.4 : 2.4); if (q) { p.x = q.x; p.z = q.z; p.yaw = q.yaw; p.y = q.y; } } place(p); G.fit(); if (G.runner.active && G.runner.step === 'go') G.setCargo(G.runner.job);
  };
  const place = (p) => { const v = G.veh; v.reset(p.x, p.z, p.yaw, p.y ?? null); v.knock = 0; G.fwd.set(1, 0, 0).applyQuaternion(v.q); rig.base = p.yaw; rig.yaw = 0; rig.fresh = true; trail.length = 0; G.flipped = 0; G.aimT = 0; G.aim = null; };
  G.fit = () => { const v = G.veh, s = S.set; v.upgrades = { ...S.up }; G.car.kit.snorkel.visible = !!S.up.snorkel; G.car.kit.fog.visible = !!S.up.fog; v.auto = s.autoGear; rig.sens = s.sens; };
  G.setCargo = (j) => { G.cargo = j; G.veh.load = j ? j.load ?? 0 : 0; putCargo(G.car, G.veh.id, j ? j.kind : null); };
  G.placeWreck = () => { G.wreck ??= new Wreck(scene, world); }; G.dropWreck = () => { if (G.veh?.rope?.body) winch.release(G.veh); G.wreck?.dispose(); G.wreck = null; };

  // --- Getting out of trouble ---
  const trail = []; G.trail = trail;
  const isClear = (x, z, r) => { if (world.onDeck(x, z, 1)) return true; if (terrain.water(x, z) > terrain.height(x, z) + 0.12 || terrain.mud(x, z) > 0.2) return false; world.near(x, z, r + 4); return !world.circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r) && !world.boxes.some((b) => { const c = Math.cos(b.yaw), n = -Math.sin(b.yaw), dx = x - b.x, dz = z - b.z, lx = Math.abs(dx * c + dz * n) - b.hx, lz = Math.abs(-dx * n + dz * c) - b.hz; return Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) < r; }); };
  // Nearest dry, free piece of road, facing the way the driver wants to go.
  function clearSpot(x, z, r = 2.4) { const list = []; ROADS.forEach((R, ri) => { for (let i = 6; i < R.pts.length - 6; i += 6) { const d = Math.hypot(R.pts[i][0] - x, R.pts[i][1] - z); if (d < 260) list.push([d, ri, i]); } }); list.sort((a, b) => a[0] - b[0]); for (const [, ri, i] of list) { const [px, pz] = ROADS[ri].pts[i]; if (!isClear(px, pz, r)) continue; const a = ROADS[ri].pts[i - 5], b = ROADS[ri].pts[i + 5]; let yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), w = guide.way, tx = G.fwd.x, tz = G.fwd.z; if (w) { const q = w.pts[Math.min(w.pts.length - 1, guide.i + 8)]; tx = q[0] - px; tz = q[1] - pz; } if (Math.cos(yaw) * tx - Math.sin(yaw) * tz < 0) yaw += Math.PI; return { x: px, z: pz, yaw, y: world.onDeck(px, pz) ? world.bridge.y : null }; } return null; }
  let busy = false; G.fade = (f) => { if (busy) return; busy = true; curtain.classList.add('on'); setTimeout(() => { f(); setTimeout(() => { curtain.classList.remove('on'); busy = false; }, 120); }, 430); };
  G.goTo = (id, to, avoid = []) => { const [x, z] = STOPS[id], w = to && route(x, z, ...STOPS[to], { avoid }), p = w && (w.pts.find((q) => Math.hypot(q[0] - x, q[1] - z) > 9) ?? w.pts[w.pts.length - 1]); place({ x, z, yaw: p ? Math.atan2(-(p[1] - z), p[0] - x) : 0 }); // nose towards the way out
    G.veh.fuel = Math.max(G.veh.fuel, 0.9); };
  const recover = () => G.fade(() => { winch.release(G.veh); const p = clearSpot(G.veh.pos.x, G.veh.pos.z); if (!p) return; place(p); G.runner.hurt(8, 'knock'); G.say('Hauled back to the road. The engine is dry again.'); G.save(); });
  const backtrack = () => { const v = G.veh; let k = trail.length - 1, d = 0, x = v.pos.x, z = v.pos.z; while (k >= 0) { d += Math.hypot(trail[k].x - x, trail[k].z - z); x = trail[k].x; z = trail[k].z; if (d > 20 && Math.hypot(x - v.pos.x, z - v.pos.z) > 8 && isClear(x, z, 1.4)) break; k--; } if (k < 0) { recover(); return; } const p = trail[k]; G.fade(() => { winch.release(v); const keep = trail.slice(0, k); place(p); trail.push(...keep); G.runner.hurt(3, 'knock'); }); };

  // --- Buttons ---
  const LOCKS = { uaz: [[0, 0, 0], [0, 0, 1], [1, 0, 1]], niva: [[0, 0, 0], [0, 1, 0]], gaz66: [[0, 0, 0]] };
  function act(a) {
    const v = G.veh; if (a === 'pause') { if (menus.open === 'title' || menus.open === 'ask') return; if (menus.open) menus.leave(); else if (G.playing) menus.pause(); return; } if (a === 'map') { if (menus.open === 'map') menus.close(); else if (G.playing && !menus.open) { menus.map(); S.hints.map = 1; } return; } if (a === 'jobs') { if (menus.open === 'sheet' && G.playing) menus.leave(); else if (G.playing && !menus.open) { S.hints.job = 1; menus.tab = 'orders'; menus.pause(); } return; } if (menus.open || !G.playing) return;
    if (a === 'camera') { rig.next(); S.view = rig.view; hud.say(VIEW_NAMES[rig.view], 'Camera'); hud.radioT = Math.min(hud.radioT, 0.1); sound.click(); }
    else if (a === 'lights') { lamps.want = !lamps.want; sound.click(); } else if (a === 'mode') { const m = v.sim.modes, n = m[(m.indexOf(v.mode) + 1) % m.length]; if ((n === '4L' || v.mode === '4L') && Math.abs(v.v) > 5) { G.say('Slow down first, low range does not like to be hurried.'); return; } v.mode = n; v.locked = false; v.shift = 0.3; S.hints.mode = 1; sound.clunk(); }
    else if (a === 'locks') { const L = LOCKS[v.id]; if (L.length < 2) { G.say('The Shishiga locks her axles by herself.'); return; } const c = L.findIndex((q) => !!q[0] === v.lockF && !!q[1] === v.lockC && !!q[2] === v.lockR), n = L[(c + 1) % L.length]; [v.lockF, v.lockC, v.lockR] = n.map(Boolean); S.hints.mode = 1; sound.clunk(); }
    else if (a === 'winch') { if (v.rope) { winch.release(v); sound.clunk(); G.aim = null; G.aimT = 0; return; } if (!G.aim) { G.aimT = 9; G.aim = winch.scan(v); if (!G.aim) G.say('Nothing to hook to within twenty-five metres. Turn the bonnet towards a tree.'); return; } if (winch.attach(v)) { G.aim = null; G.aimT = 0; sound.clunk(); } }
    else if (a === 'nextTree') { if (!v.rope) { G.aimT = 9; winch.scan(v); winch.next(); G.aim = winch.list[winch.pick] ?? null; sound.click(); } } else if (a === 'recover') recover(); else if (a === 'backtrack') backtrack(); else if (a === 'photo') ui.classList.toggle('photo');
    else if ((a === 'gearUp' || a === 'gearDown') && !v.auto) { const n = clamp(v.gear + (a === 'gearUp' ? 1 : -1), -1, v.sim.gears.length), g = n === 0 ? (a === 'gearUp' ? 1 : -1) : n; if (g < 0 && v.v > 1.5) return; v.gear = g; v.shift = 0.22; v.locked = false; sound.click(); }
  }

  // --- Weather, saving, starting ---
  G.autoLamps = () => { lamps.want = sky.goal().dark > 0.5; }; { const set = sky.set.bind(sky); sky.set = (t, s, now) => { const d = sky.goal().dark; set(t, s, now); if (sky.goal().dark !== d) G.autoLamps(); }; }
  G.save = () => { const v = G.veh; S.fuel[v.id] = v.fuel; S.dirt = effects.dirt; S.pos = { x: v.pos.x, z: v.pos.z, yaw: Math.atan2(-G.fwd.z, G.fwd.x), air: v.air, mode: v.mode, y: world.onDeck(v.pos.x, v.pos.z) ? world.bridge.y : null }; S.job = G.runner.pack(); S.route = guide.goal && !G.runner.active ? guide.goal : null; return store(S); };
  G.play = (quiet) => { const first = !S.met; if (!G.playing) G.pad?.begin(); G.playing = true; G.pad?.show(true); S.met = true; rig.fresh = true; rig.yaw = 0; rig.pitch = 0.2; hud.show(true); sound.start(); if (first && !quiet) { sound.crank(); G.say('Kedrovka motor pool to the new driver. Can you hear me? Good.'); G.say('Take the car round the village, get a feel for her. When you want work, ' + (PHONE ? 'tap the three lines at the top left' : 'press J') + ' and I will read you the orders.'); G.say('If you sink, stop digging. Lower the tyres, or put the winch on a tree.'); } G.save(); };
  G.restart = () => { G.runner.cancel(true); guide.clear(); G.playing = false; hud.show(false); effects.dirt = 0.12; begin(); };
  const begin = () => { sky.set(S.time, S.sky, true); G.autoLamps(); const p = S.pos, id = CARS[S.car] && SIM[S.car] ? S.car : 'uaz'; if (G.veh) { scene.remove(G.car.obj); G.veh = null; } G.useCar(id, p && Math.abs(p.x) < 505 && Math.abs(p.z) < 505 ? p : { x: -6, z: 112, yaw: 2.83 }); if (p) { G.veh.air = p.air ?? 1; if (SIM[id].modes.includes(p.mode)) G.veh.mode = p.mode; } effects.dirt = S.dirt; effects.wheelDirt = S.dirt + 0.1; rig.view = VIEW_NAMES[S.view] ? S.view : 'chase'; if (S.job) G.runner.resume(S.job); else if (S.route) guide.set(G.veh, S.route.x, S.route.z, S.route.avoid ?? [], S.route.name); };

  // Phones: let the graphics chip prepare all surfaces side by side.
  const prepare = () => { renderer.setRenderTarget(post.rt); return Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 15000))]).catch(() => {}); };

  // Behind the title: the surfaces of the cabin, so that changing to the driver's view does not stop the picture.
  const prepareCabin = () => { const list = [], had = new Set(); G.car.detail(true); G.car.obj.traverse((m) => { if (!m.isMesh || had.has(m.material)) return; had.add(m.material); list.push(m.clone(false)); }); G.car.detail(false); const next = () => { const m = list.pop(); if (!m) return; const rt = renderer.getRenderTarget(); renderer.setRenderTarget(post.rt); try { renderer.compile(m, camera, scene); } catch { /* it will be prepared when first seen */ } renderer.setRenderTarget(rt); setTimeout(next, 120); }; setTimeout(next, 1500); };

  // Cars that live in the village.
  const parked = []; for (const [id, x, z, yaw] of [['volga', 14.5, 113, 2.2], ['pobeda', -39, 139, 0.6]]) { const c = built[id] ?? make(id, true), n = new THREE.Vector3(), X = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), Z = new THREE.Vector3(), q = new THREE.Quaternion(); terrain.normal(x, z, n); X.addScaledVector(n, -n.dot(X)).normalize(); Z.crossVectors(X, n); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, n, Z)); c.driver.visible = false; c.mud.uMud.value.set(0.25, 0.4, 0.8, 0); c.update({ pos: new THREE.Vector3(x, terrain.height(x, z), z).addScaledVector(n, CARS[id].phys.comY - 0.02), q, vel: new THREE.Vector3(), v: 0, rpm: 0, fuel: 0.5, steerIn: 0, wheels: [0, 1, 2, 3].map(() => ({ steer: 0, rot: 0, c: 0 })) }, 0.1, 0, 0); scene.add(c.obj); world.box(x, z, yaw, 2.2, 0.85, -99, 999); forest.clear(x, z, 4); parked.push({ c, x, z }); await step(0.94); }
  begin(); hud.show(false); setTimeout(() => sound.fetch(), 400);

  // Phones: has the camera moved enough for new lists of trees and plants? They are made for a slightly wider picture than the one drawn.
  const wide = camera.clone(), seen = { p: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3(), t: new THREE.Vector3(), fov: 0, level: -1, sun: new THREE.Vector3() };
  const moved = () => { camera.getWorldDirection(seen.t); const q = G.quality.level, sun = U.uSunDir.value; if (forest.by === wide && forest.fresh && seen.level === q && seen.p.distanceToSquared(camera.position) < 0.36 && seen.d.dot(seen.t) > 0.9992 && Math.abs(seen.fov - camera.fov) < 0.5 && seen.sun.distanceToSquared(sun) < 1e-4) return false; seen.p.copy(camera.position); seen.d.copy(seen.t); seen.fov = camera.fov; seen.level = q; seen.sun.copy(sun); wide.position.copy(camera.position); wide.quaternion.copy(camera.quaternion); wide.fov = camera.fov + 7; wide.aspect = camera.aspect; wide.near = camera.near; wide.far = camera.far; wide.updateProjectionMatrix(); wide.updateMatrixWorld(); return true; };

  // --- One frame ---
  let saveT = 0, slow = 0, lastKnock = 0, aimClock = 0;
  G.tick = (dt, draw = true, forced = null) => {
    const v = G.veh, car = G.car, paused = menus.pauses || G.hold, live = G.playing && !paused, inp = forced ?? G.input.read(); G.time += dt; if (!paused) U.uTime.value += dt;
    if (!paused) {
      if (live) {
        // Tyre pressure
        G.airBusy = false; if (inp.air) { if (v.sim.air === 'move' || Math.abs(v.v) < 0.7) { const a = clamp(v.air + inp.air * dt * (v.sim.air === 'move' ? 0.09 : 0.15), v.id === 'gaz66' ? 0.25 : 0.4, 1); G.airBusy = a !== v.air; v.air = a; S.hints.mode = 1; } else if (!G.airNag || G.time - G.airNag > 8) { G.airNag = G.time; G.say('Stop the car to change the tyre pressure.'); } }
        const R = v.rope; if (R) { R.pull = inp.pull; R.slack = inp.slack; } if (Math.abs(inp.drive) > 0.2 && Math.abs(v.v) > 3) S.hints.drive = 1;
        const near = ['village', 'sawmill'].some((p) => Math.hypot(STOPS[p][0] - v.pos.x, STOPS[p][1] - v.pos.z) < 16); G.refuel = near && v.fuel < 0.985 && Math.abs(v.v) < 0.4 && !G.runner.wait; if (G.refuel) v.fuel = Math.min(1, v.fuel + dt * 0.12);
      }
      const o0 = v.dist; v.update(Math.min(dt, 0.05), live ? inp : IDLE); G.fwd.set(1, 0, 0).applyQuaternion(v.q); S.odo[v.id] += live ? v.dist - o0 : 0; v.odo = S.odo[v.id] / 1000;
      if (v.knock > 1.1 && G.time - lastKnock > 0.16) { lastKnock = G.time; const p = clamp((v.knock - 0.8) / 7, 0.05, 1); sound.thud(p); if (S.set.shake) rig.shake = Math.max(rig.shake, p * 1.2); if (v.knock > 2.5) effects.thud(v, p); }
      effects.update(v, car, dt); G.wreck?.update(dt); if (live) {
        G.runner.update(dt); guide.update(v, dt); const upY = 1 - 2 * (v.q.x * v.q.x + v.q.z * v.q.z); G.flipped = upY < 0.4 ? G.flipped + dt : 0; if (upY > 0.8 && !v.rope && v.stuck < 0.3) { const t = trail[trail.length - 1]; if (!t || Math.hypot(t.x - v.pos.x, t.z - v.pos.z) > 1.5) { trail.push({ x: v.pos.x, z: v.pos.z, yaw: Math.atan2(-G.fwd.z, G.fwd.x), y: world.onDeck(v.pos.x, v.pos.z) ? world.bridge.y : null }); if (trail.length > 160) trail.shift(); } }
        // Winch target
        winch.targets = G.wreck && G.runner.step === 'go' ? [G.wreck] : []; G.aimT = Math.max(0, G.aimT - dt); if ((aimClock -= dt) < 0) { aimClock = 0.2; const close = winch.targets.length && !v.rope && Math.hypot(G.wreck.pos.x - v.pos.x, G.wreck.pos.z - v.pos.z) < 24 && Math.abs(v.v) < 2; G.aim = !v.rope && (G.aimT > 0 || v.stuck > 1 || close) ? winch.scan(v) : null; }
        for (const p of PLACES) if (!S.found.includes(p.id) && Math.hypot(p.x - v.pos.x, p.z - v.pos.z) < p.find) { S.found.push(p.id); S.money += 5; hud.toast(`${p.ru}, place ${S.found.length} of ${PLACES.length}`, p.name, p.text, 6); sound.found(); G.save(); }
        if (S.set.autoWeather && !G.runner.active && (G.weatherT -= dt) < 0) { G.weatherT = 200 + Math.random() * 200; const o = ['clear', 'overcast', 'rain', 'clear', 'mist', 'rain'].filter((q) => q !== S.sky); S.sky = o[Math.floor(Math.random() * o.length)]; sky.set(S.time, S.sky); }
        if ((saveT += dt) > 5) { saveT = 0; G.save(); }
      }
    }
    const inside = rig.view === 'driver' && G.playing && menus.open !== 'title'; car.driver.visible = !inside; car.detail?.(rig.view !== 'chase' && G.playing); rig.update(v, car, dt, G.input.look, !G.playing); if (car.arms) { const e = camera.matrixWorld.elements; car.arms(rig.view !== 'chase' || -(e[8] * G.fwd.x + e[10] * G.fwd.z) < 0.75); } /* from right behind, the arms on the wheel are hidden by the driver */ const f = G.focus.copy(v.pos); U.uFocus.value.copy(f); sky.update(dt, f); terrain.wet = 0.68 + 0.24 * smooth(0, 0.7, U.uWet.value) + 0.08 * U.uWet.value; /* a dry day makes the roads a little firmer */ lamps.update(v, car, dt, v.brake ?? 0, inside, rain, sky.cur.dark); car.update(v, dt, lamps.on, v.brake ?? 0); winch.update(v); rain.u.uIn.value = inside ? 1 : 0; rain.u.uCol.value.copy(U.uFogA.value).multiplyScalar(1.5); rain.u.uVel.value.copy(v.vel); if (!paused) { parts.update(dt); dust.update(dt, camera); props.update(dt, f, parts, sky.cur.dark, G.time); } marker(); for (const p of parked) p.c.obj.visible = Math.hypot(p.x - f.x, p.z - f.z) < 170;
    sound.update(dt, { v, live, inside, rain: U.uRain.value, river: terrain.river(v.pos.x, v.pos.z), wind: U.uWind.value, splash: effects.splash ?? 0, churn: effects.churn ?? 0, hiss: G.airBusy, winch: !!(v.rope && (v.rope.pull || v.rope.slack)), tension: v.rope ? v.rope.tension / v.sim.winch : 0, horn: live && inp.horn, hand: inp.hand, birds: sky.time === 'night' ? 0 : 1 - U.uRain.value });
    if (draw && menus.open !== 'map') { G.frames++; renderer.info.reset(); terrain.sync(renderer, f.x, f.z, PHONE ? 1 : 2); mirror.render(G, inside, G.quality.levels[G.quality.level].mirror); ground.update(camera, f); stones.update(f); if (!PHONE) forest.update(camera, f); else if (moved()) { forest.update(wide, f); plants.update(wide, f); } post.render(scene, camera, sky); }
    if (G.playing) { slow += dt; const s = slow > 0.09; if (s) slow = 0; if (!paused) hud.update(dt, s); if (PHONE && s) G.pad.update(); }
  };
  const IDLE = { drive: 0, steer: 0, hand: true };

  // Ring on the ground where the order wants the car to stop.
  const ringN = 48, ringG = new THREE.BufferGeometry(); { const ix = []; for (let i = 0; i < ringN; i++) { const a = i * 2, b = ((i + 1) % ringN) * 2; ix.push(a, a + 1, b, b, a + 1, b + 1); } ringG.setIndex(ix); ringG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ringN * 6), 3)); } const ring = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: 0xff4a24, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true })); ring.frustumCulled = false; ring.renderOrder = 3; ring.visible = false; scene.add(ring); let ringAt = '';
  const flag = new THREE.Group(); { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.4, 8).translate(0, 1.7, 0), new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 0.7 })), cl = new THREE.PlaneGeometry(1.1, 0.7, 10, 4).translate(0.58, 3, 0), m = new THREE.MeshStandardMaterial({ color: 0xd23c1e, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x501004, emissiveIntensity: 0.5 }); const c = new THREE.Mesh(cl, m); c.userData.base = cl.attributes.position.array.slice(); pole.castShadow = c.castShadow = true; flag.add(pole, c); flag.userData.cloth = c; flag.visible = false; scene.add(flag); }
  function marker() { const t = G.playing && G.runner.job && G.runner.job.kind !== 'rescue' ? G.runner.target : null; ring.visible = flag.visible = !!t; if (!t) return; if (ringAt !== t.id) { ringAt = t.id; const p = ringG.attributes.position; for (let i = 0; i < ringN; i++) { const a = (i / ringN) * 6.2832; [5.3, 5.52].forEach((r, k) => { const x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r; p.setXYZ(i * 2 + k, x, terrain.height(x, z) + 0.06, z); }); } p.needsUpdate = true; flag.position.set(t.x + 5.4, terrain.height(t.x + 5.4, t.z), t.z); } ring.material.color.setScalar(1).setHex(0xff4a24).multiplyScalar(sky.cur.dark > 0.9 ? 0.5 : 1.1 + 0.3 * Math.sin(G.time * 3)); const c = flag.userData.cloth, p = c.geometry.attributes.position, b = c.userData.base; for (let i = 0; i < p.count; i++) { const x = b[i * 3]; p.setZ(i, Math.sin(x * 5 - G.time * 5) * 0.09 * x * (0.4 + U.uWind.value)); } p.needsUpdate = true; }

  await step(0.97, 'Warming up the engine'); if (PHONE) { G.tick(0.016, false); await prepare(); const gl = renderer.getContext(), p = new Uint8Array(4), pics = (n) => { const t = performance.now(); for (let i = 0; i < n; i++) G.tick(0.001); const c = performance.now() - t; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); return [c / n, (performance.now() - t) / n]; }; G.quality.measure(pics); } G.tick(0.016); await step(1); for (let i = 0; i < 3; i++) G.tick(0.016);
  menus.title(); if (PHONE) prepareCabin(); boot.classList.add('off'); setTimeout(() => boot.remove(), 900); keep();
  // Development only: run the game by hand, n frames of 1/60 s, drawing the last one.
  if (import.meta.env.DEV) G.step = (n = 60, inp = null, draw = true) => { G.manual = true; for (let i = 0; i < n; i++) G.tick(1 / 60, draw && i === n - 1, inp && { drive: 0, steer: 0, hand: false, analog: false, pull: false, slack: false, air: 0, horn: false, ...inp }); };
  let last = performance.now(); const loop = (now) => { const real = (now - last) / 1000; last = now; G.quality.tick(real, menus.open === 'map'); if (!G.manual) G.tick(clamp(real, 0.001, 0.1)); requestAnimationFrame(loop); }; if (PHONE) { const beat = (now) => { requestAnimationFrame(beat); const idle = !!menus.pauses || !!G.hold; if (!G.quality.due(now, idle)) return; const real = (now - last) / 1000; last = now; G.quality.tick(real, idle || !G.playing); if (!G.manual) { const t = performance.now(); G.tick(clamp(real, 0.001, 0.1)); G.quality.work += (performance.now() - t - G.quality.work) * 0.03; } }; requestAnimationFrame(beat); } else requestAnimationFrame(loop);
  addEventListener('pagehide', () => { if (G.playing) G.save(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.playing) G.save(); if (PHONE && G.playing && !menus.open) menus.pause(); sound.ctx?.suspend(); } else sound.ctx?.resume(); });
}
start().catch((e) => { console.error(e); fail('Something broke', 'The game could not start. Reload the page. If it happens again, send the text in the browser console to the author.'); });
