import * as THREE from 'three';
import { addShared, LAND, RINGS, RINGS_PHONE, U } from './shared.js';
import { PHONE } from '../game/device.js';
import { RIVER_PTS, riverLevel, LAKE, BOG, FORD } from './map.js';

// River, lake and bog pools. Depth comes from the land itself, so the shoreline is always right.
export class Water {
  constructor(scene, terrain, ripples) {
    U.tRip.value = ripples; this.wakes = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)); const wakes = this.wakes;
    const mat = (kind) => {
      const m = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.06, metalness: 0, depthWrite: false, envMapIntensity: 1.25 }); m.customProgramCacheKey = () => 'water' + kind; m.defines = { ['W_' + kind]: 1 };
      m.onBeforeCompile = (s) => { addShared(s, ['tH', 'tN', 'tS', 'tD', 'tRip', 'uFocus', 'uWet', 'uTime', 'uRain', 'uWind']); s.uniforms.uWakes = { value: wakes };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFlow; varying vec3 vW,vFl; varying vec2 vUv2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vUv2=uv; vFl=aFlow;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${LAND}\n${PHONE ? RINGS_PHONE : RINGS}\nuniform sampler2D tRip; uniform float uTime,uRain,uWind; uniform vec4 uWakes[4]; varying vec3 vW,vFl; varying vec2 vUv2; vec3 gN; float gFoam;
          vec3 rip(vec2 p){ return texture2D(tRip,p).xyz*2.-1.; }`)
          .replace('#include <map_fragment>', `
            float gd=landH(vW.xz)+rut(vW.xz).x*rutK(vW.xz),dep=vW.y-gd; if(dep<-.03)discard; dep=max(dep,0.); float far=length(vW-cameraPosition),sp=vFl.x; vec2 n; gFoam=0.;
            #ifdef W_RIVER
              // Two copies of the ripples slide with the current and fade over each other, so they never stretch.
              vec2 f=vUv2*vec2(1.,1.); float t=uTime*.5,a=fract(t),b=fract(t+.5),w=abs(a*2.-1.); vec2 da=vec2(sp*2.*(a-.5),0.),db=vec2(sp*2.*(b-.5),0.);
              vec3 na=rip((f-da)*vec2(.13,.2)),nb=rip((f-db)*vec2(.13,.2)+.37); n=mix(na.xy,nb.xy,w)*.55; na=rip((f-da)*vec2(.42,.6)+.2); nb=rip((f-db)*vec2(.42,.6)+.7); n+=mix(na.xy,nb.xy,w)*.5; float sh=smoothstep(.75,.18,dep)*smoothstep(.5,1.6,sp); n*=.38+sh*.5;
              float fo=mix(texture2D(tRip,(f-da)*vec2(.31,.44)).a,texture2D(tRip,(f-db)*vec2(.31,.44)+.5).a,w); gFoam=smoothstep(.70,.98,fo+sh*.30-.12)*sh*.42; mat2 rot=mat2(vFl.y,vFl.z,-vFl.z,vFl.y); n=rot*n;
            #else
              n=rip(vW.xz*.09+uTime*.008).xy*.35+rip(vW.zx*.21-uTime*.012).xy*.3; n*=.10+.22*uWind*smoothstep(.02,.5,dep);
            #endif
            for(int i=0;i<4;i++){ vec4 k=uWakes[i]; if(k.w<=0.)continue; vec2 v=vW.xz-k.xy; float d=length(v),r=sin(d*9.-uTime*11.)*exp(-d*1.5)*k.w; n+=normalize(v+1e-3)*r*.5; gFoam=max(gFoam,smoothstep(1.35,.1,d+(texture2D(tRip,vW.xz*.5+uTime*.1).a-.5)*1.2)*k.w*.55); }
            if(uRain>.02&&far<34.) n+=rings(vW.xz,uTime)*uRain*.5*(1.-far/34.);
            gN=normalize(vec3(n.x,1.5,n.y)); 
            #ifdef W_BOG
              vec3 deep=vec3(.030,.024,.014),shal=vec3(.085,.062,.032); float k=smoothstep(0.,.5,dep);
            #elif defined(W_LAKE)
              vec3 deep=vec3(.012,.024,.026),shal=vec3(.07,.07,.05); float k=smoothstep(0.,1.8,dep);
            #else
              vec3 deep=vec3(.030,.040,.034),shal=vec3(.10,.088,.06); float k=smoothstep(.1,1.4,dep);
            #endif
            diffuseColor.rgb=mix(mix(shal,deep,k),vec3(.55,.57,.55),gFoam); float vz=max(.12,dot(normalize(cameraPosition-vW),vec3(0.,1.,0.)));
            diffuseColor.a=max(gFoam,smoothstep(0.,.05,dep)*mix(.38,.97,1.-exp(-dep*mix(1.6,4.5,k)/vz*.55)));`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.05+min(.25,far*.0012),.9,gFoam);').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
          .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nfloat fz=pow(1.-max(0.,dot(normalize(vViewPosition),normal)),5.); gl_FragColor.a=max(gl_FragColor.a,min(1.,fz*1.4)*smoothstep(0.,.03,dep));'); };
      return m;
    };
    const add = (g, k) => { const m = new THREE.Mesh(g, mat(k)); m.frustumCulled = k !== 'RIVER'; m.receiveShadow = true; m.renderOrder = 2; m.matrixAutoUpdate = false; scene.add(m); return m; };
    { // river ribbon, following the current
      const p = [], n = [], u = [], fl = [], ix = [], W = 25, seg = 14; let k = 0, len = 0; for (let i = 0; i < RIVER_PTS.length; i += 2) { const a = RIVER_PTS[Math.max(0, i - 3)], b = RIVER_PTS[Math.min(RIVER_PTS.length - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, [x, z] = RIVER_PTS[i], fq = Math.exp(-(((x - FORD.x) ** 2 + (z - FORD.z) ** 2) / 500)); len += i ? 2 : 0; for (let j = 0; j <= seg; j++) { const q = (j / seg) * 2 - 1, X = x - tz * q * W, Z = z + tx * q * W; p.push(X, riverLevel(X), Z); n.push(0, 1, 0); u.push(len, q * W); fl.push((1.1 + 0.9 * fq) * (1 - 0.6 * q * q), tx, tz); if (i && j < seg) { const c = k * (seg + 1) + j, d = c - seg - 1; ix.push(d, d + 1, c, c, d + 1, c + 1); } } k++; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(fl, 3)); g.setIndex(ix); this.river = add(g, 'RIVER'); if (PHONE) { const n = seg * 6 * 24, parts = []; for (let i = 0; i < ix.length; i += n) { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(ix.slice(i, i + n)); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const k of ix.slice(i, i + n)) b.expandByPoint(v.set(p[k * 3], p[k * 3 + 1], p[k * 3 + 2])); q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(q, this.river.material); m.receiveShadow = true; m.renderOrder = 2; m.matrixAutoUpdate = false; parts.push(m); } scene.remove(this.river); scene.add(...parts); this.parts = parts; }
      // Triangles must face up whichever way the ribbon was wound.
      this.river.material.side = THREE.DoubleSide; this.river.material.forceSinglePass = true;
    }
    const disc = (x, y, z, rx, rz, k) => { const g = new THREE.CircleGeometry(1, 64); g.rotateX(-Math.PI / 2); g.scale(rx, 1, rz); g.translate(x, y, z); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)); return add(g, k); };
    this.lake = disc(LAKE.x, LAKE.y, LAKE.z, LAKE.r + 8, LAKE.r + 8, 'LAKE'); terrain.water(BOG.x, BOG.z); this.bog = disc(BOG.x, terrain.bogLevel, BOG.z, BOG.rx * 1.02, BOG.rz * 1.02, 'BOG');
  }
}
