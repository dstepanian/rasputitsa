import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
const C = new THREE.Color();

// Collects coloured primitives into one mesh per material, so a detailed prop costs a couple of draw calls.
export class Builder {
  constructor() { this.parts = new Map(); }
  add(geo, color, mat = 'matte', x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S));
    if (this.warp) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, this.warp(p.getX(i), p.getY(i), p.getZ(i))); }
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    C.set(color);
    for (let i = 0; i < n; i++) C.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    return this;
  }
  box(w, h, d, x, y, z, color, mat, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d, 1, 1, this.warp && d > 0.3 ? 14 : 1), color, mat, x, y, z, rx, ry, rz); }
  cyl(r1, r2, h, x, y, z, color, mat, rx, ry, rz, seg = 10) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, mat, x, y, z, rx, ry, rz); }
  ball(r, x, y, z, color, mat, sx = 1, sy = 1, sz = 1, seg = 12) {
    const g = new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)); g.scale(sx, sy, sz);
    return this.add(g, color, mat, x, y, z);
  }
  // Bar between two points.
  bar(a, b, r, color, mat, seg = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(r, r, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    A.add(B).multiplyScalar(0.5);
    return this.add(g, color, mat, A.x, A.y, A.z);
  }
  tube(pts, r, color, mat, seg = 5) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.2);
    return this.add(new THREE.TubeGeometry(c, pts.length * 3, r, seg), color, mat);
  }
  loop(pts, r, color, mat, seg = 5) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), true, 'catmullrom', 0.1);
    return this.add(new THREE.TubeGeometry(c, pts.length * 2, r, seg, true), color, mat);
  }
  build(mats, shadow = true) {
    const g = new THREE.Group();
    for (const [k, list] of this.parts) {
      const m = new THREE.Mesh(mergeGeometries(list), mats[k]);
      m.castShadow = shadow && k !== 'glass'; m.receiveShadow = shadow;
      g.add(m);
    }
    return g;
  }
}
const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
export const MATS = {
  matte: std({ roughness: 0.92 }),
  flat: std({ roughness: 0.95, side: THREE.DoubleSide }),
  metal: std({ roughness: 0.45, metalness: 0.6 }),
  chrome: std({ roughness: 0.14, metalness: 1, envMapIntensity: 1.3 }),
  rubber: std({ roughness: 0.85 }),
  vinyl: std({ roughness: 0.55, side: THREE.DoubleSide }),
  enamel: std({ roughness: 0.32, metalness: 0.05, side: THREE.DoubleSide }),
  mirror: std({ roughness: 0.03, metalness: 1, envMapIntensity: 1.2 }),
  skin: std({ roughness: 0.62, envMapIntensity: 0.8 }),
  leather: std({ roughness: 0.42 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  lens: std({ roughness: 0.1, metalness: 0.1, envMapIntensity: 1.5 }),
};
