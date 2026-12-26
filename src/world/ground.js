import * as THREE from 'three';
import { U, addShared, LAND, RINGS } from './shared.js';
import { HALF } from './map.js';
import { PHONE } from '../game/device.js';

const Q = 16; // quads along one side of a patch
// The land is drawn as square patches that get finer towards the car, down to 12.5 cm between points, so ruts are real shape.
export class Ground {
  constructor(scene, terrain) {
    this.t = terrain; const p = [], ix = [];
    for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) p.push(i / Q, 0, j / Q);
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = j * (Q + 1) + i, b = a + Q + 1; (i + j) & 1 ? ix.push(a, b, a + 1, a + 1, b, b + 1) : ix.push(a, b, b + 1, a, b + 1, a + 1); }
    const g = (this.geo = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    this.max = 900; this.data = new Float32Array(this.max * 4); this.attr = new THREE.InstancedBufferAttribute(this.data, 4); this.attr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aNode', this.attr);
    this.R0 = { value: 8.6 }; this.mesh = new THREE.Mesh(g, this.material()); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false; if (PHONE) this.mesh.renderOrder = 2; scene.add(this.mesh);
    this.box = new THREE.Box3(); this.fr = new THREE.Frustum(); this.m = new THREE.Matrix4();
  }
  material() {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), R0 = this.R0; m.customProgramCacheKey = () => 'ground';
    m.onBeforeCompile = (s) => {
      addShared(s, ['tH', 'tN', 'tS', 'tD', 'tA', 'tNr', 'uFocus', 'uWet', 'uTime', 'uRain']); if (PHONE) s.uniforms.tNo = U.tNo; s.uniforms.uR0 = R0;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${LAND}\nattribute vec4 aNode; uniform float uR0; varying vec3 vW; varying float vFill;`)
        .replace('#include <beginnormal_vertex>', `
          vec2 gp=aNode.xy+position.xz*aNode.z; float gR=uR0*exp2(aNode.w),gk=clamp((distance(gp,uFocus.xz)/gR-.85)/.11,0.,1.);
          gp-=fract(position.xz*${Q / 2}.)*2.*(aNode.z/${Q}.)*gk; float gy=landH(gp); vFill=0.;
          if(aNode.w<4.5){ float rk=rutK(gp); if(rk>0.){ float d=rut(gp).x*rk,mu=landS(gp).g,fl=fillLevel(mu); vFill=max(0.,fl-d); gy+=max(d,fl); } }
          vec4 gn=landN(gp); vec3 objectNormal=vec3(gn.r*2.-1.,0.,gn.g*2.-1.); objectNormal.y=sqrt(max(0.,1.-dot(objectNormal.xz,objectNormal.xz)));`)
        .replace('#include <begin_vertex>', 'vec3 transformed=vec3(gp.x,gy,gp.y); vW=transformed;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${LAND}\n${RINGS}
        precision highp sampler2DArray; uniform sampler2DArray tA,tNr; uniform float uTime,uRain; varying vec3 vW; varying float vFill; vec3 gWN; float gRough,gAO;
        vec2 dUx,dUy;
        void layer(float L,float k,vec2 uv,float w,float bump,inout vec4 col,inout vec3 nr,inout float ao){ // laid over what is already there, high spots first
          if(w<.015)return; vec4 c=textureGrad(tA,vec3(uv*k,L),dUx*k,dUy*k); c.rgb*=c.rgb; vec4 n=textureGrad(tNr,vec3(uv*k,L),dUx*k,dUy*k);
          float a=clamp((w*1.6-.3+(c.a-col.a)*.55*(1.-abs(w*2.-1.))),0.,1.); a=a*a*(3.-2.*a); col=mix(col,c,a); nr=mix(nr,vec3((n.xy*2.-1.)*bump,n.z),a); ao=mix(ao,n.a,a); }
        float hN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(12.98,78.23)),dot(i+vec2(1,0),vec2(12.98,78.23)),dot(i+vec2(0,1),vec2(12.98,78.23)),dot(i+vec2(1,1),vec2(12.98,78.23))))*43758.5); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }`)
        .replace('#include <map_fragment>', `
          vec2 wp=vW.xz; dUx=dFdx(wp)*.42; dUy=dFdy(wp)*.42; vec2 uv=wp*.42; float far=length(vW-cameraPosition);
          float n0=hN(wp*.9),n1=hN(wp*.13+9.),n2=hN(wp*3.1); vec4 sf=landS(wp+(vec2(n2,n0)-.5)*.9),nm=landN(wp); vec3 N0=vec3(nm.r*2.-1.,0.,nm.g*2.-1.); N0.y=sqrt(max(.02,1.-dot(N0.xz,N0.xz)));
          float canopy=nm.b,rk=rutK(wp); vec2 rt=vec2(0.),dg=vec2(0.); float fl=fillLevel(landS(wp).g);
          if(rk>0.){ const float e=.11; rt=rut(wp); dg=vec2(max(rut(wp+vec2(e,0.)).x,fl)-max(rut(wp-vec2(e,0.)).x,fl),max(rut(wp+vec2(0.,e)).x,fl)-max(rut(wp-vec2(0.,e)).x,fl))/(2.*e)*rk; rt*=rk; }
          vec4 col=textureGrad(tA,vec3(uv,0.),dUx,dUy); col.rgb*=col.rgb; vec4 nb=textureGrad(tNr,vec3(uv,0.),dUx,dUy); vec3 nr=vec3((nb.xy*2.-1.)*.9,nb.z); float ao=nb.a;
          float moss=smoothstep(.42,.75,n1*.75+n0*.35+(1.-canopy)*.42-sf.b*.6-sf.r); layer(1.,.83,uv.yx,moss,.8,col,nr,ao);
          layer(2.,.71,uv+.3,sf.b*(1.-smoothstep(.45,.7,sf.g)*.7),.9,col,nr,ao);
          float muddy=clamp(max(smoothstep(.2,.45,sf.g+n0*.18-.1),rt.y*smoothstep(.06,.2,sf.g)),0.,1.); layer(4.,.62,uv.yx+.1,muddy,1.1,col,nr,ao);
          layer(3.,1.35,uv+.6,sf.r*(1.-rt.y*.35)*smoothstep(-.1,.5,sf.r+n0*.5-.2),1.,col,nr,ao);
          float steep=max(sf.a,smoothstep(.30,.48,1.-N0.y+n0*.1-.05)); if(steep>.02){ vec2 ru=N0.y>.72?wp:abs(N0.x)>abs(N0.z)?vW.zy:vW.xy; ru*=.42; dUx=dFdx(ru); dUy=dFdy(ru); layer(5.,.62,ru,steep,1.3,col,nr,ao); }
          if(far<32.){ // fallen leaves
            float lv=smoothstep(.34,.72,hN(wp*.5+4.)*.62+canopy*.42)*(1.-muddy*.85)*(1.-sf.r*.72)*smoothstep(32.,15.,far); for(int k=0;k<2;k++){ vec2 lc=wp*(k==0?6.3:9.4)+float(k)*3.7,li=floor(lc); vec4 r=fract(sin(vec4(dot(li,vec2(12.98,78.23)),dot(li,vec2(39.34,11.13)),dot(li,vec2(73.15,52.24)),dot(li,vec2(27.16,91.73))))*43758.5);
              if(r.x<lv*.8){ vec2 o=fract(lc)-.5-(r.yz-.5)*.46; float an=r.w*6.28; o=mat2(cos(an),-sin(an),sin(an),cos(an))*o; float m=smoothstep(1.,.78,length(o*vec2(1.,1.8))*3.9); col.rgb=mix(col.rgb,mix(vec3(.40,.25,.035),vec3(.19,.07,.02),r.y)*(.6+.7*r.z),m); } } }
          float macro=.72+.56*hN(wp*.035)*(.6+.8*hN(wp*.21+3.)); vec3 alb=col.rgb*macro*mix(1.12,.72,canopy*(1.-sf.r*.5));
          // Rain: porous ground goes dark, hollows shine.
          float damp=uWet*(.55+.45*smoothstep(.75,.2,col.a))*(1.-canopy*.25); alb*=mix(1.,.52,damp); gRough=mix(nr.z,mix(.62,.2,smoothstep(.45,.15,col.a)*muddy),damp*.75);
          vec3 wn=normalize(vec3(N0.x+nr.x*.75-dg.x,N0.y,N0.z+nr.y*.75-dg.y));
          // Water standing in ruts and holes.
          float dep=rk>0.?max(0.,fl-rut(wp).x)*rk:0.; if(dep>0.){ float wk=smoothstep(.002,.022,dep); vec3 mudw=mix(vec3(.085,.062,.042),vec3(.045,.036,.027),smoothstep(0.,.16,dep)); alb=mix(alb,mix(alb*.6,mudw,smoothstep(0.,.07,dep)),wk); gRough=mix(gRough,.045,wk); vec2 rg=uRain>.02&&far<28.?rings(wp,uTime)*uRain*.35*(1.-far/28.):vec2(0.); wn=normalize(mix(wn,vec3(N0.x+rg.x+(n2-.5)*.012,N0.y,N0.z+rg.y),wk)); ao=mix(ao,1.,wk); }
          gWN=wn; gAO=ao; diffuseColor.rgb=alb*mix(1.,ao,.55);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
        .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gWN,0.)).xyz);')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=gAO*mix(1.,.45,landN(vW.xz).b);');
      if (PHONE) { // the same ground with fewer readings
        const to = (a, b) => { if (!s.fragmentShader.includes(a)) console.error('ground: ' + a.slice(0, 40)); s.fragmentShader = s.fragmentShader.replace(a, () => b); };
        to(/float hN\(vec2 p\)\{.*\n?/.exec(s.fragmentShader)[0], 'uniform sampler2D tNo; float hN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return texture2D(tNo,(i+f+.5)/128.).r; }\n');
        to('rt=rut(wp); dg=vec2(max(rut(wp+vec2(e,0.)).x,fl)-max(rut(wp-vec2(e,0.)).x,fl),max(rut(wp+vec2(0.,e)).x,fl)-max(rut(wp-vec2(0.,e)).x,fl))/(2.*e)*rk;', 'rt=rut(wp); float r0=max(rt.x,fl); if(far<34.) dg=vec2(max(rut(wp+vec2(e,0.)).x,fl)-r0,max(rut(wp+vec2(0.,e)).x,fl)-r0)/e*rk;');
        to('if(far<32.){', 'if(far<18.){'); to('smoothstep(32.,15.,far); for(int k=0;k<2;k++)', 'smoothstep(18.,9.,far)*1.4; for(int k=0;k<1;k++)'); to('wp*(k==0?6.3:9.4)+float(k)*3.7', 'wp*6.9');
        to('float dep=rk>0.?max(0.,fl-rut(wp).x)*rk:0.;', 'float dep=rk>0.?max(0.,fl*rk-rt.x):0.;'); to('landN(vW.xz).b', 'nm.b');
      }
    };
    return m;
  }
  // Choose patches: near ones small, far ones large, hidden ones not at all.
  update(camera, focus) {
    const { t, data, box } = this, fr = this.fr.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), fx = focus.x, fz = focus.z, R0 = this.R0.value; let n = 0;
    const visit = (lv, i, j) => { // level 0 is a 2 m square
      const size = 2 * 2 ** lv, x = i * size - HALF, z = j * size - HALF, L = t.levels[lv], k = j * L.n + i; box.min.set(x, L.lo[k], z); box.max.set(x + size, L.hi[k], z + size); if (!fr.intersectsBox(box)) return;
      const dx = Math.max(x - fx, 0, fx - x - size), dz = Math.max(z - fz, 0, fz - z - size);
      if (lv > 0 && Math.hypot(dx, dz) < R0 * 2 ** (lv - 1)) { visit(lv - 1, i * 2, j * 2); visit(lv - 1, i * 2 + 1, j * 2); visit(lv - 1, i * 2, j * 2 + 1); visit(lv - 1, i * 2 + 1, j * 2 + 1); return; }
      if (n < this.max) { const o = n++ * 4; data[o] = x; data[o + 1] = z; data[o + 2] = size; data[o + 3] = lv; }
    };
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) visit(8, i, j);
    this.geo.instanceCount = n; this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, n * 4); this.attr.needsUpdate = true; this.count = n;
  }
}
