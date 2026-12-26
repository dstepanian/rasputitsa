import * as THREE from 'three';
import { PHONE } from '../game/device.js';
// Uniforms shared by every material in the world. One object, so a change of weather reaches all of them at once.
export const U = {
  uTime: { value: 0 }, uWet: { value: 1 }, uRain: { value: 1 }, uFocus: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uFogA: { value: new THREE.Color(0.4, 0.5, 0.6) }, uFogB: { value: new THREE.Color(1, 0.8, 0.5) }, // away from the sun, towards the sun
  uFogP: { value: new THREE.Vector4(0.012, 0.03, 20, 6) }, // density, fall-off with height, level of the mist, tightness of the glow
  uWind: { value: 0.6 },
  uPeek: { value: 0 }, // distance to the car: leaves between it and the camera are not drawn
  tH: { value: null }, tN: { value: null }, tS: { value: null }, tD: { value: null }, tRip: { value: null }, tA: { value: null }, tNr: { value: null },
};

if (PHONE) { // shadows from four reads instead of twenty-five
  THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );', 'vec2 sq=shadowCoord.xy*shadowMapSize-.5,sf=fract(sq),st=1./shadowMapSize; sq=(floor(sq)+.5)*st; shadow=mix(mix(texture2DCompare(shadowMap,sq,shadowCoord.z),texture2DCompare(shadowMap,sq+vec2(st.x,0.),shadowCoord.z),sf.x),mix(texture2DCompare(shadowMap,sq+vec2(0.,st.y),shadowCoord.z),texture2DCompare(shadowMap,sq+st,shadowCoord.z),sf.x),sf.y);');
  const n = 128, d = new Uint8Array(n * n); let a = 1978; for (let i = 0; i < d.length; i++) { a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x9e3779b9; d[i] = (a >>> 13) & 255; } const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; U.tNo = { value: t };
}

const FOG = /* glsl */`
uniform vec3 uFogA,uFogB,uSunDir; uniform vec4 uFogP;
vec4 mistAt(vec3 ro,vec3 rd,float d){ // colour and strength of the mist along a ray; it lies thicker in the valley
  float b=uFogP.y,dy=rd.y*d,base=exp(-b*max(ro.y-uFogP.z,-20.)),k=abs(dy*b)<.001?1.:(1.-exp(-b*dy))/(b*dy);
  float a=1.-exp(-uFogP.x*d*(base*clamp(k,0.,8.)*.75+.25)); float s=pow(max(dot(rd,uSunDir),0.),uFogP.w);
  return vec4(mix(uFogA,uFogB,s),a); }
`;
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogV;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogV=mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogV;\n${FOG}\n#endif`;
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n{ float fd=length(vFogV); vec3 fr=(vec4(vFogV/fd,0.)*viewMatrix).xyz; vec4 m=mistAt(cameraPosition,fr,fd); gl_FragColor.rgb=mix(gl_FragColor.rgb,m.rgb,m.a); }\n#endif';
export const FOG_GLSL = FOG;

const share = (s) => { for (const k of ['uFogA', 'uFogB', 'uFogP', 'uSunDir']) s.uniforms[k] = U[k]; };
export const addShared = (s, keys = []) => { share(s); for (const k of keys) s.uniforms[k] = U[k]; };
// Materials that do not patch themselves still need the mist uniforms.
THREE.Material.prototype.onBeforeCompile = function (s) { share(s); };

export const LAND = /* glsl */`
uniform highp sampler2D tH; uniform sampler2D tN,tS,tD; uniform vec3 uFocus; uniform float uWet;
float landH(vec2 w){ vec2 p=clamp((w+512.)*2.,vec2(0.),vec2(2046.99)),i=floor(p),f=p-i; ivec2 a=ivec2(i);
  return mix(mix(texelFetch(tH,a,0).r,texelFetch(tH,a+ivec2(1,0),0).r,f.x),mix(texelFetch(tH,a+ivec2(0,1),0).r,texelFetch(tH,a+ivec2(1,1),0).r,f.x),f.y); }
vec4 landN(vec2 w){ return texture2D(tN,(w+512.25)/1024.); }
vec4 landS(vec2 w){ return texture2D(tS,(w+512.5)/1024.); }
float rutK(vec2 w){ vec2 d=abs(w-uFocus.xz); return 1.-smoothstep(44.,54.,max(d.x,d.y)); }
vec2 rut(vec2 w){ return texture2D(tD,w/128.).rg; }
float fillLevel(float mud){ return -mix(.5,mix(.16,.035,uWet),smoothstep(.10,.30,mud)); } // rain water stands in ruts deeper than this
`;
// Rings spreading from drops on standing water.
export const RINGS = /* glsl */`
vec2 rings(vec2 p,float t){ vec2 s=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(k==0?2.6:4.1)+float(k)*7.7,i=floor(q); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=i+vec2(x,y); vec3 r=fract(vec3(c.xyx)*vec3(.1031,.1030,.0973)); r+=dot(r,r.yxz+33.33); r=fract((r.xxy+r.yzz)*r.zyx); float a=fract(t*(.9+r.z*.6)+r.x*7.),d=length(q-c-.2-r.xy*.6)-a*.75; vec2 v=normalize(q-c-.2-r.xy*.6+1e-4); s+=v*sin(d*34.)*exp(-d*d*220.)*(1.-a)*(1.-a); } } return s; }
`;
