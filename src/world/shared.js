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
  // Phones: headlamps and the nearest fire as plain numbers. A light object that comes or goes makes every surface be prepared again, which is a long stop on a phone.
  uLampP: { value: new THREE.Vector3() }, uLampD: { value: new THREE.Vector3(1, 0, 0) }, uLampC: { value: new THREE.Color(0, 0, 0) }, uFireP: { value: new THREE.Vector4(0, -999, 0, 16) }, uFireC: { value: new THREE.Color(0, 0, 0) },
  uAmbA: { value: new THREE.Color(0, 0, 0) }, uAmbB: { value: new THREE.Color(0, 0, 0) }, uSkyC: { value: new THREE.Color(0, 0, 0) }, uSunL: { value: new THREE.Color(0, 0, 0) }, uHemA: { value: new THREE.Color(0, 0, 0) }, uHemB: { value: new THREE.Color(0, 0, 0) }, // light from above and below for surfaces that do not read the sky picture; the sky as wet ground mirrors it
};

if (PHONE) { // shadows from four reads instead of twenty-five
  THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );', 'vec2 sq=shadowCoord.xy*shadowMapSize-.5,sf=fract(sq),st=1./shadowMapSize; sq=(floor(sq)+.5)*st; shadow=mix(mix(texture2DCompare(shadowMap,sq,shadowCoord.z),texture2DCompare(shadowMap,sq+vec2(st.x,0.),shadowCoord.z),sf.x),mix(texture2DCompare(shadowMap,sq+vec2(0.,st.y),shadowCoord.z),texture2DCompare(shadowMap,sq+st,shadowCoord.z),sf.x),sf.y);');
  const n = 128, d = new Uint8Array(n * n), two = new Uint8Array(n * n * 2); let a = 1978; for (let i = 0; i < d.length; i++) { a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x9e3779b9; d[i] = (a >>> 13) & 255; } for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 2; two[i] = d[y * n + x]; two[i + 1] = d[((y + 17) % n) * n + ((x + 37) % n)]; } /* the second channel is the next layer of the same noise, so one reading gives it in three directions */ const t = new THREE.DataTexture(two, n, n, THREE.RGFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; U.tNo = { value: t };
  THREE.ShaderChunk.lights_pars_begin += '\nuniform vec3 uLampP,uLampD,uLampC,uFireC; uniform vec4 uFireP;';
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('#if defined( RE_IndirectDiffuse )', `#if defined( RE_Direct )
    if(uLampC.r>.001){ vec3 lv=(viewMatrix*vec4(uLampP,1.)).xyz-geometryPosition; float ld=length(lv); lv/=ld; float lc=smoothstep(.7518,.9974,dot(lv,-(viewMatrix*vec4(uLampD,0.)).xyz)); if(lc>0.&&ld<110.){ float q=ld/110.; q=1.-q*q*q*q; directLight.direction=lv; directLight.color=uLampC*(lc*q*q*pow(ld,-1.25)); RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } }
    if(uFireC.r>.001){ vec3 lv=(viewMatrix*vec4(uFireP.xyz,1.)).xyz-geometryPosition; float ld=length(lv); if(ld<uFireP.w){ float q=ld/uFireP.w; q=1.-q*q*q*q; directLight.direction=lv/ld; directLight.color=uFireC*(q*q*pow(max(ld,.3),-1.6)); RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } }
  #endif
  #if defined( RE_IndirectDiffuse )`);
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
if (PHONE) { // the mist is worked out at the corners and spread between them
  THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG\nvarying vec4 vMist;\n${FOG.replaceAll('uniform vec3 uFogA,uFogB,uSunDir;', 'uniform vec3 uFogA,uFogB; \n#ifndef SUN_DIR\n#define SUN_DIR\nuniform vec3 uSunDir;\n#endif\n')}\n#endif`;
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n{ float fd=length(mvPosition.xyz); vMist=mistAt(cameraPosition,(vec4(mvPosition.xyz/max(fd,.001),0.)*viewMatrix).xyz,fd); }\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec4 vMist;\nuniform vec3 uFogA,uFogB,uSunDir; uniform vec4 uFogP;\n#endif`;
  THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=mix(gl_FragColor.rgb,vMist.rgb,vMist.a);\n#endif';
}
// Phones: leaves, grass and distant trees are lit at their corners too; each point only reads its picture and the shadow. `extra` adds light that shines through.
export function cornerLit(s, extra = '', wrap = '*.7+.3') {
  addShared(s, ['uSunL', 'uHemA', 'uHemB', 'uSunCol']); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunL,uHemA,uHemB,uSunCol,uLampP,uLampD,uLampC,uFireC; uniform vec4 uFireP; varying vec3 vLit,vAmb;').replace('#include <fog_vertex>', `#include <fog_vertex>
    { vec3 wn=normalize((vec4(transformedNormal,0.)*viewMatrix).xyz),rd=(vec4(normalize(mvPosition.xyz),0.)*viewMatrix).xyz; vLit=uSunL*max(dot(wn,uSunDir),0.)*.31831; ${extra} vAmb=mix(uHemB,uHemA,.5+.5*wn.y)*.31831;
      if(uLampC.r>.001||uFireC.r>.001){ vec3 wp=cameraPosition+rd*length(mvPosition.xyz),l=uLampP-wp; float d=length(l); l/=d; float q=d/110.; q=max(0.,1.-q*q*q*q); vAmb+=uLampC*(.31831*max(dot(wn,l)${wrap},0.)*smoothstep(.7518,.9974,-dot(l,uLampD))*q*q*pow(max(d,.5),-1.25));
        l=uFireP.xyz-wp; d=max(length(l),.3); q=d/uFireP.w; q=max(0.,1.-q*q*q*q); vAmb+=uFireC*(.31831*max(dot(wn,l/d)${wrap},0.)*q*q*pow(d,-1.6)); } }`);
  const f = s.fragmentShader; const a = f.indexOf('#include <lights_lambert_fragment>'), b = f.indexOf('#include <lights_fragment_end>') + 30; s.fragmentShader = f.slice(0, a) + `{ float sh=1.;\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\nif(receiveShadow){ DirectionalLightShadow q=directionalLightShadows[ 0 ]; sh=getShadow( directionalShadowMap[ 0 ], q.shadowMapSize, q.shadowIntensity, q.shadowBias, q.shadowRadius, vDirectionalShadowCoord[ 0 ] ); }\n#endif\nreflectedLight.directDiffuse=diffuseColor.rgb*vLit*sh; reflectedLight.indirectDiffuse=diffuseColor.rgb*vAmb; }` + f.slice(b); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLit,vAmb;');
}

const share = (s) => { for (const k of PHONE ? ['uFogA', 'uFogB', 'uFogP', 'uSunDir', 'uLampP', 'uLampD', 'uLampC', 'uFireP', 'uFireC'] : ['uFogA', 'uFogB', 'uFogP', 'uSunDir']) s.uniforms[k] = U[k]; };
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
float wetAt(float mud){ return max(uWet,.85*smoothstep(.42,.66,mud)); } // a bog stays wet in any weather
float fillLevel(float mud){ return -mix(.5,mix(.16,.035,wetAt(mud)),smoothstep(.10,.30,mud)); } // rain water stands in ruts deeper than this
`;
// Rings spreading from drops on standing water.
export const RINGS = /* glsl */`
vec2 rings(vec2 p,float t){ vec2 s=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(k==0?2.6:4.1)+float(k)*7.7,i=floor(q); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=i+vec2(x,y); vec3 r=fract(vec3(c.xyx)*vec3(.1031,.1030,.0973)); r+=dot(r,r.yxz+33.33); r=fract((r.xxy+r.yzz)*r.zyx); float a=fract(t*(.9+r.z*.6)+r.x*7.),d=length(q-c-.2-r.xy*.6)-a*.75; vec2 v=normalize(q-c-.2-r.xy*.6+1e-4); s+=v*sin(d*34.)*exp(-d*d*220.)*(1.-a)*(1.-a); } } return s; }
`;
// Phones: noise in three directions from one reading, and rings that stay inside their own square.
export const NOISE3 = 'uniform sampler2D tNo; float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 q=texture2D(tNo,(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/128.).rg; return mix(q.x,q.y,f.z); }';
export const RINGS_PHONE = `
vec2 rings(vec2 p,float t){ vec2 q=p*2.1,i=floor(q); vec3 r=fract(vec3(i.xyx)*vec3(.1031,.1030,.0973)); r+=dot(r,r.yxz+33.33); r=fract((r.xxy+r.yzz)*r.zyx); float a=fract(t*(.9+r.z*.6)+r.x*7.); vec2 o=q-i-.35-r.xy*.3; float d=length(o)-a*.42; return normalize(o+1e-4)*sin(d*40.)*exp(-d*d*300.)*(1.-a)*(1.-a)*1.6; }
`;
// Phones: the same surface without the costly mirror of the sky. `fix` may change the shader further.
const plain = new Map();
export function cheap(src, key = 'plain', fix = null, keys = []) {
  const id = src.uuid + key; if (plain.has(id)) return plain.get(id); if (!src.isMeshStandardMaterial) return src;
  const m = new THREE.MeshLambertMaterial({ color: src.color, map: src.map, vertexColors: src.vertexColors, side: src.side, alphaTest: src.alphaTest, transparent: src.transparent, opacity: src.opacity, depthWrite: src.depthWrite, emissive: src.emissive, emissiveMap: src.emissiveMap, emissiveIntensity: src.emissiveIntensity });
  m.customProgramCacheKey = () => 'cheap-' + key; m.onBeforeCompile = (s) => { addShared(s, ['uAmbA', 'uAmbB', ...keys]); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uAmbA,uAmbB;').replace('#include <lights_fragment_end>', AMBIENT); fix?.(s); }; plain.set(id, m); return m;
}
export const AMBIENT = '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse+=diffuseColor.rgb*mix(uAmbB,uAmbA,.5+.5*(vec4(normal,0.)*viewMatrix).y);';
