import * as THREE from 'three';
import {GLTFLoader} from './lib/GLTFLoader.js';
import {HDRLoader} from './lib/HDRLoader.js';
import {MeshoptDecoder} from './lib/meshopt_decoder.module.js';
import {CATALOG,CATS,MATS,STYLES} from './data.js';
import {ROOMS,OPENINGS,BLOCKS,FURN,WINDOWS} from './plan.js';
import {renderStill,reflection,baked,bakeTour,FineView,sun,sunWindows,SUN_GLSL} from './hq.js';
import {LIGHT_MAX} from './light.js';

// Plan coordinates: x = east, y = north, metres. In three.js: (x, height, -y).
const $=id=>document.getElementById(id), rad=d=>d*Math.PI/180, clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const H=3, EYE=1.5, W=14.4, D=9.6;
const CAT=new Map(CATALOG.map((r,i)=>[r[0],{i,id:r[0],cat:r[1],color:r[2],w:r[3],h:r[4],d:r[5]}]));
const BYCAT={};for(const r of CATALOG)(BYCAT[r[1]]??=[]).push(r[0]);
const MAT=new Map(MATS.map((m,i)=>[m[0],{i,id:m[0],name:m[1],use:m[2],tex:m[3],size:m[4],rough:m[5],color:m[6],bump:m[7]}]));
const FLAT=['rug','runner'], WALL=['art','mirror'], TOP=['tablelamp','planter'], BACK=['sofa','armchair','bed','night','storage','shelf','desk','majlis','mirror','art'], HOLD=['table','side','coffee','night','storage','desk'];
// Which other categories to offer next to the piece's own
const NEAR={sofa:['sofa','majlis','armchair','ottoman'],majlis:['majlis','sofa','armchair'],armchair:['armchair','ottoman','stool','dining'],dining:['dining','armchair','office','stool'],office:['office','dining','armchair'],ottoman:['ottoman','stool','armchair','coffee'],stool:['stool','ottoman','dining'],coffee:['coffee','side','ottoman'],side:['side','coffee','night','planter'],night:['night','side'],table:['table','desk'],desk:['desk','table','storage'],storage:['storage','shelf','desk'],shelf:['shelf','storage'],floorlamp:['floorlamp','plant','planter'],plant:['plant','planter','floorlamp'],planter:['planter','tablelamp','plant'],tablelamp:['tablelamp','planter'],art:['art','mirror'],mirror:['mirror','art'],rug:['rug','runner'],runner:['runner','rug'],bed:['bed'],pendant:['pendant']};
const COLORS={'كريمي':'#efe5d2','بيج':'#d8c3a2','أبيض':'#fafafa','رمادي':'#9a9a98','أسود':'#262626','بني':'#7a4f33','خشبي فاتح':'#d2a872','أزرق':'#3f6285','أخضر':'#4f7057','أحمر':'#9c3a30','أصفر':'#d9ab3a','وردي':'#e0a9a4','ذهبي':'#c29b52'};
const ROOM=Object.fromEntries(ROOMS.map(r=>[r[0],{id:r[0],name:r[1],x0:r[2],y0:r[3],x1:r[4],y1:r[5],vx:r[6],vy:r[7],yaw:r[8]}]));
// The living and dining rooms are one open space
const SPACE=r=>r==='din'?'liv':r;
const RECT=Object.fromEntries(Object.values(ROOM).map(r=>[r.id,[r.x0,r.y0,r.x1,r.y1]]));RECT.liv=RECT.din=[0,0,9.6,4.6];
const roomAt=(x,y)=>{for(const r of Object.values(ROOM))if(x>=r.x0-.1&&x<=r.x1+.1&&y>=r.y0-.1&&y<=r.y1+.1)return r.id;return null};
const SLOTS={curtain:['الستارة','T'],door:['الأبواب','K'],tv_panel:['جدار التلفزيون','WC'],tv_unit:['وحدة التلفزيون','K'],slats:['شرائح الخشب','K'],wardrobe:['دواليب الملابس','K'],kit_low:['خزائن المطبخ السفلية','K'],kit_up:['خزائن المطبخ العلوية','K'],counter:['سطح المطبخ','C'],vanity:['خزائن المغاسل','K']};
const FIXED={metal:['#8d7f6a',.35,.8],steel:['#b4b3b1',.55,.75],frame:['#2b2826',.5,0],sill:['#e8e2d8',.4,0],black:['#161616',.35,0],blk:['#161616',.35,0],screen:['#07080a',.12,0],white:['#f0eeea',.4,0],ceramic:['#f7f6f3',.12,0],terr:['#a06043',.8,0],marble:['#efece6',.18,0],ceil:['#f4f1ec',.95,0],jamb:['#e4dccf',.8,0],floor:['#cfc6b8',.3,0]};

/* ---------- state ---------- */
let uid=1, state, undo=[];
const initial=()=>({m:{...STYLES[0].m},it:FURN.map(f=>({u:uid++,role:f[0],id:f[1],x:f[2],y:f[3],r:f[4],z:f[5]}))});
const pack=s=>JSON.stringify({m:s.m,it:s.it.map(i=>[i.role||0,i.id,+i.x.toFixed(2),+i.y.toFixed(2),Math.round(i.r),+i.z.toFixed(2)])});
const unpack=t=>{const s=JSON.parse(t);return{m:s.m,it:s.it.filter(i=>CAT.has(i[1])).map(i=>({u:uid++,role:i[0]||null,id:i[1],x:+i[2],y:+i[3],r:+i[4],z:+i[5]}))}};
const b64=t=>btoa(unescape(encodeURIComponent(t))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=t=>decodeURIComponent(escape(atob(t.replace(/-/g,'+').replace(/_/g,'/'))));
function restore(){
  try{const h=location.hash.match(/^#d-(.+)/);if(h)return unpack(unb64(h[1]))}catch{}
  try{const s=localStorage.getItem('tour1');if(s)return unpack(s)}catch{}
  return initial();
}
const clone=s=>({m:{...s.m},it:s.it.map(i=>({...i}))});
function save(){try{localStorage.setItem('tour1',pack(state))}catch{}$('btnUndo').disabled=!undo.length}
function remember(){undo.push(clone(state));if(undo.length>60)undo.shift()}

/* ---------- files ---------- */
async function getBin(path){const r=await fetch(path);if(!r.ok)throw Error(path+' '+r.status);return r.arrayBuffer()}

/* ---------- renderer ---------- */
const canvas=$('view');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.42;
const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(62,1,.05,80);camera.rotation.order='YXZ';
const paper=new THREE.Color('#d9cdbf'),sky=(()=>{const c=document.createElement('canvas');c.width=8;c.height=256;const g=c.getContext('2d'),l=g.createLinearGradient(0,0,0,256);l.addColorStop(0,'#8fbbe6');l.addColorStop(.46,'#e6f0f8');l.addColorStop(.5,'#efe9e0');l.addColorStop(.56,'#d9cbb5');l.addColorStop(1,'#c9ad86');g.fillStyle=l;g.fillRect(0,0,8,256);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.mapping=THREE.EquirectangularReflectionMapping;return t})();
scene.background=sky;scene.backgroundIntensity=1.5;
let dirty=true;const touch=()=>{dirty=true};
const maxAniso=Math.min(8,renderer.capabilities.getMaxAnisotropy());
const texLoader=new THREE.TextureLoader(), texCache=new Map();
function tex(name,srgb){
  if(!texCache.has(name))texCache.set(name,new Promise(ok=>texLoader.load(name.startsWith('blob:')?name:`t/${name}.webp`,t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=maxAniso;if(srgb)t.colorSpace=THREE.SRGBColorSpace;ok(t)},undefined,()=>{texCache.delete(name);ok(null)})));
  return texCache.get(name);
}

/* ---------- shell with baked light ---------- */
const env={}, slots={}, shell=new THREE.Group();let lightTex, ceilParts=[], shellHits=[];
const PROBE={liv:[2.6,2.3],din:[7.2,2.3]};for(const r of Object.values(ROOM))PROBE[r.id]??=[(r.x0+r.x1)/2,(r.y0+r.y1)/2];
const roomOfSlot=n=>{const m=n.match(/^(?:floor|wall|curtain)_([a-z]+)/);return m?m[1]:/^(kit|counter|steel|floor$)/.test(n)?'kit':/^(wardrobe)/.test(n)?'mas':/^(tv|screen|slats)/.test(n)?'liv':/^(vanity|ceramic|marble|white)/.test(n)?'bat':'cor'};
// Diffuse light comes from the bake; the room probe only adds reflections, corrected for the room's box.
const IBL=THREE.ShaderChunk.envmap_physical_pars_fragment
  .replace('return PI * envMapColor.rgb * envMapIntensity;','return vec3(0.0);')
  .replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',`reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
   vec3 bA=(boxMax-vWPos)/reflectVec, bB=(boxMin-vWPos)/reflectVec, bM=max(bA,bB);float bT=max(min(min(bM.x,bM.y),bM.z),0.0);
   reflectVec=normalize(vWPos+reflectVec*bT-boxPos);`)
  .replace('return envMapColor.rgb * envMapIntensity;',`if(rfOn>.5&&vWPos.y<.01&&vWPos.y>-.01){ // still picture: the floor mirrors the real furniture
   vec4 q=rfMat*vec4(vWPos,1.0);float a=6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy+rfSeed*5.588,vec2(.06711,.005837))));vec3 m=vec3(0.0);
   for(int i=0;i<6;i++){float b=a+float(i)*2.4,l=sqrt((float(i)+.5)/6.0);m+=min(texture2D(rfMap,q.xy/q.w*.5+.5+vec2(cos(b),sin(b)*1.8)*l*(.004+roughness*roughness*.35)).rgb,vec3(4.0))/6.0;}
   return mix(min(m,vec3(4.0)),envMapColor.rgb,smoothstep(.45,.7,roughness));}
   return envMapColor.rgb * envMapIntensity;`);
function shellMaterial(room,flat){
  const m=new THREE.MeshStandardMaterial({roughness:.8,envMap:env[room],lightMap:lightTex,lightMapIntensity:LIGHT_MAX*Math.PI});
  const BK='#include <lights_fragment_maps>\nif(bkOn>.5){float k=mix(.13,1.,texture2D(bkMap,vLightMapUv).r);irradiance*=k;radiance*=mix(.45,1.,k);vec3 sn=inverseTransformDirection(geometryNormal,viewMatrix);float sd=dot(sn,sunS);if(sd>.02){float si=sunIn(bkP);if(si>.0){vec3 low=irradiance*.32;irradiance=max(low,irradiance-sunE*sd*si*(1.-sunFree(bkP,sn)));}}}';
  m.onBeforeCompile=s=>{SAFE(s);Object.assign(s.uniforms,sun,{bkMap:baked.map,bkOn:baked.on});s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 bkP;').replace('#include <project_vertex>','#include <project_vertex>\nbkP=(modelMatrix*vec4(transformed,1.0)).xyz;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 bkP;uniform sampler2D bkMap;uniform float bkOn;\n'+SUN_GLSL).replace('#include <lights_fragment_maps>',BK)};
  m.customProgramCacheKey=()=>'flat';
  if(!flat){
    const base=m.onBeforeCompile;
    const [a,b,c,d]=RECT[room],p=PROBE[room],u={boxMin:{value:new THREE.Vector3(a,0,-d)},boxMax:{value:new THREE.Vector3(c,H,-b)},boxPos:{value:new THREE.Vector3(p[0],1.3,-p[1])},rfMap:reflection.map,rfMat:reflection.mat,rfOn:reflection.on,rfSeed:reflection.seed};
    m.onBeforeCompile=s=>{base(s);Object.assign(s.uniforms,u);
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWPos;').replace('#include <project_vertex>','#include <project_vertex>\nvWPos=(modelMatrix*vec4(transformed,1.0)).xyz;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWPos;uniform vec3 boxMin,boxMax,boxPos;uniform sampler2D rfMap;uniform mat4 rfMat;uniform float rfOn,rfSeed;').replace('#include <envmap_physical_pars_fragment>',IBL)};
    m.customProgramCacheKey=()=>'shell';
  }
  return m;
}
function worldUV(g){
  const p=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.abs(n.getX(i)),b=Math.abs(n.getY(i)),c=Math.abs(n.getZ(i));
    if(b>=a&&b>=c){uv[2*i]=x;uv[2*i+1]=-z}else if(a>c){uv[2*i]=z;uv[2*i+1]=y}else{uv[2*i]=x;uv[2*i+1]=y}}
  g.setAttribute('uv1',g.attributes.uv);g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
}
async function loadShell(gl){
  const pm=new THREE.PMREMGenerator(renderer),hdr=new HDRLoader();
  await Promise.all(Object.keys(ROOM).map(async k=>{const h=hdr.parse(await getBin(`light_${k}.hdr`)),t=new THREE.DataTexture(h.data,h.width,h.height,THREE.RGBAFormat,h.type);t.minFilter=t.magFilter=THREE.LinearFilter;t.flipY=true;t.needsUpdate=true;t.mapping=THREE.EquirectangularReflectionMapping;env[k]=pm.fromEquirectangular(t).texture;t.dispose()}));
  pm.dispose();
  lightTex=await texLoader.loadAsync('light.webp');lightTex.flipY=false;lightTex.channel=1;lightTex.colorSpace=THREE.SRGBColorSpace;lightTex.anisotropy=2;
  const g=await gl.parseAsync(await getBin('shell.glb'),'');
  const parts=[];g.scene.updateMatrixWorld(true);g.scene.traverse(o=>o.isMesh&&parts.push(o));
  for(const o of parts){
    const slot=o.material.name.replace(/\.\d+$/,'').replace(/\d{3}$/,s=>o.material.name.includes('.')?s:'');o.geometry.applyMatrix4(o.matrixWorld);
    const mesh=new THREE.Mesh(o.geometry);mesh.matrixAutoUpdate=false;mesh.userData.slot=slot;
    const S=(c,x={})=>new THREE.MeshBasicMaterial({color:c,...x});
    if(slot==='led')mesh.material=S('#fff',{toneMapped:true}),mesh.material.color.setRGB(3.2,2.5,1.7);
    else if(slot==='lampm')mesh.material=S('#fff'),mesh.material.color.setRGB(3,2.6,2);
    else if(slot==='glass')continue;
    else if(slot==='sheer'){ // folds: thinner where the cloth faces us, denser where it turns away
      const n=o.geometry.attributes.normal,c=new Float32Array(n.count*4);for(let i=0;i<n.count;i++){const f=Math.max(Math.abs(n.getX(i)),Math.abs(n.getZ(i))),t=1-Math.min(1,(1-f)*3.2);c.set([.8+.25*t,.79+.24*t,.76+.23*t,.62-.3*t],i*4)}
      o.geometry.setAttribute('color',new THREE.BufferAttribute(c,4));mesh.material=S('#fff',{transparent:true,vertexColors:true,side:THREE.DoubleSide,depthWrite:false});mesh.material.onBeforeCompile=s=>{SAFE(s);s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','diffuseColor*=clamp(vColor,vec4(.7,.7,.7,.3),vec4(1.05,1.05,1.05,.64));')}}
    else if(slot==='mirror')mesh.material=new THREE.MeshStandardMaterial({color:'#fff',metalness:1,roughness:.03,envMap:env.bat});
    else if(slot==='outer')mesh.material=S('#b9a68f');
    else if(slot==='walltop')mesh.material=S('#5b4335');
    else{
      worldUV(o.geometry);const room=roomOfSlot(slot);
      mesh.material=shellMaterial(room,/^(ceil|jamb|door|frame|sill|metal|black|blk|ceramic|marble|vanity|white|terr)/.test(slot));
      if(slot.startsWith('curtain')){ // the baked light sits on the window side of the cloth, so soften it and let the folds do the shading
        const m=mesh.material,base=m.onBeforeCompile;m.side=THREE.DoubleSide;m.customProgramCacheKey=()=>'curtain';
        m.onBeforeCompile=s=>{base(s);s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_maps>','#include <lights_fragment_maps>\n{vec3 cn=inverseTransformDirection(geometryNormal,viewMatrix);irradiance=clamp(irradiance,vec3(1.7,1.62,1.5),vec3(2.5,2.42,2.3))*(.62+.38*max(abs(cn.x)*step(abs(cn.z),abs(cn.x)),pow(max(abs(cn.z),abs(cn.x)),3.)));}')};
      }
      const f=FIXED[slot];if(f){mesh.material.color.set(f[0]);mesh.material.roughness=f[1];mesh.material.metalness=f[2]}
      (slots[slot]??=[]).push(mesh);
    }
    if(slot==='ceil'||slot==='led'||slot==='lampm')ceilParts.push(mesh);
    mesh.userData.outer=slot==='outer';
    if(slot!=='ceil'&&slot!=='walltop'&&slot!=='sheer')shellHits.push(mesh);
    shell.add(mesh);
  }
  scene.add(shell);
}
const matOf=slot=>{for(let s=slot;s;s=s.includes('_')?s.slice(0,s.lastIndexOf('_')):'')if(state.m[s])return state.m[s];return null};
const customs=new Map();
async function paint(slot){
  const id=matOf(slot),m=MAT.get(id)||customs.get(id);if(!m||!slots[slot])return;
  const [map,nor]=await Promise.all([tex(m.tex,true),m.bump?tex(m.tex+'_n'):null]);
  if(matOf(slot)!==id)return;
  for(const mesh of slots[slot]){const a=mesh.material,had=!!a.map+2*!!a.normalMap;
    a.map=view(map,m.size);a.normalMap=view(nor,m.size);a.color.set(m.color||'#fff');a.roughness=m.rough;if(nor)a.normalScale.setScalar(m.tex==='plaster'?.18:m.color?.5:.9);
    if(had!==!!a.map+2*!!a.normalMap)a.needsUpdate=true}
  touch();
}
const views=new Map(); // one tiling size per finish, so a texture can be shared
function view(t,size){if(!t)return null;const k=t.uuid;if(!views.has(k)){t.repeat.setScalar(1/size);views.set(k,t)}return t}
const paintAll=()=>Promise.all(Object.keys(slots).map(paint));

/* ---------- furniture ---------- */
const gltf=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), models=new Map(), items=new Map(), group=new THREE.Group();scene.add(group);
function model(id){
  let e=models.get(id);
  if(!e){e={used:0};e.p=getBin(`m/${id}.glb`).then(b=>gltf.parseAsync(b,'')).then(g=>{
      const o=g.scene;o.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(o);
      o.position.set(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);e.h=b.max.y-b.min.y;e.w=b.max.x-b.min.x;e.d=b.max.z-b.min.z;
      const root=new THREE.Group();root.add(o);root.traverse(m=>{if(m.isMesh){m.material.side=m.material.side;for(const k of['map','normalMap'])if(m.material[k])m.material[k].anisotropy=maxAniso}});
      e.root=root;if(![...FLAT,...WALL,'pendant'].includes(CAT.get(id).cat))e.shadow=contact(root,e);return e});
    e.p.catch(()=>models.delete(id));models.set(id,e)}
  e.used=performance.now();return e.p;
}
function trim(){ // free the pieces that are no longer in the flat (phone memory)
  const live=new Set(state.it.map(i=>i.id)),idle=[...models].filter(([k,e])=>e.root&&!live.has(k)).sort((a,b)=>a[1].used-b[1].used);
  for(const [k,e] of idle.slice(0,Math.max(0,idle.length-10))){e.root.traverse(m=>{if(m.isMesh){m.geometry.dispose();for(const v of Object.values(m.material))v?.isTexture&&v.dispose();m.material.dispose()}});e.shadow?.rt.dispose();for(const [q,c] of roomMats)if(q.startsWith(k+'|')){c.dispose();roomMats.delete(q)}models.delete(k)}
}
// Soft shadow where a piece meets the floor: seen from below, then blurred
const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)),qScene=new THREE.Scene(),qCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);qScene.add(quad);
const nearMat=new THREE.ShaderMaterial({vertexShader:'varying float h;void main(){vec4 p=modelMatrix*vec4(position,1.);h=p.y;gl_Position=projectionMatrix*viewMatrix*p;}',fragmentShader:'varying float h;void main(){float a=clamp(1.-h/.55,0.,1.);gl_FragColor=vec4(0.,0.,0.,.22+.78*a*a);}',side:THREE.DoubleSide});
const blurMat=new THREE.ShaderMaterial({uniforms:{t:{value:null},d:{value:new THREE.Vector2}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D t;uniform vec2 d;varying vec2 v;void main(){float s=0.,w=0.;for(int i=-8;i<=8;i++){float k=exp(-float(i*i)/28.);s+=k*texture2D(t,v+d*float(i)).a;w+=k;}gl_FragColor=vec4(0.,0.,0.,s/w);}',depthTest:false,depthWrite:false});
const tmpRT=new THREE.WebGLRenderTarget(128,128);
function contact(root,e){
  const pad=.28,w=e.w+2*pad,d=e.d+2*pad,rt=new THREE.WebGLRenderTarget(128,128),s=new THREE.Scene();s.add(root);s.overrideMaterial=nearMat;
  const c=new THREE.OrthographicCamera(-w/2,w/2,d/2,-d/2,0,e.h+.1);c.position.y=-.02;c.up.set(0,0,-1);c.lookAt(0,1,0);
  const old=renderer.getRenderTarget(),tm=renderer.toneMapping,cc=renderer.getClearColor(new THREE.Color),ca=renderer.getClearAlpha();renderer.toneMapping=THREE.NoToneMapping;renderer.setClearColor(0,0);
  renderer.setRenderTarget(rt);renderer.clear();renderer.render(s,c);
  quad.material=blurMat;
  for(const r of[.045,.02])for(const [a,b,x,y] of[[rt,tmpRT,r/w,0],[tmpRT,rt,0,r/d]]){blurMat.uniforms.t.value=a.texture;blurMat.uniforms.d.value.set(x,y);renderer.setRenderTarget(b);renderer.clear();renderer.render(qScene,qCam)}
  renderer.setRenderTarget(old);renderer.toneMapping=tm;renderer.setClearColor(cc,ca);s.remove(root);
  const g=new THREE.PlaneGeometry(w,d);g.rotateX(-Math.PI/2);const p=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,.5-p.getX(i)/w,.5-p.getZ(i)/d);
  return{rt,g,m:new THREE.MeshBasicMaterial({map:rt.texture,transparent:true,depthWrite:false,opacity:.62,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})};
}
const roomMats=new Map();
// a triangle seen edge-on can give a broken normal; use the plain one so no black dots show
function SAFE(s){s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nif(!(dot(normal,normal)>.25&&dot(normal,normal)<4.))normal=nonPerturbedNormal;if(!(dot(normal,normal)>.25&&dot(normal,normal)<4.))normal=normalize(vViewPosition);').replace('#include <opaque_fragment>','if(any(isnan(outgoingLight))||any(isinf(outgoingLight)))outgoingLight=diffuseColor.rgb*.6;outgoingLight=max(outgoingLight,vec3(0.));\n#include <opaque_fragment>')}
function litMat(id,m,room){const k=`${id}|${m.uuid}|${room}`;if(!roomMats.has(k)){const c=m.clone();c.envMap=env[room];c.envMapIntensity=1.25;if(/lamp|pendant/.test(CAT.get(id).cat)&&!id.startsWith('lx_')){c.emissive=new THREE.Color('#ffe2bd');c.emissiveMap=c.map;c.emissiveIntensity=.55}c.onBeforeCompile=s=>{SAFE(s);Object.assign(s.uniforms,sun,{bkOn:baked.on});s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aOcc;varying float vOcc;varying vec3 bkP;').replace('#include <project_vertex>','#include <project_vertex>\nbkP=(modelMatrix*vec4(transformed,1.0)).xyz;').replace('#include <begin_vertex>','#include <begin_vertex>\nvOcc=aOcc.x;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vOcc;varying vec3 bkP;uniform float bkOn;\n'+SUN_GLSL).replace('#include <lights_fragment_maps>','#include <lights_fragment_maps>\nif(bkOn>.5){float k=mix(.13,1.,vOcc);iblIrradiance*=k;radiance*=mix(.3,1.,k);vec3 sn=inverseTransformDirection(geometryNormal,viewMatrix);float sd=dot(sn,sunS);if(sd>.02){float si=sunIn(bkP);if(si>0.0)irradiance+=sunE*sd*si*sunFree(bkP,sn);}}')};
  c.customProgramCacheKey=()=>'furniture';roomMats.set(k,c)}return roomMats.get(k)}
const catOf=i=>CAT.get(i.id).cat;
function size(i){const c=CAT.get(i.id),q=Math.abs(Math.round(i.r/90))%2;return q?[c.d,c.w]:[c.w,c.d]}
function support(i){ // lamps and vases stand on whatever is under them
  let z=0;for(const o of state.it){if(o===i||!HOLD.includes(catOf(o)))continue;const [w,d]=size(o),h=CAT.get(o.id).h;if(h<1.3&&Math.abs(o.x-i.x)<w/2&&Math.abs(o.y-i.y)<d/2)z=Math.max(z,h)}return z}
function place(i){
  const n=items.get(i.u);if(!n)return;const c=catOf(i);if(TOP.includes(c))i.z=support(i);
  const e=models.get(n.id);let y=i.z;if(WALL.includes(c))y=i.z-(e?.h||0)/2;else if(c==='pendant')y=H-(e?.h||0);else if(!TOP.includes(c))y=0;
  n.g.position.set(i.x,y+(c==='runner'?.002:0),-i.y);n.g.rotation.y=rad(i.r);
  const room=roomAt(i.x,i.y)||n.room||'liv';if(room!==n.room){n.room=room;n.g.traverse(m=>{if(m.isMesh&&m.userData.src)m.material=litMat(n.id,m.userData.src,room)})}
}
async function show(i){ // the old piece stays until the new one is ready, so the swap never leaves a hole
  const e=await model(i.id),live=state.it.find(x=>x.u===i.u);if(!live||live.id!==i.id)return;
  const old=items.get(i.u);if(old?.id===i.id)return place(live);
  const g=new THREE.Group(),r=e.root.clone(true);r.traverse(m=>{if(m.isMesh){m.userData.src=m.material;m.userData.u=i.u}});g.add(r);
  if(e.shadow){const s=new THREE.Mesh(e.shadow.g,e.shadow.m);s.position.y=TOP.includes(catOf(i))?.003:.02;s.renderOrder=1;s.raycast=()=>{};s.userData.contact=true;g.add(s)}
  if(old)group.remove(old.g);items.set(i.u,{id:i.id,g,room:null});group.add(g);place(live);for(const o of state.it)if(TOP.includes(catOf(o)))place(o);
  if(sel===i.u)mark();grid=null;touch();
}
async function sync(tick){
  for(const [u,n] of items)if(!state.it.some(i=>i.u===u)){group.remove(n.g);items.delete(u)}
  await Promise.all(state.it.map(i=>show(i).then(tick,()=>tick?.())));trim();grid=null;touch();
}

/* ---------- walking ---------- */
const C=.1,NX=W/C|0,NY=D/C|0;let grid=null;
function buildGrid(){
  const g=new Uint8Array(NX*NY),fill=(a,b,c,d,v)=>{for(let y=Math.max(0,Math.ceil(b/C-.5));y<=Math.min(NY-1,Math.floor(d/C-.5));y++)for(let x=Math.max(0,Math.ceil(a/C-.5));x<=Math.min(NX-1,Math.floor(c/C-.5));x++)g[y*NX+x]=v},p=.24;
  for(const k in RECT){const [a,b,c,d]=RECT[k];fill(a+p,b+p,c-p,d-p,1)}
  const door=()=>{for(const [a,b,c,d] of OPENINGS)c-a>d-b?fill(a+.2,b-.35,c-.2,d+.35,1):fill(a-.35,b+.2,c+.35,d-.2,1)};door();
  for(const [a,b,c,d] of BLOCKS)fill(a-.15,b-.15,c+.15,d+.15,0);
  for(const i of state.it){const c=catOf(i);if([...FLAT,...WALL,...TOP,'pendant'].includes(c))continue;const [w,d]=size(i),q=.14;fill(i.x-w/2-q,i.y-d/2-q,i.x+w/2+q,i.y+d/2+q,0)}
  return grid=g;
}
const cell=(x,y)=>[clamp(x/C|0,0,NX-1),clamp(y/C|0,0,NY-1)];
function nearest(x,y,max=25){const g=grid||buildGrid(),[cx,cy]=cell(x,y);let best=null,bd=1e9;for(let j=-max;j<=max;j++)for(let i=-max;i<=max;i++){const a=cx+i,b=cy+j,d=i*i+j*j;if(d<bd&&a>=0&&b>=0&&a<NX&&b<NY&&g[b*NX+a]){const r=roomAt((a+.5)*C,(b+.5)*C),t=roomAt(x,y);if(t&&SPACE(r)!==SPACE(t)&&d>9)continue;bd=d;best=[a,b]}}return best}
function route(x0,y0,x1,y1){
  const g=grid||buildGrid(),s=nearest(x0,y0),t=nearest(x1,y1);if(!s||!t)return null;
  const N=NX*NY,S=s[1]*NX+s[0],T=t[1]*NX+t[0],cost=new Float32Array(N).fill(1e9),from=new Int32Array(N).fill(-1),heap=[[0,S]];cost[S]=0;
  const h=k=>Math.hypot(k%NX-t[0],(k/NX|0)-t[1]);
  const push=e=>{let i=heap.push(e)-1;while(i){const p=i-1>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}},pop=()=>{const r=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){let a=2*i+1;if(a>=heap.length)break;if(a+1<heap.length&&heap[a+1][0]<heap[a][0])a++;if(heap[i][0]<=heap[a][0])break;[heap[a],heap[i]]=[heap[i],heap[a]];i=a}}return r};
  while(heap.length){const [,k]=pop();if(k===T)break;const x=k%NX,y=k/NX|0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){if(!i&&!j)continue;const a=x+i,b=y+j,q=b*NX+a;if(a<0||b<0||a>=NX||b>=NY||!g[q]||(i&&j&&(!g[y*NX+a]||!g[b*NX+x])))continue;const c=cost[k]+(i&&j?1.414:1);if(c<cost[q]){cost[q]=c;from[q]=k;push([c+h(q),q])}}}
  if(from[T]<0&&S!==T)return null;
  const p=[];for(let k=T;k>=0;k=from[k])p.unshift([(k%NX+.5)*C,((k/NX|0)+.5)*C]);
  const free=(a,b)=>{const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.05);for(let i=0;i<=n;i++){const [u,v]=cell(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n);if(!g[v*NX+u])return false}return true};
  const out=[[x0,y0]];let i=0;while(i<p.length-1){let j=p.length-1;while(j>i+1&&!free(p[i],p[j]))j--;out.push(p[j]);i=j}if(out.length<2)out.push(p[0]);return out;
}

/* ---------- camera ---------- */
const eye={x:5.2,y:3.85,yaw:118,pitch:-5,fov:62}, vel={yaw:0,pitch:0};let walk=null,turn=null,top=null,lift=0,liftTo=0,shiftX=0,shiftTo=0;
const wide=()=>innerWidth>=820, calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const norm=a=>((a+180)%360+360)%360-180, ease=t=>t*t*(3-2*t);
const heading=(dx,dy)=>Math.atan2(-dx,dy)*180/Math.PI; // yaw 0 looks north, +90 west
const baseFov=()=>innerWidth<innerHeight?82:60;
function go(x,y,{yaw=null,pitch=-5,max=3.4,done}={}){
  const p=route(eye.x,eye.y,x,y);turn=null;vel.yaw=vel.pitch=0;
  if(!p){eye.x=x;eye.y=y;if(yaw!=null)eye.yaw=yaw;touch();return done?.()}
  let len=0;const L=[0];for(let i=1;i<p.length;i++)L.push(len+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));
  if(len<.05){if(yaw!=null)look(yaw,pitch);return done?.()}
  walk={p,L,len,t:0,T:calm?.01:clamp(len/2.1,.55,max),yaw,pitch,done,y0:eye.yaw,far:len>1.1};touch();
}
function at(w,s){let i=1;while(i<w.L.length-1&&w.L[i]<s)i++;const a=w.p[i-1],b=w.p[i],f=clamp((s-w.L[i-1])/(w.L[i]-w.L[i-1]||1),0,1);return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]}
function look(yaw,pitch=eye.pitch,T=.45){turn={a:eye.yaw,b:eye.yaw+norm(yaw-eye.yaw),p:eye.pitch,q:clamp(pitch,-70,60),t:0,T:calm?.01:T};touch()}
function step(dt){
  let busy=false;
  if(walk){busy=true;const w=walk;w.t=Math.min(1,w.t+dt/w.T);const s=ease(w.t)*w.len,q=at(w,s);eye.x=q[0];eye.y=q[1];
    if(w.far||w.yaw!=null){const f=at(w,Math.min(w.len,s+.9)),k=1-Math.exp(-dt*5);let want=Math.hypot(f[0]-q[0],f[1]-q[1])>.25?heading(f[0]-q[0],f[1]-q[1]):null;if(w.yaw!=null&&w.t>.62)want=w.yaw;if(want!=null){eye.yaw+=norm(want-eye.yaw)*k;eye.pitch+=(w.pitch-eye.pitch)*k}}
    if(w.t>=1){walk=null;if(w.yaw!=null&&Math.abs(norm(w.yaw-eye.yaw))>1)look(w.yaw,w.pitch,.35);w.done?.()}}
  if(turn){busy=true;turn.t=Math.min(1,turn.t+dt/turn.T);const k=ease(turn.t);eye.yaw=turn.a+(turn.b-turn.a)*k;eye.pitch=turn.p+(turn.q-turn.p)*k;if(turn.t>=1)turn=null}
  if(!ptr.size&&(Math.abs(vel.yaw)>.5||Math.abs(vel.pitch)>.5)){busy=true;eye.yaw+=vel.yaw*dt;eye.pitch=clamp(eye.pitch+vel.pitch*dt,-75,65);const k=Math.exp(-dt*5);vel.yaw*=k;vel.pitch*=k}
  if(keys.size&&!top){busy=true;const v=1.9*dt,a=rad(eye.yaw);let f=(keys.has('f')-keys.has('b'))*v,s=(keys.has('r')-keys.has('l'))*v;if(keys.has('tl'))eye.yaw+=80*dt;if(keys.has('tr'))eye.yaw-=80*dt;
    const nx=eye.x-Math.sin(a)*f+Math.cos(a)*s,ny=eye.y+Math.cos(a)*f+Math.sin(a)*s,g=grid||buildGrid(),ok=(x,y)=>{const [u,w]=cell(x,y);return g[w*NX+u]};if(ok(nx,ny)){eye.x=nx;eye.y=ny}else if(ok(nx,eye.y))eye.x=nx;else if(ok(eye.x,ny))eye.y=ny}
  for(const [v,t,s] of[[lift,liftTo,x=>lift=x],[shiftX,shiftTo,x=>shiftX=x]])if(Math.abs(v-t)>.5){busy=true;s(v+(t-v)*(calm?1:1-Math.exp(-dt*9)))}else if(v!==t){s(t);busy=true}
  if(top&&top.k!==top.to){busy=true;top.k=top.to?Math.min(1,top.k+dt/.8):Math.max(0,top.k-dt/.6);if(!top.k&&!top.to){top=null;roof(true)}}
  return busy;
}
function topPose(){ // dollhouse: whole flat from above, turned to fit a phone
  const tall=innerWidth<innerHeight,c=camera,vf=rad(38),as=innerWidth/innerHeight,w=(tall?D:W)+1.2,h=(tall?W:D)+(tall?2.6:3.2);
  const dist=Math.max(w/2/Math.tan(vf/2)/as,h/2/Math.tan(vf/2))/top.zoom+1.5,tilt=.2;
  const cx=W/2+top.px,cz=-D/2+top.pz+(tall?0:.7),up=tall?new THREE.Vector3(-1,0,0):new THREE.Vector3(0,0,-1);
  return{pos:new THREE.Vector3(cx,dist,cz).addScaledVector(up,-dist*tilt),target:new THREE.Vector3(cx,0,cz),up,fov:38};
}
const qa=new THREE.Quaternion,qb=new THREE.Quaternion,m4=new THREE.Matrix4;
function aim(){
  camera.up.set(0,1,0);camera.position.set(eye.x,EYE,-eye.y);camera.rotation.set(rad(eye.pitch),rad(eye.yaw),0);camera.fov=eye.fov;
  if(top){const k=ease(top.k),t=topPose();qa.copy(camera.quaternion);qb.setFromRotationMatrix(m4.lookAt(t.pos,t.target,t.up));camera.quaternion.copy(qa).slerp(qb,k);camera.position.lerp(t.pos,k);camera.fov+=(t.fov-camera.fov)*k}
  const w=innerWidth,h=innerHeight;if(lift||shiftX)camera.setViewOffset(w,h,Math.round(shiftX),Math.round(lift),w,h);else camera.clearViewOffset();
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
function roof(on){scene.background=on?sky:paper;scene.backgroundIntensity=on?1.5:1;for(const m of ceilParts)m.visible=on;for(const i of state.it)if(catOf(i)==='pendant'){const n=items.get(i.u);if(n)n.g.visible=on}touch()}
function setTop(on){
  if(on===!!(top&&top.to))return;close();walk=turn=null;$('btnTop').setAttribute('aria-pressed',on);
  if(on){top={k:0,to:1,zoom:1,px:0,pz:0};roof(false);say('اضغط أي مكان وتنزل له')}else if(top)top.to=0;touch();
}
let last=0,room=null,paused=true; // paused while the photographed tour is showing
function frame(t){
  if(still.busy||paused)return requestAnimationFrame(frame);
  const dt=Math.min(.05,(t-last)/1000||.016);last=t;const busy=step(dt);
  if(fine.on&&!(busy||dirty)&&!document.hidden)fine.view.draw(scene,camera,{moving:false,hide:fine.hide,reflect:!top});
  if(busy||dirty){dirty=false;aim();if(fine.on)fineMove(dt);else renderer.render(scene,camera);tags();const r=roomAt(eye.x,eye.y);if(r&&r!==room){room=r;$('where').textContent=ROOM[r].name;for(const b of $('rooms').children){const on=b.dataset.r===r;b.setAttribute('aria-pressed',on);if(on)b.parentNode.scrollTo({left:b.offsetLeft-b.parentNode.clientWidth/2+b.clientWidth/2,behavior:'smooth'})}}}
  requestAnimationFrame(frame);
}
function resize(){renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;eye.fov=baseFov();if(fine.on)fine.view.resize(canvas.width,canvas.height);if(panel)fit();touch()}
addEventListener('resize',resize);

// Room names over the dollhouse
const names=Object.values(ROOM).map(r=>{const e=document.createElement('span');e.className='tag';e.textContent=r.name.replace('غرفة النوم','نوم').replace('حمام','حمام');document.body.insertBefore(e,$('top'));return[e,r]});
function tags(){const on=!!top&&top.k>.98&&!panel;for(const [e,r] of names){e.hidden=!on;if(on){const p=v0.set((r.x0+r.x1)/2,.2,-(r.id==='kit'||r.id==='wc'||r.id==='bat'?r.y1-1.1:r.id==='cor'?5.5:(r.y0+r.y1)/2)).project(camera);e.style.transform=`translate(${(p.x+1)/2*innerWidth}px,${(1-p.y)/2*innerHeight}px) translate(-50%,-50%)`}}}
const v0=new THREE.Vector3;

/* ---------- picking and dragging ---------- */
const ray=new THREE.Raycaster,ptr=new Map,keys=new Set;let down=null,pinch=0,drag=null;
const cast=(x,y)=>{aim();ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},camera)};
function hit(x,y){
  cast(x,y);const a=ray.intersectObjects([...items.values()].filter(n=>n.g.visible).map(n=>n.g),true)[0],b=ray.intersectObjects(shellHits.filter(m=>!(top&&m.userData.outer)),false)[0];
  if(a&&(!b||a.distance<b.distance+.03)){
    const u=a.object.userData.u,i=state.it.find(i=>i.u===u);
    return i&&{item:i,point:a.point,rug:FLAT.includes(catOf(i))}}
  return b&&{slot:b.object.userData.slot,point:b.point};
}
canvas.addEventListener('pointerdown',e=>{
  canvas.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);stopShow();
  if(ptr.size===1){vel.yaw=vel.pitch=0;down={x:e.clientX,y:e.clientY,t:performance.now(),moved:false,lt:performance.now()};
    if(sel){const h=hit(e.clientX,e.clientY);if(h?.item?.u===sel)drag={i:h.item,p:h.point,ox:h.item.x-h.point.x,oy:h.item.y+h.point.z,oz:h.item.z-h.point.y,moved:false}}}
  else{drag=null;down=null;pinch=spread()}
});
const spread=()=>{const [a,b]=[...ptr.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])};
canvas.addEventListener('pointermove',e=>{
  const p=ptr.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];ptr.set(e.pointerId,[e.clientX,e.clientY]);
  if(ptr.size===2){const s=spread();if(pinch)zoom(s/pinch);pinch=s;return}
  if(!down)return;if(!down.moved&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<9)return;
  if(!down.moved){down.moved=true;walk=turn=null}
  if(drag)return dragTo(e.clientX,e.clientY);
  if(top){if(top.k<1)return;const t=topPose(),s=2*t.pos.y*Math.tan(rad(19))/innerHeight,tall=innerWidth<innerHeight;if(tall){top.px-=dy*s;top.pz+=dx*s}else{top.px-=dx*s;top.pz-=dy*s}top.px=clamp(top.px,-W/2,W/2);top.pz=clamp(top.pz,-D/2,D/2);return touch()}
  const k=eye.fov/innerHeight*1.15,now=performance.now(),dt=Math.max(8,now-down.lt)/1000;down.lt=now;eye.yaw+=dx*k;eye.pitch=clamp(eye.pitch+dy*k,-75,65);
  vel.yaw=vel.yaw*.6+dx*k/dt*.4;vel.pitch=vel.pitch*.6+dy*k/dt*.4;touch();
});
const up=e=>{
  if(!ptr.delete(e.pointerId))return;const d=down;
  if(ptr.size)return;down=null;pinch=0;
  if(drag){const q=drag;drag=null;if(q.moved){grid=null;save();vel.yaw=vel.pitch=0;return}}
  if(d&&performance.now()-d.lt>90)vel.yaw=vel.pitch=0;
  if(d&&!d.moved&&e.type==='pointerup'&&performance.now()-d.t<600)tap(d.x,d.y);
};
canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
function zoom(k){if(top){top.zoom=clamp(top.zoom*k,.8,4)}else eye.fov=clamp(eye.fov/k,28,baseFov()+12);touch()}
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0011))},{passive:false});
// Walking is the default: a tap never opens anything. Only the change button makes taps select.
let editing=false;
function setEdit(on){
  if(on)fineOff();editing=on;document.body.classList.toggle('arm',on);$('btnEdit').setAttribute('aria-pressed',on);$('hint').hidden=!on;
  $('btnEditT').textContent=on?'رجوع للمشي':'تغيير';if(on){stopShow();walk=null}touch();
}
function tap(x,y){
  const h=hit(x,y);if(!h)return;
  const px=h.point.x,py=-h.point.z,s=h.slot;
  if(editing){
    if(h.item)return h.item.u===sel?null:pick(h.item);
    if(!s||s==='floor')return;
    if(s.startsWith('floor')||s.startsWith('wall_')||SLOTS[s.split('_')[0]]||SLOTS[s])material(s);
    return;
  }
  if(top){const n=nearest(px,py);if(!n)return;eye.x=(n[0]+.5)*C;eye.y=(n[1]+.5)*C;const r=roomAt(eye.x,eye.y);if(r){const R=ROOM[r],a=heading((R.x0+R.x1)/2-eye.x,(R.y0+R.y1)/2-eye.y);eye.yaw=Math.hypot((R.x0+R.x1)/2-eye.x,(R.y0+R.y1)/2-eye.y)>.6?a:R.yaw}eye.pitch=-6;return setTop(false)}
  if(h.rug||s?.startsWith('floor')){if(nearest(px,py)){ring(px,py);go(px,py)}return}
  // furniture and walls: walk towards them but stop far enough back to see them
  const d=Math.hypot(px-eye.x,py-eye.y),keep=1.7,yaw=heading(px-eye.x,py-eye.y);
  if(d<keep+.4)return look(yaw,-5);
  const k=(d-keep)/d,x1=eye.x+(px-eye.x)*k,y1=eye.y+(py-eye.y)*k,n=nearest(x1,y1);if(!n)return look(yaw,-5);
  ring(x1,y1);go(x1,y1,{yaw:heading(px-(n[0]+.5)*C,py-(n[1]+.5)*C)});
}
const plane=new THREE.Plane,v3=new THREE.Vector3;
function dragTo(x,y){
  const i=drag.i,c=catOf(i);cast(x,y);
  if(!drag.moved){drag.moved=true;remember()}
  if(WALL.includes(c)){
    const a=rad(i.r),n=v3.set(Math.sin(a),0,Math.cos(a)).clone();plane.setFromNormalAndCoplanarPoint(n,drag.p);const p=ray.ray.intersectPlane(plane,v3);if(!p)return;
    const [x0,y0,x1,y1]=RECT[roomAt(i.x,i.y)||'liv'],s=CAT.get(i.id),alongX=Math.abs(n.z)>.5;
    if(alongX)i.x=clamp(p.x+drag.ox,x0+s.w/2,x1-s.w/2);else i.y=clamp(-p.z+drag.oy,y0+s.w/2,y1-s.w/2);
    i.z=clamp(p.y+drag.oz,s.h/2+.1,H-s.h/2-.08);
  }else{
    plane.set(v3.set(0,1,0),-drag.p.y);const p=ray.ray.intersectPlane(plane,new THREE.Vector3);if(!p||p.distanceTo(camera.position)>16&&!top)return;
    put(i,p.x+drag.ox,-p.z+drag.oy);
  }
  place(i);for(const o of state.it)if(o!==i&&TOP.includes(catOf(o))){const z=o.z;place(o);if(z!==o.z)touch()}mark();touch();
}
function put(i,x,y,snap=true){ // keep it inside a room and let it click onto a nearby wall
  const r=roomAt(x,y)||roomAt(i.x,i.y)||'liv',[x0,y0,x1,y1]=RECT[r],[w,d]=size(i),t=snap&&!TOP.includes(catOf(i))&&catOf(i)!=='pendant'?.12:0,g=.015;
  const fix=(v,a,b,s)=>{if(b-a<=s)return(a+b)/2;const lo=a+s/2+g,hi=b-s/2-g;return v<lo+t?lo:v>hi-t?hi:v};i.x=fix(x,x0,x1,w);i.y=fix(y,y0,y1,d);
}
// Tap feedback and selection frame
const ringM=new THREE.Mesh(new THREE.RingGeometry(.13,.18,40).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:'#fff',transparent:true,depthWrite:false}));ringM.visible=false;ringM.renderOrder=3;scene.add(ringM);
function ring(x,y){const n=nearest(x,y);if(!n)return;ringM.position.set((n[0]+.5)*C,.045,-(n[1]+.5)*C);ringM.visible=true;const t0=performance.now(),f=()=>{const k=(performance.now()-t0)/700;ringM.material.opacity=1-k;ringM.scale.setScalar(1+k);touch();k<1?requestAnimationFrame(f):ringM.visible=false};f()}
const frameG=new THREE.Group;frameG.visible=false;scene.add(frameG);const frameM=new THREE.MeshBasicMaterial({color:'#e8683a',depthTest:false,transparent:true});
for(let i=0;i<4;i++){const m=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),frameM);m.renderOrder=5;m.raycast=()=>{};frameG.add(m)}
function mark(){
  const i=state.it.find(i=>i.u===sel);frameG.visible=!!i;if(!i)return;const c=CAT.get(i.id),wall=WALL.includes(c.cat),w=c.w+.1,d=(wall?c.h:c.d)+.1,t=.018;
  const n=items.get(i.u);frameG.position.copy(n?n.g.position:v3.set(i.x,0,-i.y));frameG.rotation.set(0,rad(i.r),0);const b=frameG.children;
  const set=(m,x,y,z,a,q,s)=>{m.position.set(x,y,z);m.scale.set(a,q,s)};
  if(wall){const y=c.h/2;set(b[0],0,y-d/2,.03,w,t,t);set(b[1],0,y+d/2,.03,w,t,t);set(b[2],-w/2,y,.03,t,d,t);set(b[3],w/2,y,.03,t,d,t)}
  else{const y=c.cat==='pendant'?0:.03;set(b[0],0,y,-d/2,w,t,t);set(b[1],0,y,d/2,w,t,t);set(b[2],-w/2,y,0,t,t,d);set(b[3],w/2,y,0,t,t,d)}
}

/* ---------- edit panel ---------- */
let sel=null,panel=null,back=null;
const el=(t,p={},...k)=>{const e=document.createElement(t);for(const a in p)a.startsWith('aria')?e.setAttribute(a.replace('aria','aria-').toLowerCase(),p[a]):a==='style'?Object.assign(e.style,p[a]):e[a]=p[a];e.append(...k);return e};
const icon=d=>{const t=document.createElement('template');t.innerHTML=`<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;return t.content.firstChild};
const btn=(txt,fn,d)=>el('button',{onclick:fn},...(d?[icon(d)]:[]),txt);
function fit(){const s=$('sheet');if(s.hidden){liftTo=shiftTo=0;return}if(wide()){liftTo=0;shiftTo=-192}else{shiftTo=0;liftTo=Math.min(s.offsetHeight,innerHeight*.5)/2}touch()}
function open(kind){if(!editing)setEdit(true);if(!panel&&!top)back={x:eye.x,y:eye.y,yaw:eye.yaw,pitch:eye.pitch};panel=kind;document.body.classList.add('edit');$('sheet').classList.remove('big');$('sheet').hidden=false;stopShow()}
function close(){ // back to walking, on the exact spot the visitor was standing on
  setEdit(false);if(!panel)return;panel=null;sel=null;mark();document.body.classList.remove('edit');$('sheet').hidden=true;fit();
  if(back&&!top){const b=back;if(Math.hypot(b.x-eye.x,b.y-eye.y)>.05)go(b.x,b.y,{yaw:b.yaw,pitch:b.pitch,max:.9});else look(b.yaw,b.pitch)}back=null;touch();
}
function faceTo(x,y,z,s){
  if(top)return;let d=Math.hypot(x-eye.x,y-eye.y);const need=clamp(s*(wide()?1.05:1.3)+.5,1.2,4);
  let ex=eye.x,ey=eye.y;if(d<need*.8){ // step back so the whole piece is in view
    let best=null,bs=-1;const g=grid||buildGrid();for(let a=0;a<24;a++)for(const q of[need,need*.85]){const nx=x+Math.cos(a/12*Math.PI)*q,ny=y+Math.sin(a/12*Math.PI)*q,r=roomAt(nx,ny);if(!r||SPACE(r)!==SPACE(roomAt(x,y)||r))continue;const [u,v]=cell(nx,ny);if(!g[v*NX+u])continue;const sc=q*2-Math.hypot(nx-eye.x,ny-eye.y);if(sc>bs||!best){bs=sc;best=[nx,ny]}}
    if(best){[ex,ey]=best;d=Math.hypot(x-ex,y-ey)}}
  const yaw=heading(x-ex,y-ey),pitch=Math.atan2(z-EYE,d)*180/Math.PI;
  if(ex!==eye.x)go(ex,ey,{yaw,pitch,max:.9});else look(yaw,pitch);
}
function pick(i){
  open('item');sel=i.u;tab=catOf(i);tint=null;drawItem();fit();mark();
  const c=CAT.get(i.id),z=WALL.includes(c.cat)?i.z:c.cat==='pendant'?H-c.h/2:i.z+c.h/2;faceTo(i.x,i.y,z,Math.max(c.w,c.d,c.h));
  neighbours(i);
}
let tab=null,tint=null;
const list=()=>BYCAT[tab].filter(id=>!tint||CAT.get(id).color===tint);
function thumb(id){const c=CAT.get(id),n=BYCAT[c.cat].indexOf(id),rows=Math.ceil(BYCAT[c.cat].length/8);return{backgroundImage:`url(th/${c.cat}.webp)`,backgroundPosition:`${n%8/7*100}% ${rows>1?(n/8|0)/(rows-1)*100:0}%`}}
const metres=v=>v.toFixed(2).replace(/0$/,'');
function cells(ids,cur,fn){
  const g=$('shGrid');g.replaceChildren(...ids.map(id=>{const c=CAT.get(id),b=el('button',{className:'cell',ariaPressed:id===cur,ariaLabel:`${CATS[c.cat]} ${c.color}`},el('i',{style:thumb(id)}),el('span',{textContent:`${metres(c.w)} م`}));b.dataset.id=id;b.onclick=()=>fn(id,b);return b}));
  const on=g.querySelector('[aria-pressed=true]');if(on)on.scrollIntoView({inline:'center',block:'nearest'});else g.scrollTo(0,0);
}
function chips(cats,redraw){
  const cs=[...new Set(BYCAT[tab].map(id=>CAT.get(id).color).filter(Boolean))];
  $('shChips').replaceChildren(...(cats.length>1?cats.map(c=>el('button',{textContent:CATS[c],ariaPressed:c===tab,onclick(){tab=c;tint=null;redraw()}})):[]),...(cats.length>1&&cs.length>1?[el('hr')]:[]),
    ...(cs.length>1?cs.map(c=>el('button',{className:'dot',ariaPressed:c===tint,ariaLabel:c,title:c,onclick(){tint=tint===c?null:c;redraw()}},el('i',{style:{background:COLORS[c]||'#ccc'}}))):[]));
}
function drawItem(){
  const i=state.it.find(i=>i.u===sel);if(!i)return close();const c=CAT.get(i.id),L=list();
  $('shTitle').textContent=CATS[c.cat];$('shSub').textContent=`${metres(c.w)} × ${metres(WALL.includes(c.cat)?c.h:c.d)} م${c.color?' · '+c.color:''} · ${BYCAT[c.cat].length} خيار`;
  const T=[btn('السابق',()=>jump(-1),'m10 6 6 6-6 6'),btn('التالي',()=>jump(1),'m14 6-6 6 6 6')];
  if(!WALL.includes(c.cat)&&c.cat!=='pendant')T.push(btn('لفّ',()=>edit(i,()=>{i.r=(i.r+(FLAT.includes(c.cat)||c.cat==='majlis'||c.cat==='bed'?90:45))%360;put(i,i.x,i.y,false)}),'M20 11a8 8 0 1 0-2 6M20 5v6h-6'));
  T.push(btn('كرّر',()=>{remember();const n={...i,u:uid++,role:null};const s=size(i);WALL.includes(c.cat)?(Math.abs(Math.sin(rad(i.r)))<.5?n.x+=c.w+.1:n.y+=c.w+.1):put(n,i.x+s[0]+.1>RECT[roomAt(i.x,i.y)||'liv'][2]-s[0]/2?i.x-s[0]-.1:i.x+s[0]+.1,i.y);state.it.push(n);show(n).then(()=>pick(n));save()},'M9 9h11v11H9zM5 15H4V4h11v1'));
  T.push(btn('احذف',()=>{remember();state.it=state.it.filter(x=>x!==i);sync();save();close();say('حذفناها. تقدر تتراجع من السهم فوق')},'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'));
  $('shTools').replaceChildren(...T);chips(NEAR[c.cat]||[c.cat],drawItem);cells(L,i.id,(id,b)=>swap(id,b));
}
function edit(i,fn){remember();fn();place(i);for(const o of state.it)if(TOP.includes(catOf(o)))place(o);mark();grid=null;save();touch()}
function reseat(i,id){ // a deeper sofa grows away from the wall, not into it
  const a=CAT.get(i.id),b=CAT.get(id),r=rad(i.r);i.id=id;
  if(BACK.includes(b.cat)&&BACK.includes(a.cat)){const k=(b.d-a.d)/2;i.x+=Math.sin(r)*k;i.y-=Math.cos(r)*k}
  if(!WALL.includes(b.cat)&&i.r%90===0)put(i,i.x,i.y,false);
}
async function swap(id,b){
  const i=state.it.find(i=>i.u===sel);if(!i||i.id===id)return;
  remember();reseat(i,id);save();const g=$('shGrid');for(const x of g.children)x.setAttribute('aria-pressed',x===b);b?.classList.add('wait');
  try{await show(i)}catch{say('ما قدرنا نحمّل القطعة. جرّب مرة ثانية')}b?.classList.remove('wait');
  if(sel===i.u&&i.id===id){const c=CAT.get(id);$('shTitle').textContent=CATS[c.cat];$('shSub').textContent=`${metres(c.w)} × ${metres(WALL.includes(c.cat)?c.h:c.d)} م${c.color?' · '+c.color:''} · ${BYCAT[c.cat].length} خيار`;neighbours(i)}trim();
}
function jump(d){const i=state.it.find(i=>i.u===sel),L=list(),n=L[(L.indexOf(i.id)+d+L.length)%L.length],b=[...$('shGrid').children].find(b=>b.dataset.id===n);b?.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'});swap(n,b)}
let nt;function neighbours(i){clearTimeout(nt);nt=setTimeout(()=>{const L=list(),k=L.indexOf(i.id);for(const d of[1,-1]){const id=L[(k+d+L.length)%L.length];if(id&&sel===i.u)model(id).catch(()=>{})}},500)}
function adder(){
  open('add');sel=null;mark();tab=tab&&BYCAT[tab]?tab:'sofa';tint=null;const draw=()=>{$('shTitle').textContent='أضف قطعة';$('shSub').textContent=`${CATALOG.length} قطعة · تنحط قدامك وتسحبها لمكانها`;$('shTools').replaceChildren();chips(Object.keys(CATS),draw);cells(list(),null,add);
    const on=$('shChips').querySelector('[aria-pressed=true]');on?.scrollIntoView({inline:'center',block:'nearest'})};draw();fit();
}
async function add(id,b){
  const c=CAT.get(id);b.classList.add('wait');remember();
  const r=roomAt(eye.x,eye.y)||'liv',R=RECT[r],a=rad(eye.yaw),d=clamp(Math.max(c.w,c.d)+1.1,1.6,2.6);let x=eye.x-Math.sin(a)*d,y=eye.y+Math.cos(a)*d;if(top){x=clamp(W/2+top.px,.5,W-.5);y=clamp(D/2-top.pz,.5,D-.5)}
  const n={u:uid++,role:null,id,x,y,r:0,z:0};n.r=(Math.round(eye.yaw/90)*90%360+360)%360; // faces the visitor
  if(WALL.includes(c.cat)){const e=[[x,R[3]-.02,0,Math.cos(a)],[x,R[1]+.02,180,-Math.cos(a)],[R[0]+.02,y,90,Math.sin(a)],[R[2]-.02,y,-90,-Math.sin(a)]].sort((p,q)=>q[3]-p[3])[0];n.x=clamp(e[0],R[0]+.02,R[2]-.02);n.y=clamp(e[1],R[1]+.02,R[3]-.02);n.r=e[2];n.z=1.6}else{n.x=clamp(x,R[0],R[2]);n.y=clamp(y,R[1],R[3]);put(n,n.x,n.y)}
  state.it.push(n);try{await show(n)}catch{state.it=state.it.filter(i=>i!==n);undo.pop();b.classList.remove('wait');return say('ما قدرنا نحمّل القطعة. جرّب مرة ثانية')}save();pick(n);say('اسحبها لمكانها');
}
/* finishes */
let scope='one',kind=null;
const SIDE={N:'الشمالي',S:'الجنوبي',E:'الشرقي',W:'الغربي'};
function material(slot){
  open('mat');sel=null;mark();const wall=slot.startsWith('wall_'),floor=slot.startsWith('floor'),cur=slot.startsWith('curtain'),rm=roomOfSlot(slot);kind=null;scope=wall?'one':'room';
  const def=wall?['الجدار','WP']:floor?['الأرضية','F']:SLOTS[slot]||SLOTS[slot.split('_')[0]];
  const key=()=>wall?(scope==='one'?slot:scope==='room'?`wall_${rm}`:'wall'):(floor||cur)?(scope==='all'?(floor?'floor':'curtain'):slot):slot;
  const draw=()=>{
    $('shTitle').textContent=wall?`الجدار ${SIDE[slot.slice(-1)]}`:def[0];const m=MAT.get(matOf(slot))||customs.get(matOf(slot));$('shSub').textContent=`${wall||floor||cur?ROOM[rm].name+' · ':''}${m?m.name:''}`;
    const O=wall?[['one','هذا الجدار'],['room','كل الغرفة'],['all','كل الشقة']]:floor||cur?[['room','هذه الغرفة'],['all','كل الشقة']]:[];
    $('shTools').replaceChildren(...O.map(([k,n])=>el('button',{textContent:n,ariaPressed:k===scope,onclick(){scope=k;draw()}})));
    const all=MATS.map(m=>MAT.get(m[0])).filter(m=>[...m.use].some(u=>def[1].includes(u)));
    const paint=m=>m.id.startsWith('p_'),hasP=all.some(paint)&&!all.every(paint);$('shChips').replaceChildren(...(hasP?[['p','دهانات وألوان'],['t',wall||slot==='tv_panel'?'حجر وخشب ورخام':'خشب']].map(([k,n])=>el('button',{textContent:n,ariaPressed:(kind??(m&&paint(m)?'p':'t'))===k,onclick(){kind=k;draw()}})):[]));
    const k=kind??(m&&paint(m)?'p':'t'),L=hasP?all.filter(m=>paint(m)===(k==='p')):all,g=$('shGrid'),keep=g.dataset.k===slot+k?[g.scrollLeft,g.scrollTop]:null;g.dataset.k=slot+k;
    g.replaceChildren(...[...customs.values(),...L].map(m=>el('button',{className:'cell',ariaPressed:m.id===matOf(slot),onclick(){choose(key(),m.id,slot);draw()}},el('i',{style:m.url?{backgroundImage:`url(${m.url})`,backgroundSize:'cover'}:{backgroundImage:'url(th/mats.webp)',backgroundSize:'1000% auto',backgroundPosition:`${m.i%10/9*100}% ${(m.i/10|0)/(Math.ceil(MATS.length/10)-1)*100}%`}}),el('span',{textContent:m.name}))),upload(m=>{choose(key(),m.id,slot);draw()}));
    if(keep)g.scrollTo(...keep);else g.querySelector('[aria-pressed=true]')?.scrollIntoView({inline:'center',block:'nearest'});
  };draw();fit();
  if(top)return;
  if(wall){const [a,b,c,d]=RECT[rm],s=slot.slice(-1),R=ROOM[rm];const tx=s==='E'?c:s==='W'?a:clamp(eye.x,a+.6,c-.6),ty=s==='N'?d:s==='S'?b:clamp(eye.y,b+.6,d-.6);look(heading(tx-eye.x,ty-eye.y),-4)}else if(floor)look(eye.yaw,wide()?-24:-30);
}
function upload(fn){const i=el('input',{type:'file',accept:'image/*',hidden:true,onchange(){const f=i.files[0];if(!f)return;const u=URL.createObjectURL(f),img=new Image;img.onload=()=>{const c=document.createElement('canvas'),s=Math.min(img.width,img.height);c.width=c.height=1024;c.getContext('2d').drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,1024,1024);URL.revokeObjectURL(u);c.toBlob(b=>{const url=URL.createObjectURL(b),m={id:'own'+(customs.size+1),name:'صورتي '+(customs.size+1),use:'',tex:url,url,size:1.2,rough:.45,color:null,bump:0};customs.set(m.id,m);fn(m)},'image/jpeg',.9)};img.onerror=()=>say('ما قدرنا نفتح الصورة');img.src=u}});
  return el('button',{className:'cell up',onclick:()=>i.click()},icon('M12 16V5M7 10l5-5 5 5M5 19h14'),'خامة من صورك',i)}
function choose(key,id,slot){remember();for(const k in state.m)if(k.startsWith(key+'_'))delete state.m[k];state.m[key]=id;if(matOf(slot)!==id)state.m[slot]=id;paintAll();save()}
/* ready styles */
function styles(){
  open('style');sel=null;mark();$('shTitle').textContent='أنماط جاهزة';$('shSub').textContent='تغيّر الخامات والأثاث مع بعض، وبعدها عدّل على كيفك';$('shTools').replaceChildren();$('shChips').replaceChildren();
  const cur=STYLES.findIndex(s=>JSON.stringify(s.m)===JSON.stringify(state.m));
  $('shGrid').replaceChildren(...STYLES.map((s,k)=>{const b=el('button',{className:'cell sty',ariaPressed:k===cur},el('i',{},...s.c.map(c=>el('u',{style:{background:c}}))),el('span',{textContent:s.n}));b.onclick=()=>style(k,b);return b}));fit();
}
async function style(k,b){
  remember();const s=STYLES[k];state.m={...s.m};for(const i of state.it){if(!i.role)continue;const f=FURN.find(f=>f[0]===i.role);if(f){const id=s.f[i.role]||f[1];if(id!==i.id)reseat(i,id)}}
  for(const x of $('shGrid').children)x.setAttribute('aria-pressed',x===b);b.classList.add('wait');paintAll();await sync();b.classList.remove('wait');save();
}

/* ---------- high-quality still ---------- */
const FACE={N:n=>({at:(a,z)=>[a,z,-n],n:[0,0,1]}),S:n=>({at:(a,z)=>[a,z,-n],n:[0,0,-1]}),W:n=>({at:(a,z)=>[n,z,-a],n:[1,0,0]}),E:n=>({at:(a,z)=>[n,z,-a],n:[-1,0,0]})};
const lights=sp=>(WINDOWS[sp]||[]).map(([f,p,a0,a1,z0,z1])=>{const F=FACE[f](p+(f==='S'||f==='W'?.03:-.03)),a=F.at(a0,z0),b=F.at(a1,z0),c=F.at(a0,z1);return{a,u:b.map((v,i)=>v-a[i]),v:c.map((v,i)=>v-a[i]),n:F.n,area:(a1-a0)*(z1-z0)}});
sunWindows(WINDOWS,RECT);
const still={busy:false,stop:false,passes:[24,160],long:2100};
async function shoot(progress){
  aim();const s=Math.min(3,still.long/Math.max(innerWidth,innerHeight)),sp=SPACE(roomAt(eye.x,eye.y)||'liv'),here=i=>SPACE(roomAt(i.x,i.y)||'')===sp;
  const groups=[],flat=new Set,hide=[frameG,ringM];
  for(const i of state.it){const n=items.get(i.u);if(!n)continue;groups.push(n.g);if(FLAT.includes(catOf(i)))flat.add(n.g);if(here(i))for(const m of n.g.children)if(m.userData.contact)hide.push(m)}
  return renderStill({renderer,scene,camera,shell,items:groups,hide,isFloor:m=>m.userData.slot.startsWith('floor'),isFlat:g=>flat.has(g),view:{w:Math.round(innerWidth*s),h:Math.round(innerHeight*s)},rect:RECT[sp],windows:lights(sp),H,passes:still.passes,progress,stopped:()=>still.stop});
}
async function picture(all){
  if(still.busy)return;fineOff();close();stopShow();walk=turn=null;vel.yaw=vel.pitch=0;if(top){top=null;roof(true);$('btnTop').setAttribute('aria-pressed',false)}
  still.busy=true;still.stop=false;tags();$('shot').hidden=false;$('making').hidden=false;$('shAll').hidden=true;$('shNote').hidden=true;
  const keep={...eye},L=all?Object.values(ROOM):[null],box=$('pics');for(const i of box.querySelectorAll('img'))URL.revokeObjectURL(i.src);box.replaceChildren()
  try{
    for(let k=0;k<L.length&&!still.stop;k++){const R=L[k];if(R)Object.assign(eye,{x:R.vx,y:R.vy,yaw:R.yaw,pitch:-5,fov:baseFov()});
      const name=R?R.name:ROOM[roomAt(eye.x,eye.y)||'liv'].name;
      const b=await shoot(p=>{const q=(k+p)/L.length;$('mkBar').style.width=q*100+'%';$('mkT').textContent=`${all?name+' · ':'نجهز الصورة · '}${Math.round(q*100)}٪`});
      if(b&&!still.stop){box.append(el('figure',{},el('img',{src:URL.createObjectURL(b),alt:`${name} بجودة عالية`}),el('figcaption',{textContent:name})));await box.lastChild.firstChild.decode().catch(()=>{});if(all)box.lastChild.scrollIntoView({inline:'center',block:'nearest'})}}
  }catch(e){console.error(e);still.stop=true;say('جوالك ما قدر يجهز الصورة. سكّر التطبيقات الثانية وجرّب مرة ثانية')}
  Object.assign(eye,keep);still.busy=false;$('making').hidden=true;resize();
  if(!box.children.length)return leave();$('shAll').hidden=!!all;$('shNote').hidden=false;
}
function leave(){const again=fine.data&&fine.key===pack(state);still.stop=true;$('shot').hidden=true;for(const i of $('pics').querySelectorAll('img'))URL.revokeObjectURL(i.src);$('pics').replaceChildren();if(again&&!still.busy)fineOn();touch()}

/* ---------- the whole tour in high quality ---------- */
const fine={on:false,view:new FineView(renderer),data:null,key:'',hide:[],slow:0,passes:96};
function fineMove(dt){ // keep walking smooth on older phones: drop resolution if frames get slow
  if(dt>.045){if(++fine.slow>14&&fine.view.scale>.6){fine.slow=0;fine.view.scale-=.15;fine.view.resize(canvas.width,canvas.height)}}else if(fine.slow)fine.slow--;
  fine.view.draw(scene,camera,{moving:true,hide:fine.hide,reflect:!top});
}
function fineOff(){if(!fine.on)return;fine.on=false;baked.on.value=0;for(const [m,g] of fine.data.geos)m.geometry=g;for(const n of items.values())for(const m of n.g.children)if(m.userData.contact)m.visible=true;fine.view.free();document.body.classList.remove('fine');touch()}
function fineDrop(){fineOff();if(fine.data){fine.data.rt.dispose();fine.data.sun.dispose();for(const g of fine.data.geos)g[2].dispose();fine.data=null}fine.key=''}
async function fineOn(){
  if(still.busy||fine.on)return;close();stopShow();walk=turn=null;vel.yaw=vel.pitch=0;if(top)setTop(false);
  const key=pack(state);if(key!==fine.key||!fine.data){
    fineDrop();still.busy=true;still.stop=false;$('baking').hidden=false;$('bkBar').style.width='0';
    try{
      await sync();const groups=[],flat=new Set,hide=[frameG,ringM];
      for(const i of state.it){const n=items.get(i.u);if(!n)continue;groups.push(n.g);if(FLAT.includes(catOf(i)))flat.add(n.g);for(const m of n.g.children)if(m.userData.contact)hide.push(m)}
      fine.data=await bakeTour({renderer,scene,shell,items:groups,isFlat:g=>flat.has(g),hide,H,passes:fine.passes,size:Math.min(2048,renderer.capabilities.maxTextureSize),
        spaces:['liv','maj','mas','bed','kit','cor','bat','wc'].map(k=>({rect:RECT[k],windows:lights(k)})),progress:p=>{$('bkBar').style.width=p*100+'%';$('bkT').textContent=`نضبط ظل وإضاءة البيت · ${Math.round(p*100)}٪`},stopped:()=>still.stop});
      fine.key=key;
    }catch(e){console.error(e);fine.data=null;say('جوالك ما قدر يجهزها. سكّر التطبيقات الثانية وجرّب مرة ثانية')}
    still.busy=false;$('baking').hidden=true;if(!fine.data)return touch();
  }
  sun.sunM.value=fine.data.sun.texture;sun.sunP.value.copy(fine.data.sunP);baked.map.value=fine.data.rt.texture;baked.on.value=1;for(const [m,,g] of fine.data.geos)m.geometry=g;
  fine.hide=[frameG,ringM,...shell.children.filter(m=>m.userData.slot.startsWith('floor'))];
  for(const i of state.it){const n=items.get(i.u);if(!n)continue;if(FLAT.includes(catOf(i)))fine.hide.push(n.g);if(!TOP.includes(catOf(i)))for(const m of n.g.children)if(m.userData.contact)m.visible=false}
  fine.on=true;fine.view.scale=1;fine.view.resize(canvas.width,canvas.height);document.body.classList.add('fine');touch();say('هذي الجولة بجودة عالية. امشِ فيها براحتك');
}

/* ---------- auto tour ---------- */
let showing=0;
function startShow(){close();if(top)setTop(false);document.body.classList.add('show');$('btnExit').hidden=false;const me=++showing,L=['liv','din','maj','cor','kit','bed','mas'].map(k=>ROOM[k]);let n=0;
  const next=()=>{if(showing!==me)return;if(n===L.length)return stopShow();const r=L[n++];go(r.vx,r.vy,{yaw:r.yaw,max:5,done(){setTimeout(()=>{if(showing!==me)return;turn={a:eye.yaw,b:eye.yaw+(n%2?38:-38),p:eye.pitch,q:-5,t:0,T:4};touch();setTimeout(next,4300)},500)}})};next()}
function stopShow(){if(!document.body.classList.contains('show'))return;showing++;walk=turn=null;document.body.classList.remove('show');$('btnExit').hidden=true}

/* ---------- buttons ---------- */
let tt;function say(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),3600)}
const nearWall=()=>{const r=SPACE(roomAt(eye.x,eye.y)||'liv'),[a]=[((Math.round(eye.yaw/90)%4)+4)%4];return`wall_${r}_${'NWSE'[a]}`};
$('rooms').append(...ROOMS.map(r=>{const b=el('button',{textContent:r[1],ariaPressed:false,onclick(){close();stopShow();const R=ROOM[r[0]];if(top){eye.x=R.vx;eye.y=R.vy;eye.yaw=R.yaw;eye.pitch=-5;setTop(false)}else{back=null;go(R.vx,R.vy,{yaw:R.yaw})}}});b.dataset.r=r[0];return b}));
$('btnFloor').onclick=()=>material('floor_'+SPACE(roomAt(eye.x,eye.y)||'liv'));$('btnWall').onclick=()=>{const s=nearWall();material(slots[s]?s:Object.keys(slots).find(k=>k.startsWith(s.slice(0,-1))))};
$('btnHQ').onclick=fineOn;$('btnPic').onclick=()=>picture(false);$('bkStop').onclick=()=>{still.stop=true};$('shAll').onclick=()=>picture(true);$('shBack').onclick=leave;$('btnEdit').onclick=()=>editing?close():setEdit(true);$('btnStyles').onclick=styles;$('btnAdd').onclick=adder;$('btnShow').onclick=startShow;$('btnExit').onclick=stopShow;$('btnTop').onclick=()=>setTop(!(top&&top.to));let hqTold=false;$('shClose').onclick=()=>{close();if(!hqTold){hqTold=true;say('إذا خلصت اختيارك، اضغط جودة عالية وامشِ في البيت')}};
$('shBig').onclick=()=>{$('sheet').classList.toggle('big');fit()};
$('btnUndo').onclick=async()=>{fineOff();const s=undo.pop();if(!s)return;state=s;const u=sel;save();paintAll();await sync();for(const i of state.it)place(i);if(u&&panel==='item'){if(state.it.some(i=>i.u===u)){drawItem();mark()}else close()}touch()};
$('btnInfo').onclick=()=>{close();$('info').showModal()};$('infoClose').onclick=()=>$('info').close();
const inside=(()=>{try{return self!==top_()}catch{return true}})();function top_(){return window.top}
if(inside){$('btnShare').hidden=true;$('shareNote').textContent='هذه معاينة. رابط مشاركة التصميم مع العميل يشتغل بعد ما ننقلها لدومينك.'}
$('btnShare').onclick=async()=>{const u=location.href.split('#')[0]+'#d-'+b64(pack(state));try{await navigator.clipboard.writeText(u);$('shareNote').textContent='انتسخ الرابط. اللي يفتحه يشوف نفس تصميمك.'}catch{$('shareNote').textContent=u}};
$('btnReset').onclick=async()=>{fineOff();remember();const s=initial();state=s;save();paintAll();$('info').close();await sync()};
const KEY={ArrowUp:'f',KeyW:'f',ArrowDown:'b',KeyS:'b',KeyA:'l',KeyD:'r',ArrowLeft:'tl',ArrowRight:'tr'};
addEventListener('keydown',e=>{if($('info').open)return;if(!$('shot').hidden){if(e.key==='Escape')leave();return}if(e.key==='Escape')return top&&!editing?setTop(false):close();if(e.code==='KeyE'&&!e.ctrlKey&&!e.metaKey)return $('btnEdit').click();if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();return $('btnUndo').click()}if((e.key==='Delete')&&sel){return[...$('shTools').children].at(-1).click()}const k=KEY[e.code];if(k&&!e.ctrlKey&&!e.metaKey&&(document.activeElement===canvas||document.activeElement===document.body)){keys.add(k);stopShow();touch()}});
addEventListener('keyup',e=>keys.delete(KEY[e.code]));addEventListener('blur',()=>keys.clear());
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();say('توقف العرض لحظة. حدّث الصفحة لو ما رجع')});canvas.addEventListener('webglcontextrestored',touch);

/* ---------- start ---------- */
const ready=(async()=>{
  const bar=(p,t)=>{$('prog').style.width=p*100+'%';if(t)$('progT').textContent=t};
  try{
    state=restore();for(const k in state.m)if(!MAT.has(state.m[k]))delete state.m[k];if(!state.m.wall)state.m={...STYLES[0].m,...state.m};
    resize();await MeshoptDecoder.ready;bar(.08);await loadShell(gltf);bar(.3,'نركّب الخامات…');await paintAll();bar(.42,'نفرش البيت…');
    let n=0;const near=state.it.filter(i=>{const r=roomAt(i.x,i.y);return r==='liv'||r==='din'}),tick=()=>bar(.42+.58*Math.min(1,++n/near.length));
    await Promise.all(near.map(i=>show(i).then(tick,tick)));save();
    requestAnimationFrame(frame);sync();
  }catch(e){console.error(e);$('progT').textContent='ما قدرنا نفتح الجولة. حدّث الصفحة وجرّب مرة ثانية.';throw e}
})();ready.catch(()=>{});
// Which ready style is on right now, or -1 once anything was changed by hand
const plain=k=>{const s=clone(initial());s.m={...STYLES[k].m};for(const i of s.it){const id=STYLES[k].f[i.role];if(id&&id!==i.id)reseat(i,id)}return s};
const same=(a,b)=>{for(const k of Object.keys(slots))if(pickMat(a,k)!==pickMat(b,k))return false;const q=s=>s.it.filter(i=>!TOP.includes(catOf(i))||1).map(i=>[i.role,i.id,Math.round(i.x*20),Math.round(i.y*20),((Math.round(i.r)%360)+360)%360].join()).sort().join('|');return q(a)===q(b)};
const pickMat=(s,slot)=>{for(let k=slot;k;k=k.includes('_')?k.slice(0,k.lastIndexOf('_')):'')if(s.m[k])return s.m[k];return null};
const styleNow=()=>STYLES.findIndex((_,k)=>same(state,plain(k)));
async function setStyle(k){remember();state=plain(k);save();paintAll();await sync()}
function enter(p){paused=false;walk=null;Object.assign(eye,{x:p.x,y:p.y,yaw:p.yaw,pitch:p.pitch});room=null;if(p.top)setTop(true);else if(top){top=null;roof(true);$('btnTop').setAttribute('aria-pressed',false)}resize();setEdit(true);touch()}
function leaveLive(){const p={x:eye.x,y:eye.y,yaw:eye.yaw,pitch:eye.pitch,room:roomAt(eye.x,eye.y)};close();stopShow();if(top){top=null;roof(true);$('btnTop').setAttribute('aria-pressed',false)}walk=turn=null;tags();paused=true;return p}
window.tour={ready,styleNow,setStyle,enter,leave:leaveLive,fine,fineOn,fineOff,repaint:paintAll,still,shoot,picture,get state(){return state},eye,go,setTop,pick,material,touch,styles,style,adder,renderer,items,ROOM,scene};
