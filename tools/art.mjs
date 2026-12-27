// Takes the pictures that phones use: the home-screen icons, three small photographs of the vehicles, and public/shots for the install window and link previews.
// Start the dev server first (npm run dev), then: node tools/art.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './phone.mjs';
const out = new URL('../public/phone/', import.meta.url), save = (n, url) => fs.writeFileSync(new URL(n, out), Buffer.from(url.split(',')[1], 'base64')); fs.mkdirSync(out, { recursive: true });
const T = await launch({ size: 'desktop', url: 'http://localhost:5200/?phone=0', touch: false });
try {
  await T.go(); for (const id of ['uaz', 'niva', 'gaz66']) save(id + '.jpg', await T.js(`G.portrait('${id}')`));
  // The icon: a sheet of map paper with a red route over a brown one, as in the browser tab.
  for (const [name, size, pad, round] of [['icon-180.png', 180, 0, 0], ['icon-192.png', 192, 0, 0.19], ['icon-512.png', 512, 0, 0.19], ['icon-mask.png', 512, 0.13, 0]]) save(name, await T.js(`const c=document.createElement('canvas'); c.width=c.height=${size}; const g=c.getContext('2d'); g.fillStyle='#efe6cf'; g.beginPath(); g.roundRect(0,0,${size},${size},${size * round}); g.fill(); g.clip(); const s=${size}*(1-2*${pad})/32; g.translate(${size * pad},${size * pad}); g.scale(s,s); g.lineCap='round'; g.strokeStyle='rgba(158,98,48,.28)'; g.lineWidth=.5; for(let i=0;i<4;i++) g.stroke(new Path2D('M-6 '+(4+i*3.2)+'c8-6 14 4 22-3s12-6 24-3')); g.strokeStyle='#6b4a2c'; g.lineWidth=2.2; g.stroke(new Path2D('M3 27c5-7 9 3 14-4s7-6 12-5')); g.strokeStyle='#e2502f'; g.lineWidth=3.6; g.stroke(new Path2D('M3 20c5-7 9 3 14-4s7-6 12-5')); return c.toDataURL('image/png');`));
  console.log(fs.readdirSync(out).map((f) => f + ' ' + Math.round(fs.statSync(new URL(f, out)).size / 1024) + ' KB').join(', '));
  const shots = new URL('../public/shots/', import.meta.url), name = (n) => fileURLToPath(new URL(n, shots)); fs.mkdirSync(shots, { recursive: true });
  await T.size([1200, 630, 1]); await T.js(`document.head.append(Object.assign(document.createElement('style'), { textContent: '.title .menu, .title .foot, .title .get { display: none }' })); return 1`); await T.wait(1500); await T.shot(name('share.jpg'), 82);
  const drive = async (P, file) => { await P.js(`G.menus.close(); G.play(true); return 1`); await P.wait(1500); await P.js(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' })); return 1`); await P.wait(5200); await P.shot(name(file), 80); };
  await T.size([1280, 720, 1]); await drive(T, 'computer.jpg');
  const P = await launch({ size: [854, 427, 1.4988] }); try { await P.go(); await drive(P, 'phone.jpg'); } finally { await P.close(); } console.log(fs.readdirSync(shots).join(', '));
} finally { await T.close(); } process.exit(0);
