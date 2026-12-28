// The photographed tour: computer-rendered 360 pictures, outside views and views from above.
// Same plan coordinates as the live flat: x = east, y = north, z = height above the flat's floor, metres. Yaw 0 looks north, +90 west.
import {STYLES_READY,HALF,SKIP} from './ready.js';
const $=id=>document.getElementById(id),rad=d=>d*Math.PI/180,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),ease=t=>t*t*(3-2*t);
const norm=a=>((a+180)%360+360)%360-180,heading=(dx,dy)=>Math.atan2(-dx,dy)*180/Math.PI,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const G=-7.2,OUT=[-60,-60,120,60,G,60],R=(x0,y0,x1,y1)=>[x0,y0,x1,y1,0,3];
// name, camera x,y,z, first look yaw,pitch, room box, links [target, floor point x,y]
const NODES={
  liv:{n:'الصالة',at:[4.45,3.35,1.5],look:[122,-6],box:R(0,0,9.6,4.6),size:'5.3 × 4.6',to:[['din',8.3,3.75],['cor',6.5,4.7]]},
  din:{n:'الطعام',at:[8.85,3.95,1.5],look:[132,-6],box:R(0,0,9.6,4.6),size:'4.3 × 4.6',to:[['liv',4.9,3.35],['cor',7.0,4.7]]},
  maj:{n:'المجلس',at:[12.1,4.05,1.5],look:[142,-9],box:R(9.8,0,14.4,4.6),size:'4.6 × 4.6',to:[['cor',11.75,4.9],['ent',12.5,4.9]]},
  cor:{n:'الممر',at:[9.6,5.55,1.5],look:[86,-5],box:R(4,4.8,14.4,6.2),size:'10.4 × 1.4',to:[['liv',6.7,4.95],['mas',4.7,5.45],['bed',7.05,6.1],['kit',10.55,6.35],['maj',12.0,4.95],['ent',13.2,5.55]]},
  ent:{n:'مدخل الشقة',at:[13.5,5.55,1.5],look:[84,-5],box:R(4,4.8,14.4,6.2),size:'',to:[['cor',10.4,5.6],['maj',12.2,4.85],['wc',13.5,6.35],['st_lobby',14.25,5.5]]},
  mas:{n:'النوم الرئيسية',s:'الرئيسية',at:[3.2,5.85,1.5],look:[30,-7],box:R(0,4.8,3.8,9.6),size:'3.8 × 4.8',to:[['cor',3.95,5.5],['bat',3.8,8.6]]},
  bat:{n:'حمام الرئيسية',s:'حمام رئيسي',at:[4.5,7.75,1.5],look:[-90,-14],box:R(4,6.4,5.9,9.6),size:'1.9 × 3.2',to:[['mas',4.02,8.6]]},
  bed:{n:'النوم الثانية',s:'نوم ثانية',at:[7.55,6.72,1.5],look:[-4,-9],box:R(6.1,6.4,9.4,9.6),size:'3.3 × 3.2',to:[['cor',7.05,5.75]]},
  kit:{n:'المطبخ',at:[10.45,6.85,1.5],look:[-28,-7],box:R(9.6,6.4,12.6,9.6),size:'3.0 × 3.2',to:[['cor',10.7,5.7]]},
  wc:{n:'حمام الضيوف',at:[13.35,7.75,1.5],look:[-82,-14],box:R(12.8,6.4,14.4,9.6),size:'1.6 × 3.2',to:[['ent',13.5,6.45]]},
  st_front:{n:'الشارع',at:[16.4,-14.6,-5.55],look:[0,7],box:OUT,to:[['st_door',16.4,-7.6],['st_corner',-1,-8.4],['st_sky',4,-19,-4.5]]},
  st_door:{n:'المدخل',at:[16.4,-5,-5.6],look:[0,4],box:OUT,to:[['st_lobby',16.4,.7],['st_front',16.4,-10.5]]},
  st_lobby:{n:'الاستقبال',at:[16.4,3.4,-5.6],look:[22,-6],box:[12.3,1,20.5,6.9,-7.17,-4],to:[['ent',14.75,6.6,G,'اطلع للشقة'],['st_roof',18.15,6.6,G,'اطلع للسطح'],['st_door',16.4,1.1]]},
  st_corner:{n:'الزاوية',at:[-6.2,-7.9,-5.5],look:[-62,8],box:OUT,to:[['st_front',2.5,-9.4],['st_side',-6.4,2]]},
  st_side:{n:'خلف المبنى',at:[-5.4,12.6,-5.5],look:[-118,8],box:OUT,to:[['st_corner',-6,5]]},
  st_roof:{n:'السطح',at:[11.4,2.7,8.7],look:[84,-6],box:[0,0,32.8,9.6,7.05,60],to:[['st_sky',10.6,.9,7.1],['st_lobby',14.4,6.2,7.1,'انزل للاستقبال']]},
  st_sky:{n:'الحي من فوق',s:'الحي',at:[4.5,-24,15],look:[-24,-20],box:OUT,to:[['st_roof',11.4,2.7,8],['st_front',16.4,-14.6,-6]]}
};
const ORBITS={
  bld:{n:'لف حول المبنى',s:'حول المبنى',dir:'b0',c:[16.4,4.2,-.6],r:37,el:11,lens:27,count:48,tags:[['ent','الشقة هنا',7.2,-.4,1.6],['st_door','المدخل',16.4,-3,-3.8]]},
  up:{n:'المبنى من فوق',s:'العمارة',dir:'b1',c:[16.4,4.2,-.6],r:39,el:33,lens:27,count:48,tags:[['ent','الشقة هنا',7.2,-.4,1.6],['st_roof','السطح',16.4,3,10.6]]},
  flat:{n:'الشقة من فوق',s:'الشقة',dir:'f',c:[7.2,4.7,.3],r:25,el:50,lens:42,count:48,clear:true,tags:[['liv','الصالة',2.7,2.3,0],['din','الطعام',7.3,2.3,.7],['maj','المجلس',12.1,2.4,.3],['mas','نوم رئيسية',1.9,7.4,.5],['bat','حمام',4.95,7.9,0],['bed','نوم ثانية',7.7,8,.5],['kit','المطبخ',11,7.9,0],['wc','حمام',13.6,7.9,0],['cor','الممر',9.6,5.5,0]]}
};
const TABS={in:{n:'داخل الشقة',l:['ent','maj','cor','liv','din','kit','bed','mas','bat','wc']},out:{n:'من برى',l:['bld','st_front','st_door','st_lobby','st_corner','st_side','st_roof']},up:{n:'من فوق',l:['flat','up','st_sky','plan']}};
for(const t in TABS)TABS[t].l=TABS[t].l.filter(k=>!SKIP.includes(k));
const TOUR=['st_front','st_door','st_lobby','ent','maj','cor','liv','din','kit','bed','mas','bat','st_roof','st_sky'];
const tabOf=k=>Object.keys(TABS).find(t=>TABS[t].l.includes(k)),inside=k=>TABS.in.l.includes(k);
const nameOf=k=>(NODES[k]||ORBITS[k])?.n||'المخطط';

/* ---------- pictures ---------- */
let style=0;
const file=(k,small)=>`${small?'s':'p'}/${inside(k)?style+'_':''}${k}.webp`;
const loads=new Map();
function image(src){if(!loads.has(src)){const p=new Promise((ok,no)=>{const i=new Image;i.decoding='async';i.onload=()=>(i.decode?i.decode():Promise.resolve()).then(()=>ok(i),()=>ok(i));i.onerror=()=>{loads.delete(src);no(Error(src))};i.src=src});p.catch(()=>{});loads.set(src,p);if(loads.size>140)loads.delete(loads.keys().next().value)}return loads.get(src)}
const cv=$('pano'),gl=cv.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'})||cv.getContext('webgl',{antialias:false,alpha:false});
const texs=new Map();let U,prog;
const VS='attribute vec2 p;varying vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}';
const FS=`precision highp float;varying vec2 q;uniform vec3 F,R,U,PA,PB,CA,CB,A0,A1,B0,B1;uniform vec2 T,SA,SB;uniform float L;uniform sampler2D A,B;uniform float M;
vec3 tap(sampler2D s,vec2 u){return texture2D(s,vec2(fract(u.x),clamp(u.y,.0005,.9995))).rgb;}
// Catmull-Rom in five reads: sharper than the plain enlargement
vec3 sharp(sampler2D s,vec2 u,vec2 n){vec2 x=u*n,c=floor(x-.5)+.5,f=x-c;
 vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,a=(c-1.)/n,b=(c+w2/w)/n,d=(c+2.)/n;
 vec3 o=tap(s,vec2(b.x,a.y))*w.x*w0.y+tap(s,vec2(a.x,b.y))*w0.x*w.y+tap(s,b)*w.x*w.y+tap(s,vec2(d.x,b.y))*w3.x*w.y+tap(s,vec2(b.x,d.y))*w.x*w3.y;
 return clamp(o/(w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y),0.,1.);}
// Where the ray from the walker meets the room, seen from where the picture was taken
vec2 at(vec3 d,vec3 c,vec3 p,vec3 lo,vec3 hi){vec3 e=d+step(abs(d),vec3(1e-5))*1e-5,t=max((lo-c)/e,(hi-c)/e);vec3 h=normalize(c+d*min(t.x,min(t.y,t.z))-p);return vec2(.5+atan(h.x,h.y)*.159154943,.5-asin(clamp(h.z,-1.,1.))*.318309886);}
void main(){vec3 d=normalize(F+R*q.x*T.x+U*(q.y-L)*T.y);vec3 a=M<1.?sharp(A,at(d,CA,PA,A0,A1),SA):vec3(0.);vec3 b=M>0.?sharp(B,at(d,CB,PB,B0,B1),SB):vec3(0.);gl_FragColor=vec4(mix(a,b,M),1.);}`;
function setup(){
  prog=gl.createProgram();for(const [t,s] of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)&&!gl.isContextLost())console.error(gl.getShaderInfoLog(o));gl.attachShader(prog,o)}
  gl.linkProgram(prog);gl.useProgram(prog);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const l=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
  U={};for(const n of['F','R','U','PA','PB','CA','CB','A0','A1','B0','B1','T','SA','SB','A','B','M','L'])U[n]=gl.getUniformLocation(prog,n);gl.uniform1i(U.A,0);gl.uniform1i(U.B,1);texs.clear();
}
function upload(src,img){
  if(texs.has(src)){const t=texs.get(src);texs.delete(src);texs.set(src,t);return t}
  const t=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
  for(const [k,v] of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  const o={t,w:img.naturalWidth||img.width,h:img.naturalHeight||img.height};texs.set(src,o);
  if(texs.size>7)for(const [k,v] of texs){if(k!==cur?.src&&k!==src&&k!==from?.src){gl.deleteTexture(v.t);texs.delete(k);break}}return o;
}

/* ---------- the walker ---------- */
let node=null,cur=null,from=null,move=null,view='pano',orbit=null,on=true,dirty=true,busyGo=0,want=null,showing=false;
const eye={yaw:0,pitch:7,fov:62},vel={y:0,p:0};let turn=null,lastTouch=0;
const base=()=>innerWidth<innerHeight?80:62,touch=()=>{dirty=true};
const inBox=(c,b)=>[clamp(c[0],b[0]+.25,b[2]-.25),clamp(c[1],b[1]+.25,b[3]-.25),clamp(c[2],b[4]+.25,b[5]-.25)];
async function best(k){ // the light copy first, then the sharp one replaces it in place
  const S=file(k),s=file(k,true);if(texs.has(S))return S;
  const hi=image(S);const src=await Promise.race([hi.then(()=>S),image(s).then(()=>new Promise(r=>setTimeout(()=>r(s),60)),()=>hi.then(()=>S))]);
  if(src===s)hi.then(i=>{if(cur&&cur.k===k&&cur.src===s&&style===cur.style){upload(S,i);cur.src=S;touch()}},()=>{});
  upload(src,await image(src));return src;
}
function near(k){const l=NODES[k]?.to.map(t=>t[0])||[];l.forEach(t=>image(file(t,true)));clearTimeout(near.t);near.t=setTimeout(()=>l.forEach(t=>image(file(t))),900)}
async function go(k,{yaw,pitch,fade=false,pan=true}={}){
  if(k==='plan')return plan(true);if(ORBITS[k])return openOrbit(k);
  const me=++busyGo,a=node,A=NODES[a],B=NODES[k];want=k;$('ph').classList.add('wait');
  let src;try{src=await best(k)}catch{if(me===busyGo){want=null;$('ph').classList.remove('wait');say('الصورة ما وصلت. تأكد من النت وجرّب مرة ثانية')}return}
  if(me!==busyGo)return;want=null;$('ph').classList.remove('wait');
  const link=A&&view==='pano'&&!fade&&A.to.find(t=>t[0]===k),same=a===k,d=A?Math.hypot(B.at[0]-A.at[0],B.at[1]-A.at[1]):0;
  const walk=link&&!link[4]&&!calm&&d<13&&Math.abs(A.at[2]-B.at[2])<1;
  const y1=yaw??(walk&&pan&&B.box!==OUT?heading(B.at[0]-A.at[0],B.at[1]-A.at[1]):same?eye.yaw:B.look[0]),p1=pitch??(same?eye.pitch:B.look[1]);
  closeOrbit();from=cur;cur={k,src,style};node=k;vel.y=vel.p=0;turn=null;
  if(!from||view!=='pano'){eye.yaw=y1;eye.pitch=p1;move=null;from=null}
  else move={t:0,T:walk?clamp(.75+d*.13,.9,1.7):calm?.01:.55,walk,y0:eye.yaw,y1:eye.yaw+norm(y1-eye.yaw),p0:eye.pitch,p1,done(){if(walk&&yaw==null&&pan&&B.box!==OUT)settle(B.look)}};
  if(!walk&&move&&!same)move.cut=[y1,p1]; // a jump: the new picture opens on its own best direction
  view='pano';eye.fov=base();near(k);label();if(!showing)hash();touch();
}
function settle(l){if(Math.abs(norm(l[0]-eye.yaw))<150||showing)turn={a:eye.yaw,b:eye.yaw+norm(l[0]-eye.yaw),p:eye.pitch,q:l[1],t:0,T:showing?2:1.1}}
function mat(){const y=rad(eye.yaw),p=rad(eye.pitch),cp=Math.cos(p),sp=Math.sin(p),sy=Math.sin(y),cy=Math.cos(y);return{F:[-sy*cp,cy*cp,sp],R:[cy,sy,0],U:[sy*sp,-cy*sp,cp]}}
let off=null; // walker's true position, for the tap circles
function draw(){
  if(!cur||gl.isContextLost())return;const w=cv.width,h=cv.height,B=NODES[cur.k],tb=texs.get(cur.src);if(!tb)return;
  let m=1,A=B,ta=tb,ca=B.at,cb=B.at,e2=null;
  if(move&&from){A=NODES[from.k];ta=texs.get(from.src)||tb;const k=ease(move.t);
    if(move.walk){const c=[0,1,2].map(i=>A.at[i]+(B.at[i]-A.at[i])*k);ca=inBox(c,A.box);cb=inBox(c,B.box);m=ease(clamp((move.t-.38)/.34,0,1))}else{m=k;ca=A.at}}
  off=cb;gl.viewport(0,0,w,h);gl.useProgram(prog);const ty=Math.tan(rad(eye.fov)/2);
  const q=mat();for(const n of'FRU')gl.uniform3fv(U[n],q[n]);gl.uniform2f(U.T,ty*w/h,ty);gl.uniform1f(U.L,lift);
  for(const [n,v] of[['PA',A.at],['CA',ca],['A0',[A.box[0],A.box[1],A.box[4]]],['A1',[A.box[2],A.box[3],A.box[5]]],['PB',B.at],['CB',cb],['B0',[B.box[0],B.box[1],B.box[4]]],['B1',[B.box[2],B.box[3],B.box[5]]]])gl.uniform3fv(U[n],v);
  gl.uniform2f(U.SA,ta.w,ta.h);gl.uniform2f(U.SB,tb.w,tb.h);gl.uniform1f(U.M,m);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,ta.t);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tb.t);gl.drawArrays(gl.TRIANGLES,0,3);
}

/* ---------- circles on the floor ---------- */
let marks=[];
function setMarks(){
  $('marks').replaceChildren();marks=[];const N=NODES[node];if(!N||view!=='pano')return;
  for(const [k,x,y,z,txt] of N.to){const b=document.createElement('button'),t=txt||nameOf(k);b.className='mk';b.innerHTML='<i></i><span></span>';b.lastChild.textContent=t;b.setAttribute('aria-label','روح إلى '+t);b.onclick=()=>{stopShow();go(k)};$('marks').append(b);marks.push({b,k,p:[x,y,z??(N.box===OUT?G:N.box[4])]})}
}
function drawMarks(){
  const N=NODES[node],show=view==='pano'&&!move&&!!N&&!intro;$('marks').classList.toggle('off',!show);if(!show)return;
  const q=mat(),ty=Math.tan(rad(eye.fov)/2),as=innerWidth/innerHeight;
  for(const m of marks){const v=m.p.map((c,i)=>c-N.at[i]),f=v[0]*q.F[0]+v[1]*q.F[1]+v[2]*q.F[2];m.v=null;
    if(f<.15){m.b.style.visibility='hidden';continue}
    const x=(v[0]*q.R[0]+v[1]*q.R[1])/f/ty/as,y=(v[0]*q.U[0]+v[1]*q.U[1]+v[2]*q.U[2])/f/ty,X=(x+1)/2*innerWidth,Y=Math.min((1-y-lift)/2*innerHeight,floorY);if(Math.abs(x)>1.05||y+lift>1||y<-1.9){m.b.style.visibility='hidden';continue}
    const d=Math.hypot(...v),s=clamp(3.4/d,.62,1.25);m.b.style.visibility='';m.v=[X,Y];m.b.style.transform=`translate(${X}px,${Y}px) translate(-50%,-50%)`;m.b.style.setProperty('--s',s);m.b.style.setProperty('--f',clamp(Math.abs(v[2])/d*1.5,.34,1))}
}
function tapAt(x,y){ // tapping towards a door is enough; no need to hit the circle itself
  let b=null,bd=Math.min(innerWidth,innerHeight)*.3;for(const m of marks)if(m.v){const d=Math.hypot(m.v[0]-x,(m.v[1]-y)*.7);if(d<bd){bd=d;b=m}}
  if(b)return go(b.k);const w=(x/innerWidth-.5)*eye.fov*innerWidth/innerHeight;if(Math.abs(w)>4)turn={a:eye.yaw,b:eye.yaw-w,p:eye.pitch,q:eye.pitch,t:0,T:.5},touch();
}

/* ---------- turning around the building and the flat ---------- */
const oc=$('orb'),ox=oc.getContext('2d');
function openOrbit(k){
  const O=ORBITS[k];++busyGo;want=null;$('ph').classList.remove('wait');move=null;from=null;view='orbit';orbit={k,O,a:k==='bld'?43:k==='up'?43:innerWidth<innerHeight?38:0,v:1.8,z:1,sharp:-1,frames:[]};if(calm)orbit.v=0;
  oc.hidden=false;$('marks').classList.add('off');label();if(!showing)hash();
  const dir=O.dir,load=i=>image(`o/s/${dir}_${String(i).padStart(2,'0')}.webp`).then(im=>{if(orbit?.k===k){orbit.frames[i]=im;touch()}},()=>{});
  const s=2*Math.round(orbit.a/2);load(((s%O.count)+O.count)%O.count).then(()=>{for(let i=0;i<O.count;i++)if(i%2===0||HALF.includes(dir))load(i)});
  $('tags').replaceChildren(...O.tags.map(([t,n])=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>{stopShow();go(t)};return b}));touch();
}
function closeOrbit(){if(!orbit)return;orbit=null;oc.hidden=true;$('tags').replaceChildren()}
function drawOrbit(){
  const o=orbit,O=o.O,n=O.count,w=oc.width,h=oc.height,k=((o.a%n)+n)%n,i=HALF.includes(O.dir)?Math.round(k)%n:2*Math.round(k/2)%n;let im=o.frames[i];
  if(!im)for(let d=1;d<n&&!im;d++)im=o.frames[(i+d)%n]||o.frames[(i-d+n)%n];if(!im)return;
  if(o.sharpI===i&&o.sharp)im=o.sharp;else if(Math.abs(o.v)<.05&&!ptr.size&&o.want!==i){o.want=i;image(`o/p/${O.dir}_${String(i).padStart(2,'0')}.webp`).then(s=>{if(orbit===o){o.sharp=s;o.sharpI=i;touch()}},()=>{})}
  const iw=im.naturalWidth,ih=im.naturalHeight,top=innerWidth<innerHeight,pad=O.clear?1:top?1.12:1,s0=O.clear?Math.min(w/iw*1.06,h*(1-lift)/ih)*(top?1/(.72+.28*Math.abs(Math.cos(2*Math.PI*i/n))):1.06):top?w/iw*pad:Math.max(w/iw,h/ih),s=s0*o.z,cy=h/2-h*lift/2;
  ox.imageSmoothingQuality='high';
  if(O.clear){ox.fillStyle='#e9dfd2';ox.fillRect(0,0,w,h)}
  else if(ih*s<h){const S=Math.max(w/iw,h/ih)*1.25;ox.filter='blur(28px)';ox.drawImage(o.frames[i]||im,(w-iw*S)/2,(h-ih*S)/2,iw*S,ih*S);ox.filter='none';ox.fillStyle='#2e1c1433';ox.fillRect(0,0,w,h)}
  const x=(w-iw*s)/2,y=O.clear||ih*s<h?cy-ih*s/2:(h-ih*s)/2;ox.drawImage(im,x,y,iw*s,ih*s);
  // name tags follow the picture that is showing
  const a=-Math.PI/2+2*Math.PI*i/n,e=rad(O.el),P=[O.c[0]+O.r*Math.cos(e)*Math.cos(a),O.c[1]+O.r*Math.cos(e)*Math.sin(a),O.c[2]+O.r*Math.sin(e)],F=P.map((p,j)=>(O.c[j]-p)/O.r),R=[-Math.sin(a),Math.cos(a),0],Up=[R[1]*F[2],-R[0]*F[2],R[0]*F[1]-R[1]*F[0]],f=O.lens/36*iw,dp=w/innerWidth;
  [...$('tags').children].forEach((b,j)=>{const t=O.tags[j],v=[t[2]-P[0],t[3]-P[1],t[4]-P[2]],z=v[0]*F[0]+v[1]*F[1]+v[2]*F[2],X=x+(iw/2+f*(v[0]*R[0]+v[1]*R[1])/z)*s,Y=y+(ih/2-f*(v[0]*Up[0]+v[1]*Up[1]+v[2]*Up[2])/z)*s,back=!O.clear&&t[3]<0&&P[1]>-1;b.style.visibility=back||X<0||X>w?'hidden':'';b.style.transform=`translate(${X/dp}px,${Y/dp}px) translate(-50%,-50%)`});
}

/* ---------- plan ---------- */
function plan(open){
  const d=$('plan');if(!open)return d.close();const tall=innerWidth<=600,pos=(e,N)=>{const u=(N.at[0]+.4)/15.2,v=(10-N.at[1])/10.4;e.style.left=(tall?1-v:u)*100+'%';e.style.top=(tall?u:v)*100+'%'};
  $('pins').replaceChildren(...TABS.in.l.map(k=>{const b=document.createElement('button'),N=NODES[k];pos(b,N);b.innerHTML='<i></i><span></span>';b.lastChild.textContent=N.n.replace('النوم ','نوم ').replace('حمام ','حمام ');b.setAttribute('aria-current',k===node&&view==='pano');b.onclick=()=>{d.close();stopShow();go(k,{fade:true})};return b}));
  const c=$('cone'),N=NODES[node],s=view==='pano'&&inside(node);c.hidden=!s;if(s){pos(c,N);c.style.transform=`translate(-50%,-50%) rotate(${(tall?90:0)-eye.yaw}deg)`}
  d.showModal();
}

/* ---------- words and buttons ---------- */
let tab='in';
function label(){
  const k=view==='orbit'?orbit.k:node;$('phName').textContent=nameOf(k);$('phSub').textContent=NODES[k]?.size?`${NODES[k].size} م`:view==='orbit'?'اسحب ولف حوله':inside(k)?'':'عمارة خيالية';
  setMarks();const t=tabOf(k)||'in';if(t!==tab||!$('strip').children.length){tab=t;strip()}
  for(const b of $('seg').children)b.setAttribute('aria-pressed',b.dataset.t===tab);
  for(const b of $('strip').children){const s=b.dataset.k===k;b.setAttribute('aria-pressed',s);if(s)$('strip').scrollTo({left:b.offsetLeft-$('strip').clientWidth/2+b.clientWidth/2,behavior:calm?'auto':'smooth'})}
  $('phStyle').hidden=!inside(k)||STYLES_READY.length<2;$('phWalk').hidden=false;
}
const thumb=k=>`th/v/${inside(k)?style+'_':''}${k}.webp`;
function strip(){$('strip').replaceChildren(...TABS[tab].l.map(k=>{const b=document.createElement('button');b.dataset.k=k;b.innerHTML='<img alt="" width="92" height="62"><span></span>';b.firstChild.src=thumb(k);b.lastChild.textContent=(NODES[k]||ORBITS[k])?.s||nameOf(k);b.onclick=()=>{stopShow();endIntro();go(k)};return b}))}
$('seg').append(...Object.entries(TABS).map(([t,v])=>{const b=document.createElement('button');b.dataset.t=t;b.textContent=v.n;b.onclick=()=>{stopShow();endIntro();const l=t==='in'?(inside(lastIn)?lastIn:'ent'):v.l[0];go(l)};return b}));
let lastIn='ent',tt;
function say(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),4200)}
function next(){const i=TOUR.indexOf(view==='orbit'?'':node);return TOUR[(i+1)%TOUR.length]}
$('phNext').onclick=()=>{stopShow();const k=next();go(k)};
$('phMap').onclick=()=>{stopShow();plan(true)};$('planX').onclick=()=>plan(false);$('plan').onclick=e=>{if(e.target===$('plan'))plan(false)};
$('phInfo').onclick=()=>$('info').showModal();
let intro=true;function endIntro(){if(!intro)return;intro=false;$('intro').classList.add('off');$('ph').classList.remove('intro');room();touch()}
$('inGo').onclick=()=>{endIntro();go('st_door')};$('inFlat').onclick=()=>{endIntro();go('ent')};const wideView=SKIP.includes('bld')?'st_sky':'bld';if(wideView==='st_sky')$('inOrb').textContent='شوفها من فوق';$('inOrb').onclick=()=>{endIntro();go(wideView)};
// ready styles, at the same spot and direction
$('phStyle').onclick=()=>{const d=$('looks');$('looksL').replaceChildren(...STYLES_READY.map(([i,n])=>{const b=document.createElement('button');b.innerHTML='<img alt=""><span></span>';b.firstChild.src=`th/v/${i}_${inside(node)?node:'liv'}.webp`;b.lastChild.textContent=n;b.setAttribute('aria-pressed',i===style);b.onclick=()=>{d.close();setStyle(i)};return b}));d.showModal()};
$('looks').onclick=e=>{if(e.target===$('looks'))$('looks').close()};$('looksX').onclick=()=>$('looks').close();
function setStyle(i){if(i===style)return;style=i;strip();const k=want||(view==='pano'?node:null);if(inside(k))go(k);else label()}
// a guided walk through everything
function startShow(){endIntro();showing=true;$('ph').classList.add('show');const step=k=>{go(k).then(()=>{if(!showing)return;clearTimeout(startShow.t);startShow.t=setTimeout(()=>{const n=TOUR[TOUR.indexOf(k)+1];n?step(n):stopShow()},6800)})};step(TOUR.includes(node)&&view==='pano'&&node!=='st_front'?node:'st_front')}
function stopShow(){if(!showing)return;showing=false;clearTimeout(startShow.t);$('ph').classList.remove('show');hash()}
$('phWalk').onclick=startShow;$('phStop').onclick=stopShow;
const hash=()=>{if(inside(node)&&view==='pano')lastIn=node;try{history.replaceState(null,'','#'+(view==='orbit'?orbit.k:node))}catch{}};

/* ---------- hands ---------- */
const ptr=new Map;let down=null,pinch=0;const S=$('stage');
const spread=()=>{const [a,b]=[...ptr.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])};
S.addEventListener('pointerdown',e=>{S.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);stopShow();lastTouch=performance.now();turn=null;vel.y=vel.p=0;if(orbit){orbit.v=0;orbit.used=true}if(ptr.size===1)down={x:e.clientX,y:e.clientY,t:performance.now(),lt:performance.now(),m:false};else{down=null;pinch=spread()}});
S.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];ptr.set(e.pointerId,[e.clientX,e.clientY]);
  if(ptr.size===2){const s=spread();if(pinch)zoom(s/pinch);pinch=s;return}if(!down)return;if(!down.m&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<8)return;if(!down.m){down.m=true;if(intro)endIntro()}
  const now=performance.now(),dt=Math.max(8,now-down.lt)/1000;down.lt=now;
  if(orbit){const k=orbit.O.count/360*(innerWidth<innerHeight?.42:.24);orbit.a-=dx*k;orbit.v=orbit.v*.6-dx*k/dt*.4;return touch()}
  if(move)return;const k=eye.fov/innerHeight*1.15;eye.yaw+=dx*k;eye.pitch=clamp(eye.pitch+dy*k,-80,80);vel.y=vel.y*.6+dx*k/dt*.4;vel.p=vel.p*.6+dy*k/dt*.4;touch()});
const up=e=>{if(!ptr.delete(e.pointerId)||ptr.size)return;const d=down;down=null;pinch=0;lastTouch=performance.now();if(d&&performance.now()-d.lt>90){vel.y=vel.p=0;if(orbit)orbit.v=0}if(d&&!d.m&&e.type==='pointerup'&&performance.now()-d.t<600&&!orbit&&!move&&!intro)tapAt(d.x,d.y);touch()};
S.addEventListener('pointerup',up);S.addEventListener('pointercancel',up);
function zoom(k){if(orbit)orbit.z=clamp(orbit.z*k,1,2.6);else eye.fov=clamp(eye.fov/k,28,base()+12);touch()}
S.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0011))},{passive:false});
const keys=new Set;addEventListener('keydown',e=>{if(!on||document.querySelector('dialog[open]'))return;if(e.key==='Escape')return stopShow();if(e.key==='ArrowUp'||e.key==='Enter'&&document.activeElement===document.body){const c=marks.filter(m=>m.v).sort((a,b)=>Math.abs(a.v[0]-innerWidth/2)-Math.abs(b.v[0]-innerWidth/2))[0];if(c){stopShow();go(c.k)}return}if(/^Arrow(Left|Right)$/.test(e.key)){keys.add(e.key);touch()}});addEventListener('keyup',e=>keys.delete(e.key));addEventListener('blur',()=>keys.clear());

/* ---------- clock ---------- */
let last=0;
function frame(t){
  requestAnimationFrame(frame);if(!on||document.hidden){last=t;return}const dt=Math.min(.05,(t-last)/1000||.016);last=t;let b=dirty;
  if(orbit){const o=orbit;if(keys.size){o.used=true;o.v=(keys.has('ArrowLeft')?1:-1)*6;}if(!ptr.size&&Math.abs(o.v)>.05){o.a+=o.v*dt;if(o.used)o.v*=Math.exp(-dt*3);b=true}if(b){dirty=false;drawOrbit()}return}
  if(move){b=true;const m=move;m.t=Math.min(1,m.t+dt/m.T);const k=ease(m.t);if(m.cut){if(m.t>.0){eye.yaw=m.cut[0];eye.pitch=m.cut[1];if(from){from=null;move=null;$('veil').classList.remove('go');void $('veil').offsetWidth;$('veil').classList.add('go')}}}else{eye.yaw=m.y0+(m.y1-m.y0)*ease(Math.min(1,m.t*1.5));eye.pitch=m.p0+(m.p1-m.p0)*k}if(move&&m.t>=1){move=null;from=null;m.done?.()}}
  if(turn){b=true;const q=turn;q.t=Math.min(1,q.t+dt/q.T);const k=ease(q.t);eye.yaw=q.a+(q.b-q.a)*k;eye.pitch=q.p+(q.q-q.p)*k;if(q.t>=1)turn=null}
  if(keys.size){eye.yaw+=(keys.has('ArrowLeft')?1:-1)*70*dt;b=true}
  if(!ptr.size&&(Math.abs(vel.y)>.5||Math.abs(vel.p)>.5)){b=true;eye.yaw+=vel.y*dt;eye.pitch=clamp(eye.pitch+vel.p*dt,-80,80);const k=Math.exp(-dt*5);vel.y*=k;vel.p*=k}
  if((showing||intro)&&!move&&!turn&&!ptr.size&&!calm&&cur){eye.yaw-=(intro?1.1:3.2)*dt;b=true}
  if(b){dirty=false;draw();drawMarks()}
}
// the controls cover the bottom of the screen, so the view is centred in what is left
let lift=0,navH=0,floorY=1e9;function room(){const n=$('ph').querySelector('nav').offsetHeight||0,t=intro?0:n;navH=t;lift=clamp((t-50)/innerHeight*(innerWidth<innerHeight?.85:.5),0,.4);floorY=innerHeight-n-62}
function resize(){room();const d=Math.min(devicePixelRatio||1,2);for(const c of[cv,oc]){c.width=Math.round(innerWidth*d);c.height=Math.round(innerHeight*d)}eye.fov=base();touch()}
addEventListener('resize',resize);cv.addEventListener('webglcontextlost',e=>e.preventDefault());cv.addEventListener('webglcontextrestored',()=>{setup();if(cur)best(cur.k).then(s=>{cur.src=s;touch()})});

/* ---------- to the live flat and back ---------- */
let live=null,liveP=null;
const loadLive=()=>liveP??=import('./app.js').then(async()=>{await window.tour.ready;return live=window.tour}).catch(e=>{liveP=null;throw e});
async function change(){
  stopShow();endIntro();const above=view==='orbit'&&orbit.k==='flat',k=want&&inside(want)?want:inside(node)?node:'liv';
  $('load').classList.remove('off');$('load').hidden=false;
  try{await loadLive()}catch(e){console.error(e);$('load').hidden=true;return say('ما قدرنا نفتح التغيير. تأكد من النت وجرّب مرة ثانية')}
  if(live.styleNow()>=0&&live.styleNow()!==style)await live.setStyle(style);
  const N=NODES[k],y=view==='pano'&&k===node?eye.yaw:N.look[0];on=false;document.body.classList.replace('photo','live');live.enter({x:N.at[0],y:N.at[1],yaw:y,pitch:clamp(view==='pano'?eye.pitch:-5,-40,20),top:above});$('load').classList.add('off');setTimeout(()=>$('load').hidden=true,650);
}
$('phEdit').onclick=change;
$('btnBack').onclick=()=>{
  const p=live.leave(),s=live.styleNow();on=true;document.body.classList.replace('live','photo');if(STYLES_READY.some(r=>r[0]===s))style=s;strip();
  let b='liv',bd=1e9;for(const k of TABS.in.l){const N=NODES[k],d=Math.hypot(N.at[0]-p.x,N.at[1]-p.y)+(p.room&&(p.room===k||p.room==='cor'&&k==='ent')?0:4);if(d<bd){bd=d;b=k}}
  view='jump';cur=null;go(b,{yaw:p.yaw,pitch:p.pitch});
  if(s<0)say('تصميمك محفوظ. الجولة هنا مصورة بالنمط الجاهز، وتصميمك تشوفه من زر تغيير ثم جودة عالية');
};

/* ---------- start ---------- */
setup();resize();requestAnimationFrame(frame);
const h=location.hash.slice(1);
if(h.startsWith('d-')){endIntro();go('liv');change()}
else if((NODES[h]||ORBITS[h])&&!SKIP.includes(h)&&h!=='st_front'){endIntro();go(h).then(()=>{if(!cur)best('st_front')})}
else{go('st_front').then(()=>{lastIn='ent';image(file('st_door'));image(file('ent',true));image(file('ent'))})}
window.photo={go,eye,NODES,ORBITS,get node(){return node},get view(){return view},get style(){return style},setStyle,change,startShow,stopShow,plan,get orbit(){return orbit},get move(){return move},frame:t=>frame(t),endIntro};
