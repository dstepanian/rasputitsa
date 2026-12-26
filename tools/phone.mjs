// Development only: drives the game in a separate, invisible Chrome that pretends to be a phone.
// Real touch events with several fingers, a chosen screen size, and a slowed-down processor.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EXE = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const SIZES = { small: [667, 375, 2], iphone: [844, 390, 3], android: [915, 412, 2.625], tablet: [1024, 768, 2], upright: [390, 844, 3], desktop: [1280, 800, 1] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function launch({ size = 'iphone', url = 'http://localhost:5200/?phone=1', slow = 1, touch = true, port = 9333 + Math.floor(Math.random() * 500), args = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ras-')), p = spawn(EXE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-extensions', '--window-size=1280,900', ...args, 'about:blank'], { stdio: 'ignore' });
  let list; for (let i = 0; i < 60; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (list.some((t) => t.type === 'page')) break; } catch { /* starting */ } await wait(150); }
  const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const open = new Map(), log = [], on = {}; ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const [r, j] = open.get(m.id); open.delete(m.id); m.error ? j(new Error(m.error.message)) : r(m.result); return; } if (m.method === 'Runtime.exceptionThrown') log.push('EXCEPTION ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) log.push(m.params.type + ' ' + m.params.args.map((a) => a.value ?? a.description).join(' ')); if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') log.push('log ' + m.params.entry.text + ' ' + (m.params.entry.url ?? '')); on[m.method]?.(m.params); };
  const send = (method, params = {}) => new Promise((r, j) => { const k = ++id; open.set(k, [r, j]); ws.send(JSON.stringify({ id: k, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable'); const T = { send, log, on, wait };
  T.size = async (s) => { const [w, h, d] = Array.isArray(s) ? s : SIZES[s]; T.w = w; T.h = h; await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: d, mobile: touch, screenOrientation: w > h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } }); await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 }); };
  T.slow = (rate) => send('Emulation.setCPUThrottlingRate', { rate });
  T.js = async (code) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{ ${/\breturn\b/.test(code) ? code : 'return (' + code + ')'} })()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  T.go = async (u = url, max = 90) => { const t0 = Date.now(); await send('Page.navigate', { url: u }); for (;;) { await wait(250); if (await T.js('!!document.querySelector(".title")').catch(() => false)) break; if ((Date.now() - t0) / 1000 > max) throw new Error('did not start: ' + (await T.js('document.body.innerText').catch(() => '')) + log.join('\n')); } return (Date.now() - t0) / 1000; };
  T.shot = async (f, q = 80) => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: q }); writeFileSync(f, Buffer.from(r.data, 'base64')); return f; };
  // Fingers: each has a name, so several can be down together.
  const F = new Map(); let nid = 1; const pts = () => [...F.values()].map((q) => ({ x: q.x, y: q.y, id: q.id, radiusX: 8, radiusY: 8, force: 1 }));
  T.down = async (n, x, y) => { F.set(n, { x, y, id: nid++ }); await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts() }); }; T.move = async (n, x, y) => { Object.assign(F.get(n), { x, y }); await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts() }); }; T.up = async (n) => { const q = F.get(n); F.delete(n); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: F.size ? [{ x: q.x, y: q.y, id: q.id }] : [] }); }; /* with other fingers still down, the list says which one is lifted */ T.fingers = F;
  T.box = async (sel) => { const b = await T.js(`const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>{const r=e.getBoundingClientRect();return r.width&&getComputedStyle(e).visibility!=='hidden'}); if(!e) return null; const r=e.getBoundingClientRect(); return [r.left+r.width/2,r.top+r.height/2,r.width,r.height]`); if (!b) throw new Error('not on screen: ' + sel); return b; };
  T.tap = async (sel, hold = 60) => { const [x, y] = Array.isArray(sel) ? sel : await T.box(sel), n = 'tap' + nid; await T.down(n, x, y); await wait(hold); await T.up(n); await wait(60); };
  T.press = async (n, sel) => { const [x, y] = Array.isArray(sel) ? sel : await T.box(sel); await T.down(n, x, y); };
  T.close = async () => { try { await send('Browser.close'); } catch { /* already gone */ } ws.close(); p.kill(); await wait(400); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows still holds a file */ } };
  await T.size(size); if (slow > 1) await T.slow(slow); return T;
}
