// High-quality still of the current view, made on the visitor's own device.
// The live view stays fast; this adds up many passes: soft shadows cast by the furniture
// (from the ceiling light and the windows), glossy floor reflections and fine edges.
import * as THREE from 'three';
const V=`varying vec3 wp,wn;void main(){vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;wn=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*p;}`;
const FULL='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const distMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{lp:{value:new THREE.Vector3}},vertexShader:V,fragmentShader:'varying vec3 wp,wn;uniform vec3 lp;void main(){gl_FragColor=vec4(distance(wp,lp),0.,0.,1.);}'});
const occMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{lp:{value:new THREE.Vector3},ln:{value:new THREE.Vector3},w:{value:1},lvp:{value:new THREE.Matrix4},sm:{value:null},rect:{value:new THREE.Vector4},seed:{value:0}},vertexShader:V,fragmentShader:`
varying vec3 wp,wn;uniform vec3 lp,ln;uniform float w,seed;uniform mat4 lvp;uniform sampler2D sm;uniform vec4 rect;
void main(){
  if(wp.x<rect.x||wp.x>rect.z||wp.z<rect.y||wp.z>rect.w){gl_FragColor=vec4(1.,1.,0.,1.);return;}
  vec3 n=normalize(gl_FrontFacing?wn:-wn),d=lp-wp;float r=length(d);d/=r;
  float e=w*max(dot(n,d),0.)*max(dot(-d,ln),0.)/max(r*r,.3);
  vec4 p=lvp*vec4(wp+n*.015,1.);vec2 q=p.xy/p.w*.5+.5;
  if(e<=0.||p.w<=0.||q.x<0.||q.y<0.||q.x>1.||q.y>1.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  float a=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy+seed*5.588,vec2(.06711056,.00583715)))),s=0.;
  for(int i=0;i<3;i++){float b=a+float(i)*2.0944;s+=step(r-.03,texture2D(sm,q+vec2(cos(b),sin(b))*.0032).r);}
  gl_FragColor=vec4(e*s/3.,e,0.,1.);
}`});
const oneMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,vertexShader:V,fragmentShader:'void main(){gl_FragColor=vec4(1.,1.,0.,1.);}'});
const addMat=new THREE.ShaderMaterial({uniforms:{t:{value:null},k:{value:1}},vertexShader:FULL,fragmentShader:'uniform sampler2D t;uniform float k;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb;if(any(isnan(c))||any(isinf(c))||!(dot(c,c)<1e8)){c=textureLod(t,v+vec2(.002),0.).rgb;if(!(dot(c,c)<1e8))c=vec3(.5);}gl_FragColor=vec4(min(c,vec3(12.))*k,1.);}',depthTest:false,depthWrite:false,transparent:true,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor});
const endMat=new THREE.ShaderMaterial({uniforms:{c:{value:null},o:{value:null},gain:{value:1},curve:{value:.28}},vertexShader:FULL,fragmentShader:`uniform sampler2D c,o;uniform float gain,curve;varying vec2 v;void main(){vec2 s=texture2D(o,v).rg;float f=(s.r+.0004)/(s.g+.0004);gl_FragColor=vec4(texture2D(c,v).rgb*gain*mix(.13,1.,clamp(f,0.,1.))*1.02,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
vec3 g=gl_FragColor.rgb;g=mix(g,g*g*(3.-2.*g),curve);gl_FragColor.rgb=mix(vec3(dot(g,vec3(.3,.59,.11))),g,1.05);
}`,depthTest:false,depthWrite:false});
const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)),qs=new THREE.Scene(),qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false;qs.add(quad);
const halton=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r};
export const reflection={map:{value:null},mat:{value:new THREE.Matrix4},on:{value:0},seed:{value:0}};

// view: {w,h}, rect: [x0,y0,x1,y1] of the room (plan), windows: [{a:[x,y,z],u:[..],v:[..],n:[..],area}]
export async function renderStill({renderer,scene,camera,shell,items,hide,isFloor,isFlat,view,rect,windows,H,passes=[24,120],progress,stopped}){
  const {w,h}=view,opt={type:THREE.HalfFloatType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};
  const tmp=new THREE.WebGLRenderTarget(w,h,opt),col=new THREE.WebGLRenderTarget(w,h,{...opt,depthBuffer:false}),occ=new THREE.WebGLRenderTarget(w,h,{...opt,depthBuffer:false});
  const sm=new THREE.WebGLRenderTarget(1024,1024,{type:THREE.HalfFloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
  const rs=Math.min(1,1100/Math.max(w,h)),mir=new THREE.WebGLRenderTarget(Math.round(w*rs),Math.round(h*rs),opt);
  const old={rt:renderer.getRenderTarget(),auto:renderer.autoClear,cc:renderer.getClearColor(new THREE.Color),ca:renderer.getClearAlpha(),bg:scene.background};
  const cam=camera.clone(),all=[],casters=new THREE.Scene(),hidden=[];
  const wasBaked=baked.on.value;baked.on.value=0;
  scene.updateMatrixWorld(true);cam.updateMatrixWorld(true);cam.matrixAutoUpdate=false;
  scene.traverse(m=>{if(m.isMesh&&m.material)all.push([m,m.material,m.material.isMeshBasicMaterial?oneMat:occMat])});
  const off=o=>{if(o.visible){o.visible=false;hidden.push(o)}},on=()=>{while(hidden.length)hidden.pop().visible=true};
  const swap=k=>{for(const a of all)a[0].material=a[k]};
  const clear=t=>{renderer.setRenderTarget(t);renderer.setClearColor(0,0);renderer.clear()};
  const add=(from,to,k)=>{quad.material=addMat;addMat.uniforms.t.value=from.texture;addMat.uniforms.k.value=k;renderer.setRenderTarget(to);renderer.autoClear=false;renderer.render(qs,qc);renderer.autoClear=true};
  const jitter=i=>cam.setViewOffset(w,h,halton(i+1,2)-.5,halton(i+1,3)-.5,w,h);
  const nap=()=>new Promise(r=>setTimeout(r));
  try{
    cam.aspect=w/h;renderer.autoClear=true;clear(col);clear(occ);
    // 1. what the floor reflects
    const keep=hide.slice();for(const o of keep)off(o);
    const reflectHidden=[];for(const m of shell.children)if(isFloor(m)&&m.visible){m.visible=false;reflectHidden.push(m)}for(const g of items)if(isFlat(g)&&g.visible){g.visible=false;reflectHidden.push(g)}
    const vc=cam.clone();vc.clearViewOffset();const dir=new THREE.Vector3(0,0,-1).transformDirection(cam.matrixWorld),up=new THREE.Vector3(0,1,0).transformDirection(cam.matrixWorld);
    const pos=new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);const p2=pos.clone();p2.y*=-1;const d2=dir.clone();d2.y*=-1;const u2=up.clone().multiplyScalar(-1);u2.y*=-1;
    vc.matrixAutoUpdate=true;vc.position.copy(p2);vc.up.copy(u2).multiplyScalar(-1);vc.lookAt(p2.clone().add(d2));vc.updateProjectionMatrix();vc.updateMatrixWorld(true);
    renderer.setRenderTarget(mir);renderer.render(scene,vc);for(const o of reflectHidden)o.visible=true;
    reflection.map.value=mir.texture;reflection.mat.value.multiplyMatrices(vc.projectionMatrix,vc.matrixWorldInverse);reflection.on.value=1;
    // 2. the picture itself, many times with tiny shifts
    const [NC,NO]=passes;
    for(let i=0;i<NC;i++){if(stopped())return null;jitter(i);reflection.seed.value=i;renderer.setRenderTarget(tmp);renderer.render(scene,cam);add(tmp,col,1/NC);progress((i+1)/NC*.45);await nap()}
    // 3. furniture shadows, one light point at a time
    swap(2);scene.background=null;const flats=items.filter(isFlat),A=(rect[2]-rect[0])*(rect[3]-rect[1]),NW=windows.length?Math.round(NO*.45):0,NT=NO-NW,sum=windows.reduce((s,x)=>s+x.area,0);
    occMat.uniforms.rect.value.set(rect[0]-.03,-rect[3]-.03,rect[2]+.03,-rect[1]+.03);occMat.uniforms.sm.value=sm.texture;
    const lc=new THREE.PerspectiveCamera(140,1,.04,20),lp=new THREE.Vector3,ln=new THREE.Vector3,furn=items.map(g=>g);
    for(let i=0;i<NO;i++){
      if(stopped())return null;
      const a=halton(i+1,2),b=halton(i+1,3),win=NW&&i%NO*NW%NO<NW;
      if(win){let t=halton(i+1,5)*sum,x=windows[0];for(const q of windows){x=q;if((t-=q.area)<=0)break}lp.set(...x.a).addScaledVector(new THREE.Vector3(...x.u),a).addScaledVector(new THREE.Vector3(...x.v),b);ln.set(...x.n);occMat.uniforms.w.value=3.2*sum/NW}
      else{lp.set(rect[0]+.15+a*(rect[2]-rect[0]-.3),H-.06,-(rect[1]+.15+b*(rect[3]-rect[1]-.3)));ln.set(0,-1,0);occMat.uniforms.w.value=A/NT}
      lc.position.copy(lp);lc.up.set(0,Math.abs(ln.y)>.9?0:1,Math.abs(ln.y)>.9?1:0);lc.lookAt(lp.clone().add(ln));lc.updateMatrixWorld(true);
      distMat.uniforms.lp.value.copy(lp);occMat.uniforms.lp.value.copy(lp);occMat.uniforms.ln.value.copy(ln);occMat.uniforms.lvp.value.multiplyMatrices(lc.projectionMatrix,lc.matrixWorldInverse);occMat.uniforms.seed.value=i;
      // casters: furniture only, flat rugs do not cast
      shell.visible=false;for(const f of flats)f.visible=false;scene.overrideMaterial=distMat;renderer.setRenderTarget(sm);renderer.setClearColor(new THREE.Color(100,100,100),1);renderer.clear();renderer.autoClear=false;renderer.render(scene,lc);renderer.autoClear=true;scene.overrideMaterial=null;shell.visible=true;for(const f of flats)f.visible=true;
      jitter(i);renderer.setRenderTarget(tmp);renderer.setClearColor(new THREE.Color(1,1,0),1);renderer.render(scene,cam);add(tmp,occ,1);
      if(i%6===5){progress(.45+.55*(i+1)/NO);await nap()}
    }
    swap(1);scene.background=old.bg;
    // 4. put together on the canvas and copy it out
    const size=renderer.getSize(new THREE.Vector2),pr=renderer.getPixelRatio();
    renderer.setRenderTarget(null);renderer.setPixelRatio(1);renderer.setSize(w,h,false);
    endMat.uniforms.c.value=col.texture;endMat.uniforms.o.value=occ.texture;quad.material=endMat;renderer.render(qs,qc);
    const blob=await new Promise(r=>renderer.domElement.toBlob(r,'image/jpeg',.93));
    renderer.setPixelRatio(pr);renderer.setSize(size.x,size.y,false);
    return blob;
  }finally{
    swap(1);on();shell.visible=true;scene.overrideMaterial=null;scene.background=old.bg;reflection.on.value=0;reflection.map.value=null;baked.on.value=wasBaked;
    renderer.setRenderTarget(old.rt);renderer.autoClear=old.auto;renderer.setClearColor(old.cc,old.ca);for(const t of[tmp,col,occ,sm,mir])t.dispose();
  }
}

/* ---------- the whole tour in high quality ----------
   bakeTour works out, once, how much light the chosen furniture blocks: for every point of the
   walls and floors (in light-map space) and every vertex of the furniture. After that the visitor walks freely. */
export const baked={map:{value:null},on:{value:0}};
// Sunlight through the windows onto the furniture, and furniture shadows inside the sun patches.
// dir and light were measured from the baked flat (see build/suntest.py); one entry per sunny window.
export const sun={sunS:{value:new THREE.Vector3(-.333,.616,.714).normalize()},sunE:{value:new THREE.Vector3(5.35,4.6,3.67)},sunA:{value:[...Array(6)].map(()=>new THREE.Vector4)},sunB:{value:[...Array(6)].map(()=>new THREE.Vector4)},sunC:{value:[...Array(6)].map(()=>new THREE.Vector4(-1,0,0,0))},sunM:{value:null},sunP:{value:new THREE.Matrix4}};
export function sunWindows(list,rects){ // list: {space:[[side,wall,from,to,sill,head]]}
  let k=0;const S=sun.sunS.value;for(const c of sun.sunC.value)c.x=-1;
  for(const sp in list)for(const [f,p,a0,a1,z0,z1] of list[sp]){const out={N:[0,-1],S:[0,1],E:[1,0],W:[-1,0]}[f];if(out[0]*S.x+out[1]*S.z<.1||k>5)continue;const [x0,y0,x1,y1]=rects[sp],ns=f==='N'||f==='S';
    sun.sunA.value[k].set(ns?a0:-a1,ns?a1:-a0,z0,z1);sun.sunB.value[k].set(x0-.02,-y1-.02,x1+.02,-y0+.02);sun.sunC.value[k].set(ns?0:1,ns?-p:p,(ns?out[1]:out[0])*.2,Math.round((a1-a0)/1.05));k++}
}
export const SUN_GLSL=`uniform vec3 sunS,sunE;uniform vec4 sunA[6],sunB[6],sunC[6];uniform sampler2D sunM;uniform mat4 sunP;
float sunIn(vec3 p){
  for(int i=0;i<6;i++){vec4 a=sunA[i],b=sunB[i],c=sunC[i];if(c.x<-.5||p.x<b.x||p.z<b.y||p.x>b.z||p.z>b.w)continue;
    float s=c.x<.5?sunS.z:sunS.x,p0=c.x<.5?p.z:p.x,q0=c.x<.5?p.x:p.z,k=c.x<.5?sunS.x:sunS.z,v=1.;
    for(int j=0;j<2;j++){float t=(c.y+float(j)*c.z-p0)/s,q=q0+k*t,y=p.y+sunS.y*t,e=.012+t*.01;
      v*=smoothstep(a.x+.05-e,a.x+.05+e,q)*smoothstep(-a.y+.05-e,-a.y+.05+e,-q)*smoothstep(a.z+.05-e,a.z+.05+e,y)*smoothstep(-a.w+.05-e,-a.w+.05+e,-y);
      if(j==0&&c.w>1.5){float m=(q-a.x)/(a.y-a.x)*c.w,d=abs(m-floor(m+.5))*(a.y-a.x)/c.w;if(m>.5&&m<c.w-.5)v*=smoothstep(.03-e,.03+e,d);}}
    if(v>0.)return v;}
  return 0.;
}
float sunFree(vec3 p,vec3 n){vec4 q=sunP*vec4(p+n*.012,1.);vec3 u=q.xyz*.5+.5;float h=6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))),s=0.,d=dot(p,sunS)+.03;
  for(int i=0;i<6;i++){float b=h+float(i)*2.4,l=sqrt((float(i)+.5)/6.);s+=step(texture2D(sunM,u.xy+vec2(cos(b),sin(b))*l*.0016).r,d);}return s/6.;}
`;
const sunMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{S:sun.sunS},vertexShader:'varying vec3 wp;void main(){vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',fragmentShader:'varying vec3 wp;uniform vec3 S;void main(){gl_FragColor=vec4(dot(wp,S),0.,0.,1.);}'});
const LIGHT=`uniform vec3 lp,ln;uniform float w,seed;uniform mat4 lvp;uniform sampler2D sm;uniform vec4 rect;
vec4 lit(vec3 p0,vec3 n){
  vec3 d=lp-p0;float r=length(d);d/=r;float e=w*max(dot(n,d),0.)*max(dot(-d,ln),0.)/max(r*r,.3);
  vec4 p=lvp*vec4(p0+n*.015,1.);vec2 q=p.xy/p.w*.5+.5;
  if(e<=0.||p.w<=0.||q.x<0.||q.y<0.||q.x>1.||q.y>1.)return vec4(0.);
  float a=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy+seed*5.588,vec2(.06711056,.00583715)))),s=0.;
  for(int i=0;i<3;i++){float b=a+float(i)*2.0944;s+=step(r-.03,texture2D(sm,q+vec2(cos(b),sin(b))*.0032).r);}
  return vec4(e*s/3.,e,0.,1.);
}
bool inside(vec3 p){return p.x>rect.x&&p.x<rect.z&&p.z>rect.y&&p.z<rect.w;}`;
const lu={lp:{value:new THREE.Vector3},ln:{value:new THREE.Vector3},w:{value:1},seed:{value:0},lvp:{value:new THREE.Matrix4},sm:{value:null},rect:{value:new THREE.Vector4}};
const ADD={blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,depthTest:false,depthWrite:false,transparent:true};
const uvMat=new THREE.ShaderMaterial({...ADD,side:THREE.DoubleSide,uniforms:lu,vertexShader:'attribute vec2 uv1;varying vec3 wp,wn;void main(){wp=position;wn=normal;gl_Position=vec4(uv1*2.-1.,0.,1.);}',fragmentShader:`varying vec3 wp,wn;${LIGHT}\nvoid main(){if(!inside(wp))discard;gl_FragColor=lit(wp,normalize(wn));}`});
const ptMat=new THREE.ShaderMaterial({...ADD,uniforms:{...lu,size:{value:new THREE.Vector2}},vertexShader:'uniform vec2 size;varying vec3 wp,wn;void main(){wp=position;wn=normal;float i=float(gl_VertexID),y=floor(i/size.x);gl_Position=vec4((vec2(i-y*size.x,y)+.5)/size*2.-1.,0.,1.);gl_PointSize=1.;}',fragmentShader:`varying vec3 wp,wn;${LIGHT}\nvoid main(){if(!inside(wp))discard;gl_FragColor=lit(wp,normalize(wn));}`});
const ratioMat=new THREE.ShaderMaterial({uniforms:{t:{value:null}},vertexShader:FULL,fragmentShader:'uniform sampler2D t;varying vec2 v;void main(){vec2 s=texture2D(t,v).rg;gl_FragColor=s.g<=1e-5?vec4(1.,0.,0.,1.):vec4(clamp((s.r+2e-4)/(s.g+2e-4),0.,1.),1.,0.,1.);}',depthTest:false,depthWrite:false});
// carry values a few texels past the edge of each surface, so no bright seams show in corners
const growMat=new THREE.ShaderMaterial({uniforms:{t:{value:null},px:{value:1}},vertexShader:FULL,fragmentShader:'uniform sampler2D t;uniform float px;varying vec2 v;void main(){vec4 c=texture2D(t,v);if(c.g<.5){float s=0.,n=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec4 q=texture2D(t,v+vec2(i,j)*px);if(q.g>.5){s+=q.r;n+=1.;}}if(n>0.)c=vec4(s/n,1.,0.,1.);}gl_FragColor=c;}',depthTest:false,depthWrite:false});

export async function bakeTour({renderer,scene,shell,items,isFlat,hide,spaces,H,passes=96,size=2048,progress,stopped}){
  const HF={type:THREE.HalfFloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:false},B8={minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:false};
  const old={cc:renderer.getClearColor(new THREE.Color),ca:renderer.getClearAlpha(),bg:scene.background},hidden=[],off=o=>{if(o.visible){o.visible=false;hidden.push(o)}},trash=[];
  const rt=(w,h,o)=>{const t=new THREE.WebGLRenderTarget(w,h,o);trash.push(t);return t};
  const pass=(m,to,clear=true)=>{quad.material=m;renderer.setRenderTarget(to);if(clear){renderer.setClearColor(0,0);renderer.clear()}renderer.autoClear=false;renderer.render(qs,qc);renderer.autoClear=true};
  try{
    scene.updateMatrixWorld(true);
    // walls, floors, ceilings: one draw in light-map space
    const us=new THREE.Scene();for(const m of shell.children)if(m.geometry.attributes.uv1){const c=new THREE.Mesh(m.geometry,uvMat);c.frustumCulled=false;us.add(c)}
    // furniture: every vertex becomes one pixel
    const parts=[];let n=0;for(const g of items)g.traverse(m=>{if(m.isMesh&&m.userData.src){const c=m.geometry.attributes.position.count;parts.push([m,n,c]);n+=c}});
    const P=new Float32Array(n*3),N=new Float32Array(n*3),v=new THREE.Vector3,nm=new THREE.Matrix3;
    for(const [m,o,c] of parts){const p=m.geometry.attributes.position,q=m.geometry.attributes.normal;nm.getNormalMatrix(m.matrixWorld);for(let i=0;i<c;i++){v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).toArray(P,(o+i)*3);if(q)v.fromBufferAttribute(q,i).applyNormalMatrix(nm);else v.set(0,1,0);v.toArray(N,(o+i)*3)}}
    const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(P,3));pg.setAttribute('normal',new THREE.BufferAttribute(N,3));
    const W=1024,R=Math.max(1,Math.ceil(n/W)),pts=new THREE.Points(pg,ptMat),ps=new THREE.Scene();pts.frustumCulled=false;ps.add(pts);ptMat.uniforms.size.value.set(W,R);
    const acc=rt(size,size,HF),pac=rt(W,R,HF),sm=rt(1024,1024,{type:THREE.HalfFloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
    for(const t of[acc,pac]){renderer.setRenderTarget(t);renderer.setClearColor(0,0);renderer.clear()}
    for(const o of hide)off(o);off(shell);for(const g of items)if(isFlat(g))off(g);
    lu.sm.value=sm.texture;const lc=new THREE.PerspectiveCamera(140,1,.04,20),lp=lu.lp.value,ln=lu.ln.value,far=new THREE.Color(100,100,100);scene.background=null;let k=0;
    for(const {rect,windows} of spaces){
      const A=(rect[2]-rect[0])*(rect[3]-rect[1]),NW=windows.length?Math.round(passes*.45):0,NT=passes-NW,sum=windows.reduce((s,x)=>s+x.area,0);
      lu.rect.value.set(rect[0]-.03,-rect[3]-.03,rect[2]+.03,-rect[1]+.03);
      for(let i=0;i<passes;i++){
        if(stopped())return null;
        const a=halton(i+1,2),b=halton(i+1,3);
        if(NW&&i%passes*NW%passes<NW){let t=halton(i+1,5)*sum,x=windows[0];for(const q of windows){x=q;if((t-=q.area)<=0)break}lp.set(...x.a).addScaledVector(new THREE.Vector3(...x.u),a).addScaledVector(new THREE.Vector3(...x.v),b);ln.set(...x.n);lu.w.value=3.2*sum/NW}
        else{lp.set(rect[0]+.15+a*(rect[2]-rect[0]-.3),H-.06,-(rect[1]+.15+b*(rect[3]-rect[1]-.3)));ln.set(0,-1,0);lu.w.value=A/NT}
        lc.position.copy(lp);lc.up.set(0,Math.abs(ln.y)>.9?0:1,Math.abs(ln.y)>.9?1:0);lc.lookAt(lp.clone().add(ln));lc.updateMatrixWorld(true);
        lu.lvp.value.multiplyMatrices(lc.projectionMatrix,lc.matrixWorldInverse);lu.seed.value=i;distMat.uniforms.lp.value.copy(lp);
        scene.overrideMaterial=distMat;renderer.setRenderTarget(sm);renderer.setClearColor(far,1);renderer.clear();renderer.autoClear=false;renderer.render(scene,lc);scene.overrideMaterial=null;
        renderer.setRenderTarget(acc);renderer.render(us,qc);renderer.setRenderTarget(pac);renderer.render(ps,qc);renderer.autoClear=true;
        if(++k%4===0){progress(k/(passes*spaces.length));await new Promise(r=>setTimeout(r))}
      }
    }
    // one shadow picture from the sun, kept for the whole tour
    const sr=new THREE.WebGLRenderTarget(2048,2048,{format:THREE.RedFormat,type:THREE.HalfFloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}),bx=new THREE.Box3();for(const g of items)if(g.visible)bx.expandByObject(g);
    const bs=bx.getBoundingSphere(new THREE.Sphere),oc=new THREE.OrthographicCamera(-bs.radius,bs.radius,bs.radius,-bs.radius,.1,bs.radius*2+2);oc.position.copy(bs.center).addScaledVector(sun.sunS.value,bs.radius+1);oc.lookAt(bs.center);oc.updateMatrixWorld(true);
    scene.overrideMaterial=sunMat;renderer.setRenderTarget(sr);renderer.setClearColor(new THREE.Color(-100,0,0),1);renderer.clear();renderer.autoClear=false;renderer.render(scene,oc);renderer.autoClear=true;scene.overrideMaterial=null;
    // walls: ratio, then grow the edges
    const a=new THREE.WebGLRenderTarget(size,size,B8),b=new THREE.WebGLRenderTarget(size,size,B8);ratioMat.uniforms.t.value=acc.texture;pass(ratioMat,a);growMat.uniforms.px.value=1/size;
    let x=a,y=b;for(let i=0;i<6;i++){growMat.uniforms.t.value=x.texture;pass(growMat,y);[x,y]=[y,x]}y.dispose();
    const z=new THREE.WebGLRenderTarget(size,size,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false});growMat.uniforms.t.value=x.texture;pass(growMat,z);x.dispose();
    // furniture: read back once and keep it as a vertex attribute
    const pr=rt(W,R,B8);ratioMat.uniforms.t.value=pac.texture;pass(ratioMat,pr);const px=new Uint8Array(W*R*4);renderer.readRenderTargetPixels(pr,0,0,W,R,px);pg.dispose();
    const geos=parts.map(([m,o,c])=>{const u=new Uint8Array(c*4);for(let i=0;i<c;i++)u[i*4]=px[(o+i)*4];const g=new THREE.BufferGeometry(),s=m.geometry;for(const k in s.attributes)g.setAttribute(k,s.attributes[k]);g.setIndex(s.index);g.groups=s.groups;s.boundingSphere||s.computeBoundingSphere();g.boundingSphere=s.boundingSphere;g.setAttribute('aOcc',new THREE.BufferAttribute(u,4,true));return[m,s,g]});
    return{rt:z,geos,sun:sr,sunP:new THREE.Matrix4().multiplyMatrices(oc.projectionMatrix,oc.matrixWorldInverse)};
  }finally{while(hidden.length)hidden.pop().visible=true;scene.overrideMaterial=null;scene.background=old.bg;renderer.autoClear=true;renderer.setRenderTarget(null);renderer.setClearColor(old.cc,old.ca);for(const t of trash)t.dispose()}
}

// Live view for the high-quality tour: real floor reflections, finished grading, and extra smoothing while standing still.
export class FineView{
  constructor(renderer){this.r=renderer;this.n=0;this.max=24;this.scale=1}
  resize(w,h){w=Math.round(w*this.scale);h=Math.round(h*this.scale);if(this.w===w&&this.h===h)return;this.free();this.w=w;this.h=h;const o={type:THREE.HalfFloatType};
    this.tmp=new THREE.WebGLRenderTarget(w,h,{...o,samples:4});this.sum=new THREE.WebGLRenderTarget(w,h,{...o,depthBuffer:false});const s=Math.min(.6,1000/Math.max(w,h));this.mir=new THREE.WebGLRenderTarget(Math.round(w*s),Math.round(h*s),o);this.n=0;
    this.one=new THREE.WebGLRenderTarget(1,1);this.r.setRenderTarget(this.one);this.r.setClearColor(new THREE.Color(1,1,1),1);this.r.clear();this.r.setRenderTarget(null)}
  free(){for(const k of['tmp','sum','mir','one']){this[k]?.dispose();this[k]=null}this.w=0;this.vc=null}
  mirror(scene,camera,hide){ // the scene as the floor sees it
    const c=this.vc??=new THREE.PerspectiveCamera;c.copy(camera,false);c.clearViewOffset();const p=new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld),d=new THREE.Vector3(0,0,-1).transformDirection(camera.matrixWorld),u=new THREE.Vector3(0,1,0).transformDirection(camera.matrixWorld);
    p.y*=-1;d.y*=-1;c.up.set(0,1,0);c.position.copy(p);c.lookAt(p.clone().add(d));c.fov=Math.min(150,camera.fov*1.12);c.updateProjectionMatrix();c.updateMatrixWorld(true);
    const off=[];for(const o of hide)if(o.visible){o.visible=false;off.push(o)}reflection.on.value=0;reflection.map.value=this.one.texture;this.r.setRenderTarget(this.mir);this.r.render(scene,c);for(const o of off)o.visible=true;
    reflection.map.value=this.mir.texture;reflection.mat.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);reflection.on.value=1}
  draw(scene,camera,{moving,hide,reflect}){ // returns true while the picture is still getting finer
    const r=this.r;if(moving)this.n=0;if(!moving&&this.n>=this.max)return false;
    if(!this.n){if(reflect)this.mirror(scene,camera,hide);else reflection.on.value=0}
    const v=camera.view&&camera.view.enabled?{...camera.view}:null,fw=v?v.fullWidth:this.w,fh=v?v.fullHeight:this.h,k=fw/this.w;
    if(this.n)camera.setViewOffset(fw,fh,(v?v.offsetX:0)+(halton(this.n,2)-.5)*k,(v?v.offsetY:0)+(halton(this.n,3)-.5)*k,fw,fh);
    reflection.seed.value=this.n;r.setRenderTarget(this.tmp);r.render(scene,camera);
    if(v)camera.setViewOffset(v.fullWidth,v.fullHeight,v.offsetX,v.offsetY,v.width,v.height);else camera.clearViewOffset();
    if(!this.n){r.setRenderTarget(this.sum);r.setClearColor(0,0);r.clear()}
    quad.material=addMat;addMat.uniforms.t.value=this.tmp.texture;addMat.uniforms.k.value=1/this.max;r.setRenderTarget(this.sum);r.autoClear=false;r.render(qs,qc);r.autoClear=true;this.n++;
    r.setRenderTarget(null);quad.material=endMat;endMat.uniforms.c.value=this.sum.texture;endMat.uniforms.o.value=this.one.texture;endMat.uniforms.gain.value=this.max/this.n*1.1;endMat.uniforms.curve.value=.2;r.render(qs,qc);endMat.uniforms.gain.value=1;endMat.uniforms.curve.value=.28;reflection.on.value=0;
    return this.n<this.max}
}
