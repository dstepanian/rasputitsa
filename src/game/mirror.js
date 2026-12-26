import * as THREE from 'three';
import { clamp } from '../util.js';
const T = new THREE.Vector3(), F = new THREE.Vector3(), S = new THREE.Sphere(), M = new THREE.Matrix4(), FR = new THREE.Frustum();
// The mirror is a second small picture looking back. Only drawn in the driver's view, and only while the glass is in sight.
export class Mirror {
  constructor() { this.rt = new THREE.WebGLRenderTarget(512, 128, { type: THREE.HalfFloatType, samples: 4 }); this.cam = new THREE.PerspectiveCamera(17, 4, 0.05, 700); this.mat = new THREE.MeshBasicMaterial({ map: this.rt.texture, color: 0xdfe5e8, fog: false }); this.on = null; this.turn = 0; }
  render(G, active, every) {
    const { renderer, scene, camera, car, veh, ground, forest, focus } = G, on = active ? car.mirror : null, fresh = on !== this.on; if (fresh) { this.on?.show(null); on?.show(this.mat); this.on = on; if (on) { const w = on.aspect > 1 ? 512 : 256; this.rt.setSize(w, Math.round(w / on.aspect)); this.cam.aspect = on.aspect; this.cam.fov = on.cam?.fov ?? 17; this.cam.updateProjectionMatrix(); } } if (!on) return;
    const g = on.group; g.getWorldPosition(S.center); S.radius = 0.2; FR.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); if (!FR.intersectsSphere(S) || (++this.turn % every && !fresh)) return;
    const c = this.cam; car.root.updateMatrixWorld(); if (on.cam) { c.position.set(...on.cam.p).applyMatrix4(car.root.matrixWorld); T.set(...on.cam.d).applyQuaternion(veh.q).add(c.position); } else { const [rx, ry, rz, rh] = on.rear, up = Math.tan((c.fov * Math.PI) / 360), back = Math.min((rz * 0.97) / (up * on.aspect), rh / (up * 1.75)); c.position.set(rx + back, ry + 0.02, 0).applyMatrix4(car.root.matrixWorld); F.set(-1, 0, 0).applyQuaternion(veh.q); F.y = clamp(F.y * 0.75, -0.6, 0.6); T.copy(F).add(c.position); }
    c.up.set(0, 1, 0).applyQuaternion(veh.q); c.lookAt(T); c.updateMatrixWorld(); const far = forest.far, near = forest.near; forest.far = 320; forest.near = Math.min(near, 16); ground.update(c, focus); forest.update(c, focus); g.visible = false; const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.rt); renderer.render(scene, c); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = au; g.visible = true; forest.far = far; forest.near = near;
  }
}
