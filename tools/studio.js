// Looks at one vehicle on a plain floor: studio.html?car=gaz66. Development only, not part of the build.
import * as THREE from 'three';
import '@fontsource/pt-sans-narrow/cyrillic-700.css'; import '@fontsource/pt-sans-narrow/700.css';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { U } from '../src/world/shared.js';
import { buildCar } from '../src/cars/cars.js';
import { CARS } from '../src/cars/specs.js';
import { SIM } from '../src/sim/specs.js';
await document.fonts.load('700 40px "PT Sans Narrow"', 'УАЗ');
const q = new URLSearchParams(location.search), id = q.get('car') ?? 'gaz66', r = new THREE.WebGLRenderer({ canvas: document.getElementById('v'), antialias: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xb9c2c6); scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; const sun = new THREE.DirectionalLight(0xfff2dc, 2.6); sun.position.set(6, 9, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); scene.add(sun); const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a8f8c, roughness: 0.95 })); floor.receiveShadow = true; scene.add(floor);
const sim = SIM[id], car = buildCar(id, CARS[id], { lights: true, driver: { hat: 'cap', coat: 0x4c5238 } }, sim); scene.add(car.obj); const st = sim ?? { comY: CARS[id].phys.comY }, v = { pos: new THREE.Vector3(0, st.comY, 0), q: new THREE.Quaternion(), vel: new THREE.Vector3(), v: 8, rpm: 2000, fuel: 0.6, steerIn: 0, odo: 1234, wheels: [0, 1, 2, 3].map(() => ({ steer: 0, rot: 0, c: 0 })) }; U.uWet.value = 0.3; U.uRain.value = 0; car.mud.uMud.value.set(+(q.get('mud') ?? 0.05), +(q.get('mud') ?? 0.05), 0.5, 0);
const cam = new THREE.PerspectiveCamera(32, 1, 0.03, 100), T = new THREE.Vector3(); let shot = () => {};
const draw = () => { r.setPixelRatio(1); r.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); car.update(v, 0.1, 0, 0); shot(); r.render(scene, cam); };
const see = (az, el, d, tx = 0, ty = 1.1, tz = 0, fov = 32) => { car.driver.visible = true; cam.fov = fov; const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; shot = () => { T.set(tx, ty, tz); cam.position.set(tx + Math.cos(a) * Math.cos(e) * d, ty + Math.sin(e) * d, tz + Math.sin(a) * Math.cos(e) * d); cam.lookAt(T); }; draw(); };
const inside = (yaw = 0, pitch = -8, fov = 72) => { car.driver.visible = false; cam.fov = fov; shot = () => { cam.position.copy(car.eye).add(v.pos); cam.rotation.set((pitch * Math.PI) / 180, -Math.PI / 2 - (yaw * Math.PI) / 180, 0, 'YXZ'); }; draw(); };
window.S = { see, inside, car, v, draw, U, THREE, scene, r, cam }; see(35, 14, 13); addEventListener('resize', draw); for (let i = 1; i < 5; i++) setTimeout(draw, i * 400);
