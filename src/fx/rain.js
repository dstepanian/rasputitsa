import * as THREE from 'three';
import { U } from '../world/shared.js';
// Streaks of rain in a box that travels with the camera; the graphics card moves them, so they cost nothing to run.
export class Rain {
  constructor(scene, n = 5200) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); this.n = n;
    this.u = { uTime: U.uTime, uRain: U.uRain, uWind: U.uWind, uCol: { value: new THREE.Color(0.7, 0.8, 0.9) }, uLampP: { value: new THREE.Vector3() }, uLampD: { value: new THREE.Vector3(1, 0, 0) }, uLamp: { value: 0 }, uVel: { value: new THREE.Vector3() }, uIn: { value: 0 } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `attribute vec4 aR; uniform float uTime,uRain,uWind,uIn; uniform vec3 uVel; varying float vA; varying vec3 vP;
        void main(){ const vec3 B=vec3(34.,20.,34.); vec3 v=vec3(2.2*uWind,-19.-aR.w*5.,1.1*uWind); vec3 p=aR.xyz*B+v*uTime; p=mod(p-cameraPosition+B*.5,B)-B*.5+cameraPosition; vec3 dir=normalize(v-uVel*.6),toC=normalize(cameraPosition-p),side=normalize(cross(dir,toC)); float d=distance(p,cameraPosition);
          p+=side*position.x*(.0012+.00062*d)-dir*position.y*(.34+.4*aR.w); vP=p; vA=smoothstep(17.,8.,d)*smoothstep(mix(.6,2.6,uIn),mix(1.6,3.4,uIn),d)*step(aR.w,uRain)*(1.-position.y*.8); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform vec3 uCol,uLampP,uLampD; uniform float uLamp; varying float vA; varying vec3 vP; void main(){ vec3 q=vP-uLampP; float d=length(q),c=smoothstep(.80,.97,dot(q/d,uLampD))*uLamp*9./(6.+d*d*.12); gl_FragColor=vec4((uCol*.16+vec3(1.,.86,.62)*c)*vA,1.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; scene.add(this.mesh);
  }
  update() { this.mesh.visible = U.uRain.value > 0.03; }
}
