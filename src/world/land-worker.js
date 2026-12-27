import { Land } from './land.js';
const land = new Land();
land.build(async (p) => postMessage({ p })).then(() => { const o = land.pack(); postMessage({ land: o }, [o.h, o.lat, o.kind, o.riverD, o.surf, o.nrm].map((a) => a.buffer)); });
