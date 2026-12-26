import { HALF, NODES } from '../world/map.js';
const C = 16, NC = (HALF * 2) / C;
// Everything a car can hit: trunks from the forest, walls and posts from the props, and the bridge deck overhead of the river.
export class World {
  constructor(terrain, forest) {
    this.terrain = terrain; this.forest = forest; this.circles = []; this.boxes = []; this.cells = Array.from({ length: NC * NC }, () => []); this.moving = []; this.id = 0; this.tmp = [];
    const [ax, az] = NODES.bs, [bx, bz] = NODES.bn, l = Math.hypot(bx - ax, bz - az); this.bridge = { x: (ax + bx) / 2, z: (az + bz) / 2, ux: (bx - ax) / l, uz: (bz - az) / l, half: l / 2 + 0.4, w: 2.4, y: terrain.bridgeY + 0.07 };
  }
  put(o, R) { o.id = ++this.id; const a = Math.max(0, Math.floor((o.x - R + HALF) / C)), b = Math.min(NC - 1, Math.floor((o.x + R + HALF) / C)), c = Math.max(0, Math.floor((o.z - R + HALF) / C)), d = Math.min(NC - 1, Math.floor((o.z + R + HALF) / C)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) this.cells[j * NC + i].push(o); return o; }
  box(x, z, yaw, hx, hz, y0, y1) { return this.put({ x, z, yaw, hx, hz, y0, y1, box: true }, Math.hypot(hx, hz)); }
  circle(x, z, r, y0, y1) { return this.put({ x, z, r, y0, y1 }, r); }
  near(x, z, R) {
    const seen = SEEN; seen.clear(); this.circles.length = this.boxes.length = 0; for (const t of this.forest.around(x, z, R, this.tmp)) if (t.solid && !t.gone) this.circles.push(t);
    const a = Math.max(0, Math.floor((x - R + HALF) / C)), b = Math.min(NC - 1, Math.floor((x + R + HALF) / C)), c = Math.max(0, Math.floor((z - R + HALF) / C)), d = Math.min(NC - 1, Math.floor((z + R + HALF) / C));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) for (const o of this.cells[j * NC + i]) if (!seen.has(o.id)) { seen.add(o.id); (o.box ? this.boxes : this.circles).push(o); } for (const o of this.moving) if (Math.hypot(o.x - x, o.z - z) < R + 3) this.boxes.push(o);
  }
  onDeck(x, z, grow = 0) { const b = this.bridge, dx = x - b.x, dz = z - b.z; return Math.abs(dx * b.ux + dz * b.uz) < b.half + grow && Math.abs(-dx * b.uz + dz * b.ux) < b.w + grow; }
  deck(x, z, y) { return this.onDeck(x, z) && y > this.bridge.y - 0.9; }
  top(x, z, yMax) { const g = this.terrain.height(x, z); return this.onDeck(x, z) && this.bridge.y <= yMax ? Math.max(g, this.bridge.y) : g; }
}
const SEEN = new Set();
