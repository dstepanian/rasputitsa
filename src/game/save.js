// Everything that must survive closing the tab lives in one small record.
const KEY = 'rasputitsa-1';
export const DEFAULTS = { v: 1, met: false, money: 0, car: 'uaz', found: ['village'], done: {}, up: {}, pos: null, fuel: { uaz: 1, niva: 1, gaz66: 1 }, odo: { uaz: 0, niva: 0, gaz66: 0 }, dirt: 0.12, time: 'dawn', sky: 'mist', job: null, hints: {}, view: 'chase', set: { quality: 'auto', volume: 0.8, sens: 1, shake: true, autoWeather: true, autoGear: true, units: 'km', touch: 'auto' } };
export function load() { let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged record: start again */ } const d = structuredClone(DEFAULTS); if (!s || s.v !== 1) return d; for (const k in d) if (s[k] !== undefined) d[k] = d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) ? { ...d[k], ...s[k] } : s[k]; return d; }
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
export function wipe(s) { const d = structuredClone(DEFAULTS), set = s.set; for (const k in s) delete s[k]; Object.assign(s, d, { set }); store(s); }
