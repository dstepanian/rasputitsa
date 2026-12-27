import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const here = import.meta.dirname;
// Writes dist/sw.js after every build: the list of files the installed game keeps on the device. Old .woff fonts and pictures for link previews and the install window stay out.
const offline = () => { let out; return { name: 'offline', apply: 'build', configResolved(c) { out = resolve(c.root, c.build.outDir); }, closeBundle() {
  const all = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(out.length + 1).replaceAll('\\', '/')).filter((f) => !/\.woff$|^sw\.js$|^shots\//.test(f)).sort(), html = readFileSync(join(out, 'index.html'), 'utf8'), sum = createHash('sha256'); for (const f of all) sum.update(f).update(readFileSync(join(out, f)));
  const src = readFileSync(join(here, 'src/sw.js'), 'utf8'); sum.update(src); const fill = { __VERSION__: sum.digest('hex').slice(0, 12), __FILES__: JSON.stringify(all.filter((f) => f !== 'index.html')), __MAIN__: html.match(/assets\/[\w-]+\.js/)[0] }; writeFileSync(join(out, 'sw.js'), src.replace(/__(VERSION|FILES|MAIN)__/g, (k) => fill[k]));
} }; };
// studio.html is a developer page for looking at one vehicle at a time; it is served in dev but not built.
export default { base: './', plugins: [offline()], build: { chunkSizeWarningLimit: 2000, rollupOptions: { input: resolve(here, 'index.html') } } };
