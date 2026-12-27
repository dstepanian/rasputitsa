// Installing the game like an app. Chrome, Edge and Samsung Internet can do it from a button; other browsers need a few steps by hand, which `steps` describes.
import { APP, IOS } from './device.js';
const HOME = 'https://dstepanian.github.io/rasputitsa/', ua = navigator.userAgent, safe = location.protocol === 'https:'; let ask = null, done = false, tell = () => {};
export const ADDRESS = safe ? location.origin + location.pathname.replace(/index\.html$/, '') : HOME, SHORT = ADDRESS.replace(/^https:\/\/|\/$/g, '');
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; done = false; }); addEventListener('appinstalled', () => { ask = null; done = true; tell(); });
export const canInstall = () => !APP && !done; export const onInstalled = (f) => (tell = f);
// true: the browser showed its own window. false: the player has to follow the steps.
export async function install() { const e = ask; if (!e) return false; ask = null; try { await e.prompt(); return true; } catch { return false; } }
export function steps() {
  const inside = /FBAN|FBAV|Instagram|Line\/|Telegram|; wv\)/.test(ua), android = /Android/.test(ua), mac = /Macintosh/.test(ua) && !IOS, fox = /Firefox/.test(ua);
  if (!safe && !/^(localhost|127\.)/.test(location.hostname)) return { list: [`Open <b>${SHORT}</b> in your browser.`, 'Tap Install there.'], note: 'This is a test address. The game can be installed only from its own address.' };
  if (inside) return { list: ['Open the menu of this window and choose to open the page in your browser.', 'Tap Install there.'], note: 'The page is open inside another app, and that app cannot install games.' };
  if (IOS) return { list: ['Tap <b>Share</b>, the square with an arrow. On newer iPhones it is under the three dots by the address.', 'Scroll down and choose <b>Add to Home Screen</b>.', 'Tap <b>Add</b>. Then open Rasputitsa from the home screen.'], note: 'The app keeps its own progress. What you have done in the browser stays in the browser.' };
  if (android) return { list: ['Open the browser menu: the three dots or three lines.', 'Choose <b>Install app</b> or <b>Add to Home screen</b>.', 'Open Rasputitsa from the home screen.'], note: 'If the menu has no such line, the game may be installed already.' };
  if (fox) return { list: [`Open <b>${SHORT}</b> in Chrome or Edge.`, 'Click Install the game there.'], note: 'The game also runs in Firefox, but Chrome and Edge install it best.' };
  if (mac && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)) return { list: ['Open the <b>File</b> menu.', 'Choose <b>Add to Dock</b>.', 'Open Rasputitsa from the Dock.'], note: '' };
  return { list: ['Click the install icon at the right end of the address bar.', 'Choose <b>Install</b>.'], note: 'If there is no such icon, the game may be installed already. Look for Rasputitsa among your apps.' };
}
// Without internet the installed game opens from the copy that this worker keeps. Only the finished version has one.
export function keep() { if (import.meta.env.PROD) navigator.serviceWorker?.register('./sw.js').catch(() => {}); if (APP) navigator.storage?.persist?.().catch(() => {}); }
// The Android app as a file, for phones where a file is easier: the newest one from the project's releases.
export const FILE = 'https://github.com/dstepanian/rasputitsa/releases/latest/download/Rasputitsa.apk', offerFile = /Android/.test(ua) && !APP;
