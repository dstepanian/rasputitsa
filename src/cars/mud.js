import * as THREE from 'three';
import { U, addShared, NOISE3 } from '../world/shared.js';
import { PHONE } from '../game/device.js';
// Mud that builds up on the outside of a car, rain on its paint and drops on its glass.
export const mudState = () => ({ uMud: { value: new THREE.Vector4(0.1, 0.1, 1, 0) }, uMudC: { value: new THREE.Color(0.105, 0.068, 0.042) }, uArch: { value: new THREE.Vector4(1.2, -1.2, 0.8, 0.5) }, uWipe: { value: 0 } }); // amount on the body, on the wheels, how wet, water line

const NOISE = PHONE ? 'float h3(vec3 p){ p=fract(p*.3183099+vec3(.71,.113,.419)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }\n' + NOISE3 : /* glsl */`
float h3(vec3 p){ p=fract(p*.3183099+vec3(.71,.113,.419)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

// The packed car of a phone: the same mud, but the kind of surface comes from the corner it is on, and there is no fine relief.
const one = (f) => { const a = f.indexOf('{ float far=length(vViewPosition)'), b = f.indexOf('gBead=0.; }') + 11; return f.slice(0, a) + `{ gM=gH=gBead=gFilm=0.; if(vK.z>.2){ vec3 p=vL; float n=n3(p*2.7+3.)*.5+n3(p*8.3)*.5,a; if(vK.z>.75){ a=uMud.y; gFilm=uMud.w*(.55+.5*n); gM=smoothstep(.78-a*.90,.90-a*.775,n+.12*smoothstep(.2,.36,length(p.xy)))*smoothstep(0.,.12,a); }
    else { vec2 u=p.xy-vec2(uArch.x-.52,.72),v=p.xy-vec2(uArch.y-.50,.74); float low=smoothstep(1.45,.30,p.y),arch=max(exp(-dot(u,u)*4.2),exp(-dot(v,v)*4.2)),back=smoothstep(uArch.y-.4,uArch.y-.8,p.x)*.35; a=uMud.x*(.10+.95*low+.55*arch+back); gFilm=uMud.w*(.42+.5*low+.45*arch+back*1.3)*(.62+.6*n); gM=smoothstep(.80-a*.62,.90-a*.44,n)*smoothstep(0.,.10,a); gM=max(gM,smoothstep(.93-a*.16,.96-a*.15,n3(p*47.))*smoothstep(.05,.3,a)*.7); }
    gFilm=clamp(gFilm,0.,.86)*(1.-uWet*.8); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.232,.165),gFilm);
    diffuseColor.rgb=mix(diffuseColor.rgb*mix(1.,.86,uWet*.6),uMudC*(.72+.62*n)*mix(1.75,1.,uMud.z),gM*.97); } }` + f.slice(b).replace(/#include <normal_fragment_maps>\s*\{ vec3 vp=[\s\S]*?-g\); \}/, '#include <normal_fragment_maps>').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vK.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vK.y;'); };
export function muddy(src, st, kind = 'body') {
  const m = src.clone(), phys = m.isMeshPhysicalMaterial; m.customProgramCacheKey = () => 'mud-' + kind;
  m.onBeforeCompile = (s) => {
    addShared(s, ['uWet', 'uTime', 'uRain']); if (PHONE) s.uniforms.tNo = U.tNo; Object.assign(s.uniforms, st);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;'); if (kind === 'one') s.vertexShader = s.vertexShader.replace('varying vec3 vL;', 'varying vec3 vL,vK; attribute vec4 aK;').replace('vL=position;', 'vL=position; vK=aK.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}${kind === 'one' ? '\nvarying vec3 vK;' : ''}
      varying vec3 vL; uniform vec4 uMud,uArch; uniform vec3 uMudC; uniform float uWet,uTime,uRain; float gM,gH,gBead,gFilm;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float far=length(vViewPosition),fine=smoothstep(26.,6.,far); vec3 p=vL; float n=n3(p*2.7+3.)*.42+n3(p*8.3)*.33+n3(p*vec3(21.,23.,21.))*.25;
        ${kind === 'wheel' ? 'float r=length(p.xy),a=uMud.y; float k=a*1.25; gM=smoothstep(.78-k*.72,.90-k*.62,n+.12*smoothstep(.2,.36,r))*smoothstep(.0,.12,a);' : `
          float low=smoothstep(1.45,.30,p.y),arch=max(exp(-dot(p.xy-vec2(uArch.x-.52,.72),p.xy-vec2(uArch.x-.52,.72))*4.2),exp(-dot(p.xy-vec2(uArch.y-.50,.74),p.xy-vec2(uArch.y-.50,.74))*4.2)),back=smoothstep(uArch.y-.4,uArch.y-.8,p.x)*.35;
          float a=uMud.x*(.10+.95*low+.55*arch+back); gM=smoothstep(.80-a*.62,.90-a*.44,n)*smoothstep(0.,.10,a);
          float sp=n3(p*47.); gM=max(gM,smoothstep(.93-a*.16,.96-a*.15,sp)*smoothstep(.05,.3,a)*fine*.9);`}
        ${kind === 'wheel' ? 'float df=uMud.w*(.55+.5*n); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.215,.15),clamp(df,0.,.8)*(1.-uWet*.8));' : 'float df=uMud.w*(.42+.5*low+.45*arch+back*1.3)*(.62+.6*n); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.232,.165),clamp(df,0.,.86)*(1.-uWet*.8));'}
        gFilm=clamp(df,0.,1.)*(1.-uWet*.8); gH=gM*(.6+.8*n3(p*36.)*fine); vec3 mc=uMudC*(.72+.62*n3(p*13.+5.))*mix(1.75,1.,uMud.z); diffuseColor.rgb=mix(diffuseColor.rgb*mix(1.,.86,uWet*.6),mc,gM*.97);
        gBead=0.; }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(roughnessFactor,roughnessFactor*.55,uWet*.7),mix(.93,.52,uMud.z),gM); roughnessFactor=mix(roughnessFactor,.95,gFilm*.9);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-gM;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 vp=-vViewPosition,dx=dFdx(vp),dy=dFdy(vp),r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1); vec2 dh=vec2(dFdx(gH),dFdy(gH))*.011; vec3 g=sign(det)*(dh.x*r1+dh.y*r2); normal=normalize(max(abs(det),1e-9)*normal-g); }`);
    if (kind === 'one') s.fragmentShader = one(s.fragmentShader);
    if (phys) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=(1.-gM)*(1.-gFilm*.9);\n#endif');
  };
  return m;
}

// Window glass: rain drops that sit, slide and are swept off the windscreen by the wipers.
export function wetGlass(src, st, screen) {
  const m = src.clone(); m.customProgramCacheKey = () => 'wetglass'; m.onBeforeCompile = (s) => {
    addShared(s, ['uTime', 'uRain']); if (PHONE) s.uniforms.tNo = U.tNo; Object.assign(s.uniforms, st, { uScr: { value: new THREE.Vector4(...screen) } }); // x of the windscreen foot, its height span, wiper reach
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}
      varying vec3 vL; uniform vec4 uMud,uScr; uniform vec3 uMudC; uniform float uTime,uRain,uWipe; float gD; vec2 gDn; float gS;
      vec3 drops(vec2 p,float t,float sz){ vec2 q=p*sz; q.y+=t*.0; vec2 i=floor(q),f=fract(q)-.5; float r=h3(vec3(i,3.)),r2=h3(vec3(i,9.)); vec2 o=vec2(r-.5,r2-.5)*.55; float life=fract(t*(.10+.12*r2)+r*7.),on=step(r,uRain*.85); vec2 d=(f-o)*vec2(1.,.82); float rad=.10+.20*r2*smoothstep(0.,.08,life)*smoothstep(1.,.7,life); float a=smoothstep(rad,rad*.72,length(d))*on; return vec3(d/rad*a,a); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 p=vec2(vL.z,vL.y); bool scr=vL.x>uScr.x; if(!scr)p=vec2(vL.x,vL.y); float t=uTime; float keep=1.; float clean=0.;
          if(scr&&uRain>.05){ // two blades, swinging from the side they are parked on
            float ph=uTime*3.1,sw=.5-.5*cos(ph); for(int k=0;k<2;k++){ vec2 c=vec2(uScr.z<0.?(k==0?-.44:.44):k==0?-uScr.w*.72:uScr.w*.16,uScr.y); vec2 v=(p-c)*vec2(1.,uScr.z<0.?-1.:1.); float r=length(v),a=atan(v.y,v.x); float lim=2.45,cur=mix(.12,lim,sw); if(r<uScr.w*.82&&r>.07&&a>.08&&a<lim+.05){ clean=1.; float since=sin(ph)>0.?(a<cur?acos(clamp(1.-2.*(a-.12)/(lim-.12),-1.,1.)):9.):(a>cur?acos(clamp(1.-2.*(a-.12)/(lim-.12),-1.,1.)):9.); float pa=acos(clamp(1.-2.*(a-.12)/(lim-.12),-1.,1.)),now=mod(ph,6.2832),el=now>pa&&now<6.2832-pa?now-pa:(now<=pa?now+pa:now-(6.2832-pa)); keep=min(keep,clamp(el/6.2832*1.1,0.,1.)); } } }
          vec3 a=drops(p,t,58.),b=drops(p+.37,t*1.2,31.),c=vec3(0.); vec2 sp=vec2(p.x*22.,p.y*3.+t*.9*(.4+h3(vec3(floor(p.x*22.),1.,2.)))); vec2 si=floor(sp),sf=fract(sp)-.5; float sr=h3(vec3(si,4.)); float run=smoothstep(.12,.02,abs(sf.x+.12*sin(sp.y*7.)))*smoothstep(-.5,.3,sf.y)*step(sr,uRain*.22)*(1.-clean); a*=step(.25,keep)*mix(1.,keep,.5); b*=step(.6,keep);
          gDn=a.xy+b.xy+vec2(sf.x*6.*run,0.); gD=clamp(a.z+b.z+run*.6,0.,1.); 
          float n=n3(vL*9.)*.5+n3(vL*31.)*.5; gS=smoothstep(.62,.85,n+uMud.x*.28)*uMud.x*(1.-clean*.96)*(scr?.42:.75); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.70,.74),gD*.5); diffuseColor.rgb=mix(diffuseColor.rgb,uMudC*1.5,gS); float fl=uMud.w*(scr?.10:.34)*(.7+.6*n)*(1.-uRain); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.34,.25),clamp(fl*2.,0.,.8)*(1.-gS)); diffuseColor.a=max(max(max(diffuseColor.a,gD*.34),gS*.9),fl); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.9,gS);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+vec3(gDn.x,gDn.y,0.)*.75);'); };
  return m;
}
