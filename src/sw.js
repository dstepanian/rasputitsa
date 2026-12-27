// Keeps a copy of the game on the device, so the installed app opens fast and without internet.
// The build (vite.config.js) fills in the version and the list of files and writes the result to dist/sw.js.
const NAME = 'rasputitsa-__VERSION__', FILES = __FILES__, MAIN = '__MAIN__', find = async (k) => (await caches.open(NAME)).match(k, { ignoreSearch: true, ignoreVary: true });

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const page = await fetch('./', { cache: 'reload' }); if (!page.ok || !(await page.clone().text()).includes(MAIN)) throw new Error('The page and its files are of different versions'); // just after publishing; the browser tries again next time
  const c = await caches.open(NAME); await c.put('./', page); await c.addAll(FILES.map((f) => new Request(f, { cache: f.startsWith('assets/') ? 'default' : 'reload' }))); await self.skipWaiting();
})()));
// Other pages may live on the same address, so only this game's old copies are removed.
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('rasputitsa-') && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));

// The page itself comes from the internet when there is any, so a new version shows at once. After four seconds, or without internet, the copy opens.
const open = async (r) => { const kept = await find('./'); if (!kept) return fetch(r); let t; try { const n = await Promise.race([fetch(r, { cache: 'no-cache' }), new Promise((_, no) => (t = setTimeout(no, 4000)))]); return n.ok ? n : kept; } catch { return kept; } finally { clearTimeout(t); } };
self.addEventListener('fetch', (e) => { const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return; e.respondWith(r.mode === 'navigate' ? open(r) : find(r).then((k) => k ?? fetch(r))); });
