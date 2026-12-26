import { resolve } from 'node:path';
// studio.html is a developer page for looking at one vehicle at a time; it is served in dev but not built.
export default { base: './', build: { chunkSizeWarningLimit: 2000, rollupOptions: { input: resolve(import.meta.dirname, 'index.html') } } };
