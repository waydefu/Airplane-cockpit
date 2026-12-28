// The mark is an aircraft from the front, and here one turns into it: lamps in the mist, the aircraft dissolves into the bars, and the name stands on the wet floor.
// Metres; the eye looks along -z, x to its right. window.draw(part, second, samples, width, height) draws one picture.
import * as T from "three";
import {VERTEX,SURFACE,FLOOR,AIR,FULL,FAR,LENS,DOWN,UP,JOIN} from "./shaders.mjs";
const V=(...a)=>new T.Vector3(...a),clamp=x=>Math.max(0,Math.min(1,x)),io=(t,a,b)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u);},mix=(a,b,u)=>a+(b-a)*u,flick=(t,on)=>on.some(([a,b])=>t>=a&&t<b);
const five=(t,a,b)=>{const u=clamp((t-a)/(b-a));return u*u*u*(u*(6*u-15)+10);};
const EN=new URLSearchParams(location.search).get("lang")==="en"; // the English film: the name on the floor is COLD & DARK as well
const N=10,U=.08,AMBER=[1,.42,.06],HFOV=56.6,LETTERS=22,SMALL=57.5;
const canvas=document.querySelector("canvas"),renderer=new T.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:true});renderer.outputColorSpace=T.LinearSRGBColorSpace;renderer.autoClear=true;renderer.setClearColor(0,1);
const lamps={lp:{value:Array.from({length:N},()=>V())},ld:{value:Array.from({length:N},()=>V(0,0,1))},lc:{value:Array.from({length:N},()=>V())},lk:{value:Array.from({length:N},()=>new T.Vector4(-2,-2,-1,.2))},lm:{value:[0,1,2].map(()=>new T.Matrix4())},ls0:{value:null},ls1:{value:null},ls2:{value:null}};
const shared={...lamps,eye:{value:V()},time:{value:0},mirror:{value:0},calm:{value:0}},scene=new T.Scene(),solid=new T.Scene(),I3=new T.Matrix3();
const surface=(mode,more={})=>new T.ShaderMaterial({vertexShader:VERTEX,fragmentShader:SURFACE,side:mode?T.FrontSide:T.DoubleSide,uniforms:{...shared,mode:{value:mode},glow:{value:V()},base:{value:V(.6,.6,.6)},frost:{value:0},melt:{value:2},lit:{value:0},own:{value:1},turn:{value:I3},front:{value:99},dims:{value:new T.Vector2(1,1)},field:{value:null},boxed:{value:new T.Vector4(0,0,1,1)},...more}});
// ---- the aircraft of the site, see bake.mjs
const read=async n=>new Float32Array(await(await fetch(n)).arrayBuffer()),plane=new T.Group(),skin=surface(0);scene.add(plane);
for(const {name} of await(await fetch("aircraft.json")).json()){if(/clear/.test(name))continue;
  const p=await read(name+".pos"),n=await read(name+".nor"),s=await read(name+".sur"),g=new T.BufferGeometry(),kind=new Float32Array(s.length),P=new Float32Array(p.length),M=new Float32Array(p.length);
  for(let i=0;i<s.length;i++){P[3*i]=p[3*i+2];P[3*i+1]=p[3*i+1]+4.04;P[3*i+2]=-p[3*i];M[3*i]=n[3*i+2];M[3*i+1]=n[3*i+1];M[3*i+2]=-n[3*i];kind[i]=/glass/.test(name)?(s[i]===13?3:4):0;}
  g.setAttribute("position",new T.BufferAttribute(P,3));g.setAttribute("normal",new T.BufferAttribute(M,3));g.setAttribute("kind",new T.BufferAttribute(kind,1));plane.add(new T.Mesh(g,skin));}
// ---- the letters
const glyphs=await(await fetch("glyphs.json")).json();
function shapesOf(ch,k){const path=new T.ShapePath();let at=null;for(const [op,q] of glyphs[ch].path){const p=q.map(([x,y])=>[x*k,y*k]);
    if(op==="moveTo"){path.moveTo(...p[0]);at=p[0];}else if(op==="lineTo"){path.lineTo(...p[0]);at=p[0];}
    else if(op==="qCurveTo"){for(let i=0;i<p.length-1;i++){const c=p[i],e=i<p.length-2?[(c[0]+p[i+1][0])/2,(c[1]+p[i+1][1])/2]:p.at(-1);path.quadraticCurveTo(...c,...e);at=e;}}}
  const rings=path.subPaths.map(s=>s.getPoints(8)),area=r=>T.ShapeUtils.area(r),outer=[],holes=[];for(const r of rings)(area(r)<0?outer:holes).push(r);
  const inside=(p,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++)if(r[i].y>p.y!==r[j].y>p.y&&p.x<(r[j].x-r[i].x)*(p.y-r[i].y)/(r[j].y-r[i].y)+r[i].x)c=!c;return c;};
  return {rings,inside,shapes:outer.map(r=>{const s=new T.Shape(r);s.holes=holes.filter(h=>inside(h[0],r)).map(h=>new T.Path(h));return s;})};}
function letter(ch,size,deep,bevel){const s=shapesOf(ch,size),g=new T.ExtrudeGeometry(s.shapes,{depth:deep,bevelThickness:bevel,bevelSize:bevel*.7,bevelOffset:-bevel*.7,bevelSegments:3,curveSegments:8});g.computeBoundingBox();g.setAttribute("kind",new T.BufferAttribute(new Float32Array(g.attributes.position.count),1));return {g,s,box:g.boundingBox};}
/** How deep inside the letter a place is: its picture, blurred. */
function depthOf(l,wide){const b=l.box,pad=.3*wide,S=768,w=b.max.x-b.min.x+2*pad,h=b.max.y-b.min.y+2*pad,k=S/Math.max(w,h),c=document.createElement("canvas");c.width=c.height=S;const g=c.getContext("2d");g.fillStyle="#000";g.fillRect(0,0,S,S);g.filter=`blur(${wide*k*.085}px)`;g.fillStyle="#fff";g.beginPath();for(const ring of l.s.rings){ring.forEach((p,i)=>g[i?"lineTo":"moveTo"]((p.x-b.min.x+pad)*k,S-(p.y-b.min.y+pad)*k));g.closePath();}g.fill("nonzero");
  const t=new T.CanvasTexture(c);t.colorSpace=T.NoColorSpace;return {field:{value:t},boxed:{value:new T.Vector4(b.min.x-pad,b.min.y-pad,S/k,S/k)}};}
const words3=(list,deep,wide)=>list.map(({ch,x,size,side})=>{const l=letter(ch,size,deep,.07),m=new T.Mesh(l.g,surface(2,{frost:{value:1},...depthOf(l,wide)})),q=new T.Mesh(l.g);m.position.set(x(l.box),-l.box.min.y,LETTERS-1);scene.add(m);solid.add(q);q.position.copy(m.position);return {m,q,side,...l};});
const zh=words3([..."冷艙"].map((ch,i)=>({ch,size:5.5,side:i,x:b=>(i?1:-1)*3.68-(b.min.x+b.max.x)/2})),.95,.62);
// the English name in one line, as wide as the mark; side: 0 left word, 1 right word, 2 the sign between them
const en=words3((()=>{const size=5.2,gap=.62,list=[];let x=0;for(const [i,ch] of [..."COLD & DARK"].entries()){if(ch===" "){x+=size*.30;continue;}const at=x;list.push({ch,size,side:i<4?0:i>6?1:2,at});x+=glyphs[ch].adv*size+gap;}const half=(x-gap)/2;return list.map(l=>({...l,x:()=>l.at-half}));})(),.95,.70);
let big=zh;const halves=l=>[0,1].map(k=>{const own=l.filter(q=>q.side===k);return [Math.min(...own.map(({m,box})=>m.position.x+box.min.x)),Math.max(...own.map(({m,box})=>m.position.x+box.max.x)),own[0].box.max.y-own[0].box.min.y];}),span={zh:halves(zh),en:halves(en)};
const small=[];{let x=0;const size=.62,gap=.40;for(const ch of "COLD & DARK"){if(ch===" "){x+=size*.55+gap;continue;}const l=letter(ch,size,.12,.012),m=new T.Mesh(l.g,surface(3,{own:{value:6},frost:{value:1},...depthOf(l,.07)}));m.position.set(x,-l.box.min.y+.01,SMALL);x+=glyphs[ch].adv*size+gap;small.push(m);scene.add(m);}for(const m of small)m.position.x-=(x-gap)/2;}
// ---- the mark: one bar each for wings and engines, a square, the fin; x from the middle outwards
function bar(w,h,d){const s=new T.Shape(),r=Math.min(.10,w*.2,h*.2);s.moveTo(r,0);s.lineTo(w-r,0);s.quadraticCurveTo(w,0,w,r);s.lineTo(w,h-r);s.quadraticCurveTo(w,h,w-r,h);s.lineTo(r,h);s.quadraticCurveTo(0,h,0,h-r);s.lineTo(0,r);s.quadraticCurveTo(0,0,r,0);
  const g=new T.ExtrudeGeometry(s,{depth:d,bevelThickness:.09,bevelSize:.07,bevelOffset:-.07,bevelSegments:4});g.translate(0,-h/2,-d/2);g.setAttribute("kind",new T.BufferAttribute(new Float32Array(g.attributes.position.count),1));return g;}
const mark=new T.Group(),parts=[];scene.add(mark);
function add(name,w,h,d,side=1){const m=new T.Mesh(bar(w*U,h*U,d),surface(1,{turn:{value:new T.Matrix3()},dims:{value:new T.Vector2(w*U,h*U)}}));m.name=name;m.userData={w:w*U,h:h*U,side};mark.add(m);parts.push(m);return m;}
add("dot",48,48,1.9);add("fin",14,56,1.0);for(const k of [1,-1]){add("wing",185,22,1.3,k);add("engine",32,33,1.7,k);}
const middle=t=>V(0,mix(3.75,13.6,five(t,2.0,3.9)),mix(-7.5,-10,five(t,2.0,3.9)));
function pose(t,on){ // how the bars stand: first as the parts of the aircraft, then as the mark
  const as=1-five(t,1.95,2.9),w=on??five(t,1.50,2.05),e=on??five(t,1.86,2.14),f=on??five(t,1.86,2.24),dot=on??io(t,1.42,1.5);mark.position.copy(middle(t));mark.rotation.set(0,0,0);
  for(const m of parts){const {w:wide,h,side}=m.userData;m.rotation.set(0,0,0);m.scale.set(1,1,1);
    if(m.name==="dot"){m.position.set(-wide/2,0,0);m.visible=dot>0;}
    if(m.name==="fin"){m.visible=f>0;m.scale.y=Math.max(.001,f);m.position.set(-wide/2,39*U+h*f/2,-1.5*as);}
    if(m.name==="wing"){m.visible=w>0;m.scale.set(Math.max(.001,w),1,1);const tilt=.089*as;m.rotation.z=side>0?tilt:Math.PI-tilt;m.position.set(side*39*U,-1.15*as,-2.2*as);}
    if(m.name==="engine"){m.visible=e>0;m.scale.y=Math.max(.001,e);m.position.set(side*mix(90,72,as)*U-wide/2,-10.5*U-h*e/2-1.0*as,0);}}}
// ---- the floor
const floorIn={...shared,image:{value:null},through:{value:new T.Matrix4()},dice:{value:new T.Vector4()}},floor=new T.Mesh(new T.PlaneGeometry(400,400).rotateX(-Math.PI/2),new T.ShaderMaterial({vertexShader:VERTEX,fragmentShader:FLOOR,uniforms:{...floorIn,turn:{value:I3}}}));floor.geometry.setAttribute("kind",new T.BufferAttribute(new Float32Array(4),1));scene.add(floor);
// ---- targets and passes
const target=(w,h,o={})=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,...o});
const maps=[0,1,2].map(()=>target(1024,1024,{type:T.FloatType,format:T.RedFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter})),farther=new T.ShaderMaterial({vertexShader:VERTEX,fragmentShader:FAR,uniforms:{lamp:{value:V()},turn:{value:I3}},side:T.DoubleSide});solid.overrideMaterial=farther;[0,1,2].forEach(i=>{lamps["ls"+i].value=maps[i].texture;});
let R=null;function room(w,h){if(R?.w===w&&R.h===h)return;renderer.setSize(w,h,false);const depth=new T.DepthTexture(w,h,T.UnsignedIntType);R={w,h,one:target(w,h,{depthTexture:depth}),under:target(w>>1,h>>1),air:target(Math.ceil(w/2),Math.ceil(h/2)),sum:target(w,h,{type:T.FloatType}),soft:[],half:[]};for(let i=0;i<5;i++){const s=[Math.max(2,w>>(i+1)),Math.max(2,h>>(i+1))];R.soft.push(target(...s));R.half.push(target(...s));}}
const flat=new T.OrthographicCamera(-1,1,1,-1,0,1),quad=new T.Mesh(new T.PlaneGeometry(2,2)),flats=new T.Scene();quad.frustumCulled=false;flats.add(quad);
const pass=(fragmentShader,uniforms,more={})=>new T.ShaderMaterial({vertexShader:FULL,fragmentShader,uniforms,depthTest:false,depthWrite:false,...more}),run=(m,to)=>{quad.material=m;renderer.setRenderTarget(to);renderer.render(flats,flat);};
const airIn={...shared,depth:{value:null},back:{value:new T.Matrix4()},haze:{value:.05},dice:floorIn.dice,above:{value:V(.0025,.0036,.0055)}},air=pass(AIR,airIn),join=pass(JOIN,{image:{value:null},air:{value:null},share:{value:1}},{blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.AddEquation});
const down=pass(DOWN,{image:{value:null},one:{value:new T.Vector2()},first:{value:0}}),blur=pass(UP,{image:{value:null},one:{value:new T.Vector2()},way:{value:new T.Vector2()}});
const text=document.createElement("canvas"),words=new T.CanvasTexture(text),lens=pass(LENS,{sum:{value:null},b0:{value:null},b1:{value:null},b2:{value:null},b3:{value:null},b4:{value:null},words:{value:words},gain:{value:1},time:{value:0},fade:{value:1},say:{value:0},glare:{value:.10},size:{value:new T.Vector2()},star:{value:Array.from({length:8},()=>new T.Vector4())},tone:{value:Array.from({length:8},()=>V(1,1,1))}});
await document.fonts.load('400 30px "Noto Sans TC"',"網頁駕駛艙A320");
function write(w,h){text.width=w;text.height=h;const c=text.getContext("2d"),px=23*w/1280;c.clearRect(0,0,w,h);c.font=`400 ${px}px "Noto Sans TC"`;c.letterSpacing=.3*px+"px";c.textAlign="center";c.fillStyle="#b9b4aa";c.fillText(EN?"A320 flight deck in your browser":"A320 網頁駕駛艙",w/2+.15*px,h/2+w*9/16*.285);words.dispose();words.needsUpdate=true;}
// ---- what happens
const camera=new T.PerspectiveCamera(50,1,.05,400),under=new T.PerspectiveCamera(50,1,.05,400),spot=new T.PerspectiveCamera(60,1,.3,300);
const STRIKE=.5,OUT=3.5,HIGH=[13,12.5,-14.2]; // when the lamps of the opening come on and go out, and where the two behind the name hang
const FLASH=[[.80,.86],[.92,.96],[1.62,1.66]];
function state(part,t){
  if(part==="dead"){ // black; a breaker falls and the big lamps strike the frozen name; it stands there to be read; they go out
    const a=t-STRIKE,on=a<0?0:(1+1.5*Math.exp(-a/.10))*(t>OUT?Math.exp(-(t-OUT)/.05):1),u=t/4.2;return {f:0,eye:V(mix(-1.5,1.2,u),mix(2.3,2.7,u),mix(76,71,u)),at:V(0,mix(4.6,4.4,u),22),hfov:46,focus:52,lens:.05,haze:.013,back:.40*on,letters:[0,0],mark:0,on:1,when:9,melt:2,name:0,cold:0,key:on,dim:0,sweep:null,gain:1,plane:0,say:0,small:0,nose:0,beacon:0};}
  if(part==="deadOld"){const f=flick(t,FLASH)?1:0,u=t/3.3;return {f,eye:V(mix(-6.9,-2.6,u),mix(1.7,2.3,u),mix(27.4,27.9,u)),at:V(mix(-3.9,-.6,u),mix(2.5,2.6,u),22),hfov:46,focus:5.6,lens:.05,haze:.05,back:.0,letters:[0,0],mark:f*.5,on:1,when:9,melt:2,name:0,cold:1,dim:0,sweep:mix(-11,7,io(t,.2,3.0)),gain:1.25,plane:0,say:0,small:0,nose:0,beacon:0};}
  if(part==="plate"){const s=state("alive",7.2);return {...s,when:6.5,eye:V(mix(-1.2,1.2,t/10),2.15,67.5),pitch:mix(.015,.03,t/10),focus:3.2,lens:.17,still:1,hfov:46,say:0,gain:mix(.55,.20,io(t,4.4,5.2)),back:s.back*.25};}
  t-=.35;const go=five(t,1.95,4.35),z=mix(mix(18.4,21.2,io(t,0,1.9)),82,go),a=Math.max(0,t-.10),on=t<.10?0:1,flash=on*(1+1.6*Math.exp(-a/.16)),off=mix(1,.20,io(t,2.75,3.9));
  const l=s=>flick(t,[[s,s+.05]])?.45:t>=s+.12?1+.35*Math.exp(-(t-s-.12)/.18):0,end=Math.max(0,t-4.4);
  const side=6.5*Math.sin(Math.PI*clamp((t-2.35)/2.6));return {f:0,yaw:side,eye:V(side,mix(mix(2.5,2.2,io(t,0,1.9)),2.0,go),z-1.5*end/2),pitch:mix(mix(.045,.035,io(t,0,1.9)),.040,five(t,2.1,4.2)),hfov:mix(65,53.5,go),focus:mix(mix(19,30,io(t,1.4,1.8)),60-1.5*end/2,five(t,2.0,3.2)),lens:mix(.05,.03,go),key:0,haze:mix(.0065,.030,io(t,1.6,2.8)),back:flash*off,nose:flash*(1-io(t,1.35,1.6)),beacon:Math.exp(-Math.pow((t-.86)/.07,2)),
    letters:[l(3.10),l(3.475),l(3.29)],mark:io(t,1.42,1.5)*(1+.9*Math.exp(-Math.max(0,t-2.0)/.35)*io(t,1.9,2.0)),on:undefined,when:t,melt:mix(2,-1.7,io(t,2.6,4.7)),name:EN?0:flick(t,[[3.85,3.89]])?.5:io(t,3.95,4.1),cold:mix(.14,1,io(t,1.7,2.6)),sweep:null,gain:on?1+.7*Math.exp(-a/.12):1,plane:mix(4,-40,Math.pow(clamp((t-1.45)/1.35),1.15)),say:io(t,4.5,5.0),dim:io(t,3.4,4.4),small:EN?0:1,windows:1-io(t,1.5,2)};}
let seed=1;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;},r2=(i,o=0)=>[(.5+o+i*.7548776662466927)%1,(.5+o*1.7+i*.5698402909980532)%1];
function light(i,p,c,{to,inside=-2,outside=-2,map=-1,radius=.2}={}){lamps.lp.value[i].copy(p);lamps.lc.value[i].set(...c);if(to)lamps.ld.value[i].copy(to).normalize();lamps.lk.value[i].set(inside,outside,map,radius);}
const times=(c,k)=>c.map(x=>x*k);
function shade(k,from,to,fov){spot.fov=fov;spot.updateProjectionMatrix();spot.position.copy(from);spot.lookAt(to);spot.updateMatrixWorld(true);farther.uniforms.lamp.value.copy(from);lamps.lm.value[k].multiplyMatrices(spot.projectionMatrix,spot.matrixWorldInverse);renderer.setClearColor(0xffffff,1);renderer.setRenderTarget(maps[k]);
  renderer.clear();const old=renderer.autoClear;renderer.autoClear=false;gl.clearBufferfv(gl.COLOR,0,new Float32Array([1e4,1e4,1e4,1]));renderer.render(solid,spot);renderer.autoClear=old;renderer.setClearColor(0,1);}
const gl=renderer.getContext();
const inLetters=(x,y)=>big.some(({m,s})=>{const p={x:x-m.position.x,y:y-m.position.y};let c=false;for(const r of s.rings)if(s.inside(p,r))c=!c;return c;});
function seen(p,eye){if(eye.z<LETTERS+.1)return 1;let n=0;for(let i=0;i<9;i++){const q=p.clone().add(V((i%3-1)*.16,(Math.floor(i/3)-1)*.16,0));let ok=1;for(const z of [LETTERS,LETTERS-.5,LETTERS-1]){const u=(z-q.z)/(eye.z-q.z);if(inLetters(mix(q.x,eye.x,u),mix(q.y,eye.y,u)))ok=0;}n+=ok;}return n/9;}
function place(s,w,h,cam,jitter,disc){const v=2*Math.atan(Math.tan(s.hfov*Math.PI/360)*h/w)*180/Math.PI;cam.fov=v;cam.aspect=w/h;cam.position.copy(s.eye);cam.up.set(0,1,0);if(s.at)cam.lookAt(s.at);else cam.rotation.set(s.pitch,s.yaw&&!s.still?Math.atan2(s.yaw,s.eye.z-10):0,0,'YXZ');cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();const e=cam.projectionMatrix.elements;if(disc){const [dx,dy]=disc;cam.translateX(dx);cam.translateY(dy);e[8]-=e[0]*dx/s.focus;e[9]-=e[5]*dy/s.focus;}if(jitter){e[8]+=jitter[0]*2/w;e[9]+=jitter[1]*2/h;}cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();cam.updateMatrixWorld(true);}
window.stage={state,scene};
window.draw=(part,second,samples,w,h,shutter=1/60)=>{
  room(w,h);if(text.width!==w||text.height!==h)write(w,h);seed=1+Math.round(second*30)*7919;const o=rnd();
  renderer.setRenderTarget(R.sum);renderer.setClearColor(0,0);renderer.clear();renderer.setClearColor(0,1);
  const dead=part==="dead",latin=dead||EN;big=latin?en:zh;for(const l of [zh,en])for(const q of l)q.m.visible=q.q.visible=l===big;mark.visible=!dead;
  for(let i=0;i<samples;i++){
    const t=second+(i+rnd())/samples*shutter,s=state(part,t),[a,b]=r2(i,o),[c,d]=r2(i,o+.37),[e,f]=r2(i,o+.71),disc=[Math.cos(6.2832*a)*Math.sqrt(b)*s.lens,Math.sin(6.2832*a)*Math.sqrt(b)*s.lens];
    if(latin&&!dead)for(const q of big)if(q.side===2)q.m.visible=q.q.visible=part==="plate"||t-.35>=3.29; // the eye flies through the gap before the sign lights up
    pose(s.when,s.on);shared.time.value=t+(part==="dead"?40:0);shared.calm.value=part==="plate"?1:part==="alive"?T.MathUtils.smoothstep(t,3.4,4.6):0;floorIn.dice.value.set(c,d,rnd(),rnd());
    // lamps
    const W=times([1,.93,.82],1),high=dead?HIGH:[2.24,2.54,-14.2],place3=[V(high[0]+(e-.5)*.24,high[1]+(f-.5)*.24,high[2]),V(-high[0]+(f-.5)*.24,high[1]+(e-.5)*.24,high[2])];
    for(const k of [0,1]){light(k,place3[k],times(W,1500*s.back),dead?{to:V((k?1:-1)*.22,-.27,1),inside:.93,outside:.80,map:k,radius:.06}:{to:V(k?-.02:.02,.012,1),inside:.984,outside:.90,map:k,radius:.04});if(s.back>0)shade(k,place3[k],V(place3[k].x*(dead?.3:1.6),3.0,LETTERS),dead?72:38);}
    const m=V(0,0,0);{const x=(e*2-1)*17.9;m.copy(mark.position).add(V(Math.abs(x)<17.9*Math.max(.12,parts[2].scale.x)?x:x*.12,0,1.2));}
    light(2,m,times(AMBER,420*s.mark),{map:2,radius:1.5});if(s.mark>0)shade(2,m,V(0,2.4,LETTERS),62);
    light(3,V((e-.5)*.4,1.8,-2.8),times(W,420*s.nose),{to:V(0,-.03,1),inside:.99,outside:.93,radius:.04});
    (latin?span.en:span.zh).forEach(([x0,x1,high],k)=>light(4+k,V(mix(x0+.6,x1-.6,e),mix(.4,high-.4,f),LETTERS+1.1),times([1,.95,.88],(latin?22:15)*(s.letters[k]+s.f*.6)),{radius:.6}));
    light(6,V(0,6.3,-12.9),times([1,.03,.02],900*s.beacon),{radius:.1});
    light(7,V((e-.5)*7,.45,SMALL+.45),times(AMBER,1.5*s.name),{radius:.15});
    if(s.sweep!==null)light(8,V(s.sweep+(e-.5)*1.4,6.8+(f-.5)*1.4,25.6),times([.50,.74,1],62*s.cold),{radius:.4});else light(8,V(-26+(e-.5)*8,17+(f-.5)*6,14),times([.45,.68,1],2600*s.cold*(1-.55*s.dim)),{radius:4});
    if(s.key){light(8,V(-24+(e-.5)*3,15+(f-.5)*3,48),times([1,.94,.84],4300*s.key),{radius:1});light(9,V(21+(e-.5)*3,12+(f-.5)*3,44),times([.55,.75,1],1100*s.key),{radius:1});}
    else light(9,s.sweep!==null?V(10,3,16):V(24+(e-.5)*8,13,6),times([.35,.5,.8],(s.sweep!==null?60:900)*s.cold),{radius:4});
    // materials
    for(const q of parts){const u=q.material.uniforms;u.glow.value.set(...times(AMBER,3.1));u.lit.value=s.mark;u.frost.value=part==="dead"?1:0;u.melt.value=s.melt;u.turn.value.setFromMatrix4(new T.Matrix4().makeRotationZ(q.rotation.z));}
    big.forEach(({m:q,side})=>{const u=q.material.uniforms,k=side===2?1:side;u.glow.value.set(3.6,3.4,3.1);u.lit.value=(side===2?s.letters[2]??s.letters[0]:s.letters[k])+s.f*.35;u.melt.value=s.melt+(k?.25:0);});
    for(const q of small){const u=q.material.uniforms;q.visible=!!s.small;u.glow.value.set(...times(AMBER,3.0));u.lit.value=s.name;u.melt.value=mix(2,-1.5,s.name);}
    plane.visible=part!=="dead"&&s.plane>-39;skin.uniforms.front.value=s.plane;skin.uniforms.glow.value.set(1.6*(s.windows||0),.5*(s.windows||0),0);
    // pictures
    place(s,w,h,camera,[a-.5,b-.5],disc);shared.eye.value.copy(camera.position);
    under.copy(camera);under.matrixAutoUpdate=false;const flip=new T.Matrix4().makeScale(1,-1,1);under.matrixWorldAutoUpdate=false;under.matrixWorld.multiplyMatrices(flip,camera.matrixWorld);under.matrixWorldInverse.copy(under.matrixWorld).invert();under.projectionMatrix.copy(camera.projectionMatrix);under.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    floor.visible=false;shared.mirror.value=1;shared.eye.value.y*=-1;for(const x of materials)x.side=T.DoubleSide;renderer.setRenderTarget(R.under);renderer.render(scene,under);for(const x of materials)x.side=T.FrontSide;shared.eye.value.copy(camera.position);shared.mirror.value=0;floor.visible=true;
    floorIn.image.value=R.under.texture;floorIn.through.value.makeTranslation(.5,.5,0).multiply(new T.Matrix4().makeScale(.5,.5,1)).multiply(under.projectionMatrix).multiply(under.matrixWorldInverse);
    floor.material.uniforms.through.value=halfOf(under);
    renderer.setRenderTarget(R.one);renderer.render(scene,camera);
    airIn.depth.value=R.one.depthTexture;airIn.back.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);airIn.haze.value=s.haze;run(air,R.air);
    join.uniforms.image.value=R.one.texture;join.uniforms.air.value=R.air.texture;join.uniforms.share.value=1/samples;renderer.autoClear=false;run(join,R.sum);renderer.autoClear=true;}
  // glow, one size after the other
  let from=R.sum.texture,fw=w,fh=h;R.soft.forEach((to,i)=>{down.uniforms.image.value=from;down.uniforms.one.value.set(1/fw,1/fh);down.uniforms.first.value=i?0:1;run(down,to);blur.uniforms.one.value.set(1/to.width,1/to.height);blur.uniforms.image.value=to.texture;blur.uniforms.way.value.set(1,0);run(blur,R.half[i]);blur.uniforms.image.value=R.half[i].texture;blur.uniforms.way.value.set(0,1);run(blur,to);from=to.texture;fw=to.width;fh=to.height;lens.uniforms["b"+i].value=to.texture;});
  const s=state(part,second+shutter/2),clock=second-(part==="dead"?0:.35);place(s,w,h,camera);pose(s.when,s.on);const u=lens.uniforms;u.sum.value=R.sum.texture;u.size.value.set(w,h);u.gain.value=s.gain;u.time.value=second;u.say.value=s.say;u.fade.value=1;
  const lampX=part==="dead"?HIGH:[2.24,2.54,-14.2],stars=[[V(...lampX),[1,.95,.86],10,2.6*s.back*(1-.8*s.dim)],[V(-lampX[0],lampX[1],lampX[2]),[1,.95,.86],10,2.6*s.back*(1-.8*s.dim)],[V(0,1.8,-2.8),[1,.95,.86],8,1.8*s.nose],[V(0,6.3,-12.9),[1,.06,.04],7,2*s.beacon],[V(-16.4,4.45,-18),[1,.08,.05],3,s.windows*.8],[V(16.4,4.45,-18),[.1,1,.35],3,s.windows*.8],[mark.position.clone().add(V(0,0,1.2)),[1,.72,.35],9,part!=="alive"?0:1.6*Math.exp(-Math.pow((clock-2.02)/.10,2))+.5*Math.exp(-Math.pow((clock-5.1)/.22,2))]];
  stars.forEach(([p,c,size,power],i)=>{const q=p.clone().project(camera),far=p.distanceTo(camera.position);u.star.value[i].set(q.x*.5+.5,q.y*.5+.5,size*Math.min(2.2,Math.pow(30/far,.45)),q.z>1||!(power>.01)?0:power*seen(p,camera.position));u.tone.value[i].set(...c);});
  run(lens,null);return canvas.toDataURL("image/png").split(",")[1];};
const materials=[...parts.map(p=>p.material),...[...zh,...en].map(b=>b.m.material),...small.map(m=>m.material)];
const halfOf=c=>new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,1,0,0,0,0,1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
window.ready=true;
