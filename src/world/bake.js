import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Tiling noise used by every baked surface. `P` is the period in cells.
export const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+17.3)); }
float vnoise(vec2 p,float P){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 a=mod(i,P),b=mod(i+1.,P);
  return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y); }
float fbm(vec2 u,float P){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*vnoise(u*P,P); u+=.137; P*=2.; a*=.5; } return s; }
// Cells with a flat stone in each: x = height of the stone, y = its random shade.
vec2 stones(vec2 u,float P,float fill){ vec2 p=u*P,i=floor(p),f=fract(p); float d1=9.,d2=9.; vec2 id=vec2(0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=h22(mod(i+g,P))*.8+.1; vec2 r=g+o-f; float d=dot(r,r); if(d<d1){d2=d1;d1=d;id=mod(i+g,P);}else if(d<d2)d2=d; }
  float e=sqrt(d2)-sqrt(d1),k=h21(id+3.7); return vec2(k<fill?smoothstep(.02,.32,e)*(.6+.4*h21(id+9.1)):0.,h21(id+5.5)); }
// Short straight pieces lying about: needles, twigs, straw. Returns height, shade.
vec2 sticks(vec2 u,float P,float len,float wid,float seed){ vec2 p=u*P,i=floor(p),f=fract(p); vec2 best=vec2(0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)for(int k=0;k<3;k++){ vec2 g=vec2(x,y),c=mod(i+g,P)+float(k)*31.+seed; vec2 o=h22(c); float a=h21(c+7.7)*6.283; vec2 d=vec2(cos(a),sin(a)),r=f-g-o; float t=clamp(dot(r,d),-len,len); vec2 q=r-d*t; q.x+=sin(t*3.)*.02; float w=wid*(1.-.5*abs(t)/len),m=length(q),h=(1.-smoothstep(w*.4,w,m))*(.45+.55*h21(c+2.2)); if(h>best.x)best=vec2(h,h21(c+4.4)); }
  return best; }
`;

const LAYERS = [
  // 0 forest floor: needles, twigs, scraps of moss
  `float b=fbm(u,6.); vec2 n1=sticks(u,34.,.55,.055,1.),n2=sticks(u,26.,.6,.06,50.),tw=sticks(u,7.,.7,.03,90.); vec2 n3=sticks(u+.27,40.,.6,.06,140.),lf=stones(u+.17,26.,.14); float m=smoothstep(.5,.66,fbm(u+.31,5.)); float fine=fbm(u,40.);
   vec3 c=mix(vec3(.060,.040,.026),vec3(.135,.092,.055),b*.8+fine*.35); c=mix(c,mix(vec3(.17,.095,.042),vec3(.25,.165,.085),n1.y),step(.05,n1.x)*.85); c=mix(c,mix(vec3(.10,.055,.03),vec3(.21,.12,.06),n2.y),step(.08,n2.x)*.8); c=mix(c,mix(vec3(.08,.045,.025),vec3(.24,.15,.075),n3.y),step(.06,n3.x)*.8); c=mix(c,mix(vec3(.20,.12,.03),vec3(.34,.25,.07),lf.y),step(.3,lf.x)*.8);
   vec3 g=mix(vec3(.045,.075,.018),vec3(.13,.17,.045),fine); c=mix(c,g,m*.75*(1.-step(.3,n1.x)*.6)); c=mix(c,vec3(.13,.10,.08)*(.6+tw.y*.8),step(.1,tw.x)); h=b*.35+n1.x*.18+n2.x*.16+tw.x*.35+m*.22+fine*.15; col=c; rough=.93;`,
  // 1 moss and short grass
  `float b=fbm(u,5.),f=fbm(u,48.); vec2 n=sticks(u,42.,.75,.07,4.),n2=sticks(u,30.,.8,.06,24.); vec3 c=mix(vec3(.040,.062,.016),vec3(.115,.145,.038),b*.6+f*.6); c=mix(c,mix(vec3(.10,.14,.035),vec3(.22,.24,.075),n.y),step(.04,n.x)*.7); c=mix(c,mix(vec3(.07,.10,.025),vec3(.26,.22,.09),n2.y*n2.y),step(.05,n2.x)*.55); h=b*.4+f*.3+n.x*.3+n2.x*.3; col=c; rough=.95;`,
  // 2 trodden dirt with small stones
  `float b=fbm(u,4.),f=fbm(u,36.); vec2 s=stones(u,34.,.07),s2=stones(u+.4,70.,.22); vec2 st=sticks(u,9.,.5,.03,7.); vec3 c=mix(vec3(.115,.078,.05),vec3(.235,.172,.115),b*.7+f*.45); c=mix(c,mix(vec3(.20,.17,.14),vec3(.30,.26,.215),s.y),smoothstep(.1,.3,s.x)*.75); c=mix(c,vec3(.27,.225,.175)*(.7+.5*s2.y),smoothstep(.1,.4,s2.x)*.35); c=mix(c,vec3(.2,.14,.08),step(.2,st.x)*.7); h=b*.45+f*.25+s.x*.4+s2.x*.12+st.x*.1; col=c; rough=.9;`,
  // 3 gravel
  `float b=fbm(u,5.),f=fbm(u,50.); vec2 s=stones(u,30.,.45),s2=stones(u+.21,58.,.75),s3=stones(u+.63,110.,.9); vec3 c=mix(vec3(.105,.080,.058),vec3(.165,.130,.098),b); vec3 g1=mix(vec3(.16,.145,.13),vec3(.33,.305,.275),s.y*(.7+.5*f)),g2=mix(vec3(.15,.13,.11),vec3(.29,.26,.225),s2.y),g3=mix(vec3(.13,.11,.09),vec3(.24,.21,.175),s3.y); c=mix(c,g3,step(.15,s3.x)); c=mix(c,g2,step(.2,s2.x)*step(.25,b)); float big=step(.22,s.x)*step(.52,b+f*.2); c=mix(c,g1,big); h=s3.x*.25+s2.x*.35*step(.25,b)+s.x*.65*big+b*.2; col=c*(.8+.4*f); rough=.8;`,
  // 4 mud
  `float b=fbm(u,5.),f=fbm(u,24.),l=pow(fbm(u+vec2(b,f)*.05,12.),1.6); float ck=pow(fbm(u+vec2(f,b)*.03,30.),1.4); vec2 s=stones(u,44.,.07),st=sticks(u,12.,.6,.03,33.); vec3 c=mix(vec3(.050,.033,.020),vec3(.120,.082,.053),l*.9+b*.2+ck*.4); c=mix(c,vec3(.15,.125,.10),step(.25,s.x)*.55); c=mix(c,vec3(.10,.075,.045),step(.2,st.x)*.6); h=l*.75+b*.3+ck*.4+s.x*.12+st.x*.08; col=c; rough=mix(.42,.75,l);`,
  // 5 rock
  `float b=fbm(u,4.),f=fbm(u,30.); vec2 q=u+vec2(b,fbm(u+.5,6.))*.12; float cr=abs(fbm(q,5.)-.5)*2.,l=fbm(vec2(q.x*.5+q.y*.0,q.y*2.),8.); float fr=fbm(q+.21,60.),cr2=abs(fbm(q+.6,14.)-.5)*2.; vec3 c=mix(vec3(.075,.070,.064),vec3(.225,.205,.180),l*.5+f*.3+fr*.35-.08); c*=mix(.4,1.,smoothstep(0.,.10,cr))*mix(.7,1.,smoothstep(0.,.12,cr2)); float li=smoothstep(.55,.7,fbm(u+.77,9.)); c=mix(c,vec3(.15,.155,.10),li*.45); float mo=smoothstep(.58,.68,fbm(u+.13,7.)); c=mix(c,vec3(.06,.085,.022),mo*.7); h=l*.45+smoothstep(0.,.2,cr)*.4+smoothstep(0.,.2,cr2)*.15+fr*.3; col=c; rough=.8;`,
];

// Paints the six ground surfaces on the graphics card: colour with height, and normal with roughness and shade.
export function bakeGround(renderer, size = 1024) {
  const opt = { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping };
  const a = new THREE.WebGLArrayRenderTarget(size, size, LAYERS.length, opt), n = new THREE.WebGLArrayRenderTarget(size, size, LAYERS.length, opt);
  for (const t of [a.texture, n.texture]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(size < 1024 ? 2 : 8, renderer.capabilities.getMaxAnisotropy()); }
  const vs = 'varying vec2 u0; void main(){ u0=uv; gl_Position=vec4(position.xy,0.,1.); }', quad = new FullScreenQuad(), old = renderer.getRenderTarget();
  LAYERS.forEach((body, i) => {
    const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: `precision highp float; varying vec2 u0; ${NOISE} void main(){ vec2 u=u0; vec3 col; float h,rough; ${body} gl_FragColor=vec4(sqrt(clamp(col,0.,1.)),clamp(h*.85,0.,1.)); }`, toneMapped: false });
    quad.material = m; renderer.setRenderTarget(a, i); quad.render(renderer); m.dispose();
  });
  LAYERS.forEach((body, i) => {
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: a.texture }, e: { value: 1 / size } }, vertexShader: vs, toneMapped: false, fragmentShader: `precision highp float; precision highp sampler2DArray; varying vec2 u0; uniform sampler2DArray t; uniform float e; ${NOISE}
      float H(vec2 u){ return texture(t,vec3(u,${i}.)).a; } void main(){ vec2 u=u0; vec3 col; float h,rough; { ${body} }
      vec2 d=vec2(H(u-vec2(e,0.))-H(u+vec2(e,0.)),H(u-vec2(0.,e))-H(u+vec2(0.,e)))*${(3.2 * size) / 1024}; float s=0.; for(int k=0;k<8;k++){ float a=float(k)*.785; s+=H(u+vec2(cos(a),sin(a))*e*7.); } float ao=clamp(1.-(s/8.-H(u))*2.2,.25,1.);
      vec3 nn=normalize(vec3(d*2.,1.)); gl_FragColor=vec4(nn.xy*.5+.5,rough,ao); }` });
    quad.material = m; renderer.setRenderTarget(n, i); quad.render(renderer); m.dispose();
  });
  renderer.setRenderTarget(old); quad.dispose(); return { albedo: a.texture, normal: n.texture };
}

// Ripples for water: a tiling normal map.
export function bakeRipples(renderer, size = 512) {
  const rt = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 u0; void main(){ u0=uv; gl_Position=vec4(position.xy,0.,1.); }', toneMapped: false, fragmentShader: `precision highp float; varying vec2 u0; ${NOISE}
    float H(vec2 u){ float s=0.,a=.5,P=6.; for(int i=0;i<5;i++){ float n=vnoise(u*P+float(i)*3.,P); s+=a*(1.-abs(n*2.-1.)); a*=.52; P*=2.; } return s; }
    void main(){ float e=1./${size}.; vec2 d=vec2(H(u0-vec2(e,0.))-H(u0+vec2(e,0.)),H(u0-vec2(0.,e))-H(u0+vec2(0.,e)))*9.; gl_FragColor=vec4(normalize(vec3(d,1.))*.5+.5,H(u0)); }` });
  const q = new FullScreenQuad(m), old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); q.render(renderer); renderer.setRenderTarget(old); q.dispose(); m.dispose(); rt.texture.anisotropy = 4; return rt.texture;
}
