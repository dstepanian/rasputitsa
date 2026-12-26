import { route } from '../world/map.js';
// Follows a way across the valley: how far is left, and a new way when the driver leaves the old one.
export class Guide {
  constructor() { this.way = null; }
  set(veh, x, z, avoid = [], name = '') { this.goal = { x, z, avoid, name }; this.way = route(veh.pos.x, veh.pos.z, x, z, { avoid }) ?? route(veh.pos.x, veh.pos.z, x, z); this.i = 0; this.off = 0; return this.way; }
  clear() { this.way = this.goal = null; }
  update(veh, dt) {
    const w = this.way; if (!w) return; const p = w.pts, { x, z } = veh.pos; let best = 1e9, bi = this.i; for (let k = Math.max(0, this.i - 6); k < Math.min(p.length, this.i + 40); k++) { const d = Math.hypot(p[k][0] - x, p[k][1] - z); if (d < best) { best = d; bi = k; } } this.i = bi; this.left = w.len - w.acc[bi] + (bi < p.length - 1 ? Math.min(best, 30) * 0.2 : 0); this.straight = Math.hypot(this.goal.x - x, this.goal.z - z); if (this.straight < 25) this.left = this.straight;
    this.off = best > 32 ? this.off + dt : 0; if (this.off > 2.5) { const g = this.goal; this.set(veh, g.x, g.z, g.avoid, g.name); }
  }
}
