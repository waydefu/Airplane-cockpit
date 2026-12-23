// SPDX-License-Identifier: GPL-2.0-only
// The page: looking around, and the automatic test. What the numbers mean is in judge.mjs, how pictures are made in ways.mjs.
import * as THREE from "three";
import {createCockpit} from "./cockpit.mjs";
import {createWorld} from "./world.mjs";
import {createWays,OUTSIDE} from "./ways.mjs";
import {VIEWS,poseOf,CASES} from "./pose.mjs";
import {VERSION,WAYS,limiter,median,stats,runTest,words,report,SAYS} from "./judge.mjs";
const $=id=>document.getElementById(id),canvas=$("view"),ask=new URLSearchParams(location.search),shrink=Number(ask.get("shrink"))||1,quick=Number(ask.get("quick"))||1,STORE="a320-reuse-test";
const WEIGHTS=[{id:"light",title:"輕",ms:3},{id:"middle",title:"中",ms:6},{id:"heavy",title:"重",ms:10}];
const NOTES={plain:"現在的畫法：每一張全部重畫",reuse:"座艙留著重用，窗外照舊",layers:"座艙重用；窗外自己一張，每邊 3/4",sharp:"同上，座艙和儀表用手機的全解析度"};
// Parts of the captain's picture that show print, for the comparison: share of width and height, from the upper left.
const CROP={x:.36,y:.465,w:.12,h:.15};
let S=null,mode="home",way="layers",view="captain",night=false,live=true,weight="middle",head=null,halt="",hidden=false,raf_=0,last=0,gaps=[],told=0,ticks=0,starting=null,errors=[],part=quick;
const raf=()=>new Promise(r=>{const t=setTimeout(done,300),f=requestAnimationFrame(done);function done(){clearTimeout(t);cancelAnimationFrame(f);r();}});
const store={get(){try{return localStorage.getItem(STORE);}catch{return null;}},set(v){try{v===null?localStorage.removeItem(STORE):localStorage.setItem(STORE,v);}catch{/* a file opened from another app may not store anything */}}};
const shown=id=>{for(const p of ["home","look","result","trouble","crops"])$(p).hidden=p!==id;$("busy").hidden=id!=="busy";$("more").hidden=true;mode=id;last=0;gaps=[];};
const wait=t=>{$("wait").hidden=!t;$("wait").textContent=t||"";};
function trouble(t){wait("");$("why").textContent=t;shown("trouble");}
const LOST="手機把 3D 畫面收走了：可能是繪圖記憶體不夠，也可能是剛才切到別的程式。請重新載入。";
function lost(e){e.preventDefault();halt="lost";wait("");if(mode==="result")$("again").disabled=$("toLook").disabled=true;else if(mode!=="busy")trouble(LOST);} // a result that is there stays

// ---- setting up, once
function start(){return starting||=Promise.race([broken(),setUp()]);}
/** The picture decoder fails outside of any promise that somebody waits for. */
const broken=()=>new Promise((_,no)=>{addEventListener("unhandledrejection",e=>{if(!S)no(e.reason);});setTimeout(()=>{if(!S)no(new Error("準備太久，沒有完成"));},120000);});
async function setUp(){
  wait("準備座艙");await raf();const gl=canvas.getContext("webgl2",{antialias:false,alpha:false,powerPreference:"high-performance",stencil:false,depth:false});
  if(!gl)throw new Error("這個瀏覽器畫不出需要的 3D 畫面（沒有 WebGL 2）。請用新版的 Chrome 開啟；如果是在別的程式裡點開的，請改用瀏覽器開");
  canvas.addEventListener("webglcontextlost",lost);
  const renderer=new THREE.WebGLRenderer({canvas,context:gl});renderer.setPixelRatio(1);renderer.autoClear=false;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;renderer.debug.checkShaderErrors=true;
  const cockpit=await createCockpit({renderer,tell:t=>wait(t)}),world=createWorld(),eye=[...VIEWS.captain.p],ways=createWays({renderer,cockpit,world,eye});
  S={gl,renderer,cockpit,world,ways,eye,work:null,outsideMs:null};if(gl.isContextLost())throw new Error("lost");
  wait("準備著色器");await raf();const v=viewOf(poseOf("captain"),2);cockpit.update();ways.draw("plain",v,64,32);for(const w of ["reuse","layers"])ways.draw(w,v,64,32);ways.wait(ways.draw("plain",v,64,32));ways.fresh();drain("準備");
  wait("");raf_=requestAnimationFrame(loop);return S;
}
function drain(where){let why="";const gl=S.gl;for(let e,i=0;i<8&&(e=gl.getError())&&e!==gl.CONTEXT_LOST_WEBGL;i++){why=e===gl.OUT_OF_MEMORY?"繪圖記憶體不夠":"繪圖指令出錯";errors.push(`${where} ${e}`);}return why;}
function viewOf(p,aspect){const ty=Math.tan(p.fov*Math.PI/360);return {yaw:p.yaw,pitch:p.pitch,tx:ty*aspect,ty};}
function light(isNight,shift=0){S.cockpit.setHours((isNight?21:12)+shift);S.world.set({night:isNight});}
function sit(id){const p=poseOf(id);S.eye.splice(0,3,...p.eye);S.ways.fresh();return p;}

// ---- looking
function fit(kind){const w=innerWidth,h=innerHeight,d=devicePixelRatio||1,cap=kind==="sharp"?4.2e6:1.7e6,k=Math.min(d,kind==="sharp"?4:2,Math.sqrt(cap/(w*h)))*shrink;return [Math.max(16,Math.round(w*k)),Math.max(16,Math.round(h*k))];}
function goTo(id){view=id;head=sit(id);if(innerHeight>innerWidth&&id==="outside")head.fov=70;}
async function look(){await start();if(S.gl.isContextLost())return trouble(LOST);if(S.work===null){shown("wait");wait("調整窗外的重量");await raf();await weigh(WEIGHTS.find(w=>w.id===weight),BASE());wait("");}S.world.set({work:S.work});light(night);goTo(view);sync();shown("look");}
function loop(now){
  raf_=requestAnimationFrame(loop);if(mode!=="look"||document.hidden||S.gl.isContextLost()||!accept(now))return;
  const d=last?now-last:0;last=now;if(d)gaps.push(d);const [w,h]=fit(way);if(canvas.width!==w||canvas.height!==h){S.renderer.setSize(w,h,false);S.ways.drop();}
  try{
    S.world.set({time:now/1000%3600});ticks++;if(live&&ticks%6===0)S.cockpit.change(ticks/6);const dirty=S.cockpit.update();S.ways.show(S.ways.draw(way,viewOf(head,w/h),w,h,{dirty,...outsideOf(way,w,h)}),w,h);
  }catch(e){if(!S.gl.isContextLost()){console.error(e);trouble("畫面出錯："+String(e.message||e).slice(0,200));}return;}
  if(now-told>500){told=now;const fps=gaps.length?1000*gaps.length/gaps.reduce((a,b)=>a+b,0):0;gaps=[];$("line").textContent=`${fps?Math.round(fps):"–"} 幀｜${w}×${h}`;}
}
/** The outside keeps its size when the flight deck gets more pixels. */
function outsideOf(kind,w,h){if(kind!=="sharp")return {};const [a,b]=fit("layers");return {outside:[Math.round(a*OUTSIDE),Math.round(b*OUTSIDE)]};}
const accept=limiter();
function touch(){
  const at=new Map();let apart=0,moved=0,began=0;
  canvas.onpointerdown=e=>{at.set(e.pointerId,[e.clientX,e.clientY]);try{canvas.setPointerCapture(e.pointerId);}catch{/* gone already */}if(at.size===1){moved=0;began=e.timeStamp;}apart=0;};
  canvas.onpointermove=e=>{const p=at.get(e.pointerId);if(!p||mode!=="look"||!head)return;const k=head.fov/innerHeight,x=e.clientX-p[0],y=e.clientY-p[1];moved+=Math.abs(x)+Math.abs(y);
    if(at.size===1){head.yaw+=x*k;head.pitch=Math.max(-80,Math.min(85,head.pitch-y*k));} // drag right, look right: as in the game
    at.set(e.pointerId,[e.clientX,e.clientY]);if(at.size===2){const [a,b]=[...at.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(apart)head.fov=Math.max(8,Math.min(90,head.fov*apart/d));apart=d;}};
  canvas.onpointerup=canvas.onpointercancel=e=>{const one=at.size===1;at.delete(e.pointerId);apart=0;if(one&&mode==="look"&&e.type==="pointerup"&&moved<10&&e.timeStamp-began<350){if(!$("more").hidden)$("more").hidden=true;else $("deck").hidden=!$("deck").hidden;}};
  canvas.onwheel=e=>{if(mode==="look")head.fov=Math.max(8,Math.min(90,head.fov*Math.exp(e.deltaY*.001)));};
  canvas.onkeydown=e=>{const s={ArrowLeft:[-3,0],ArrowRight:[3,0],ArrowUp:[0,3],ArrowDown:[0,-3]}[e.key];if(!s||mode!=="look")return;e.preventDefault();head.yaw+=s[0];head.pitch=Math.max(-80,Math.min(85,head.pitch+s[1]));};
}

// ---- measuring
const stop=()=>halt||(S.gl.isContextLost()?"lost":hidden||document.hidden?"hidden":"");
let fault="";
/** One case from its first to its last picture: ms of each, from the first command until the GPU has finished. The same pictures every time. */
async function run(way,c,[w,h],{frames=c.frames,id="captain"}={}){
  const p=sit(c.view||id),W=S.world,out=[];let shift=0,was=0;light(!!c.night);S.cockpit.change(0);const n=Math.max(4,Math.round(frames*part)),o={outside:way==="sharp"?[Math.round(BASE()[0]*OUTSIDE),Math.round(BASE()[1]*OUTSIDE)]:undefined};let pause=performance.now();
  for(let k=-6;k<n;k++){
    if(stop())return [];const real=Math.round(Math.max(0,k)/part),[y,q]=c.at(real),t=globalThis.reuseHook?.ms,t0=performance.now();
    W.set({time:40+k/60});if(c.sun&&k>0&&(real/c.sun|0)!==(was/c.sun|0))light(false,shift+=.0134);if(c.every&&(k<=0||(real/c.every|0)!==(was/c.every|0)))S.cockpit.change(real/c.every|0);was=real;
    const dirty=S.cockpit.update(),picture=S.ways.draw(way,viewOf({...p,yaw:p.yaw+y,pitch:p.pitch+q},w/h),w,h,{dirty:dirty&&k>-6,...o});S.ways.wait(picture);
    if(k>=0)out.push(t?t({way,id:c.id,k,strips:[...S.ways.keepers.values()].map(x=>x.strips).pop()||0,plain:way==="plain"}):performance.now()-t0);
    if(k===n-1){if(canvas.width!==1024){S.renderer.setSize(1024,Math.round(1024*h/w),false);}S.ways.show(picture,canvas.width,canvas.height);}
    if(performance.now()-pause>1500){await raf();pause=performance.now();} // a slow phone: let the page breathe, so that it is not taken for dead
  }
  fault=drain(c.title)||fault;await raf();return out;
}
/** Sets the noise of the outside so that it costs `target.ms` where it is looked at. Gives back what it really came to. */
async function weigh(target,size){
  const c={title:"",frames:14,at:()=>[0,0],view:"outside"},W=S.world,one=async work=>{W.scene.visible=work!==null;if(work!==null)W.set({work});const s=stats([await run("plain",c,size)]);W.scene.visible=true;return s?.mid||0;};
  await one(8);const none=await one(null),some=await one(4),more=await one(24),per=Math.max(.002,(more-some)/20),work=Math.max(0,Math.min(90,Math.round(4+(target.ms-(some-none))/per)));
  const got=await one(work);S.work=work;S.outsideMs=Math.round((got-none)*10)/10;W.set({work});return {work,outsideMs:S.outsideMs};
}
const BASE=()=>[Math.round(1828*shrink),Math.round(822*shrink)];
/** The size of the flight deck when it uses every pixel of the screen, in the proportions of the test. */
function SHARP(){const long=Math.max(innerWidth,innerHeight)*(devicePixelRatio||1),k=Math.min(1.6,Math.max(1.25,long/1828));return BASE().map(x=>Math.round(x*k));}
/** When the context goes in the middle of a picture, three.js may fall over: what was measured before stays good. */
const orLost=f=>async(...a)=>{try{return await f(...a);}catch(e){if(stop()!=="lost")throw e;return [];}};
const bench={
  now:()=>performance.now(),stop,thin:f=>{part=quick*f;},run:orLost(run),weigh:orLost(weigh),fault:()=>fault,memory:()=>Math.round(S.ways.bytes/1e5)/10,
  async refresh(){const t=[];let b=0;await new Promise(done=>{const end=performance.now()+700*quick,f=now=>{if(b)t.push(now-b);b=now;performance.now()<end&&!stop()?requestAnimationFrame(f):done();};requestAnimationFrame(f);});return median(t.slice(3));},
  /** Pictures on the screen, at most 60 a second, as in the game. */
  play(way,c,[w,h],ms){const p=sit("captain"),out=[],ok=limiter();light(!!c.night);S.renderer.setSize(w,h,false);let from=0,before=0,k=0;ms*=quick;return new Promise(done=>{const f=now=>{
    if(stop())return done([]);if(!ok(now))return requestAnimationFrame(f);from||=now;if(before&&now-from>400*quick)out.push(now-before);before=now;if(now-from>ms+400*quick)return done(out);
    const t=(k++)%240,[y,q]=c.at(t<120?t:240-t);S.world.set({time:40+now/1000%600});const dirty=S.cockpit.update();S.ways.show(S.ways.draw(way,viewOf({...p,yaw:p.yaw+y,pitch:p.pitch+q},w/h),w,h,{dirty}),w,h);requestAnimationFrame(f);};requestAnimationFrame(f);});}
};
function gpuName(){const gl=S.gl,e=gl.getExtension("WEBGL_debug_renderer_info"),n=String(gl.getParameter(e?e.UNMASKED_RENDERER_WEBGL:gl.RENDERER)||"未知");return (/SwiftShader|(Adreno|Mali|Immortalis|Xclipse|PowerVR|Apple)[^,/]*/i.exec(n)?.[0]||n).trim().slice(0,40);}
const browserName=()=>{const u=navigator.userAgent;return /(?:Chrome|CriOS|Firefox|FxiOS)\/\d+/.exec(u)?.[0].replace("/"," ")||(/Version\/([\d.]+).*Safari/.exec(u)?"Safari "+/Version\/([\d.]+)/.exec(u)[1]:"其他瀏覽器");};
async function test(){
  await start();if(S.gl.isContextLost())return trouble(LOST);shown("busy");halt="";hidden=false;fault="";errors=[];part=quick;$("now").textContent="準備中";let lock=null,r=null,error=null,step="";
  const hide=()=>{if(document.hidden)hidden=true;},began=performance.now(),tick=setInterval(()=>{const s=(performance.now()-began)/1000|0;$("clock").textContent=`請讓畫面亮著，不要切換程式｜${s/60|0}:${String(s%60).padStart(2,"0")}`;$("bar").firstChild.style.width=Math.min(97,s)+"%";},500);
  document.addEventListener("visibilitychange",hide);try{lock=await navigator.wakeLock?.request("screen");}catch{/* not everywhere */}
  const info={gpu:gpuName(),browser:browserName(),screen:`螢幕 ${innerWidth}×${innerHeight}，每點 ${+(devicePixelRatio||1).toFixed(2)}`},full=x=>{x.deckMb=Math.round(S.cockpit.bytes/1e6);return report(x,info)+(errors.length?"\n繪圖錯誤："+[...new Set(errors)].slice(0,3).join("；"):"");};
  try{
    let sofar=null;const keep=()=>store.set(`沒有跑完，停在：${step}\n${sofar?full(sofar):`${VERSION}｜${info.gpu}｜${info.browser}`}`),k=globalThis.reuseHook?.limit||1;
    r=await runTest(bench,{sizes:{base:BASE(),sharp:SHARP()},cases:CASES,weight:WEIGHTS.find(w=>w.id===weight),limit:92000*k,first:50000*k,say:t=>{$("now").textContent=step=t;keep();},onRow:x=>{sofar=x;if(!sofar.seconds)sofar.seconds=Math.round((performance.now()-began)/1000);}});
  }catch(e){error=e;console.error(e);}
  clearInterval(tick);document.removeEventListener("visibilitychange",hide);try{await lock?.release();}catch{/* it went with the page */}store.set(null);
  if(!r||error)return trouble(S.gl.isContextLost()?LOST:"測試時發生錯誤："+String(error?.message||error).slice(0,300));
  await showResult(r,full(r));return r;
}
async function showResult(r,text){
  const w=words(r),el=(t,x,a={})=>{const e=document.createElement(t);if(x!==undefined)e.append(...[].concat(x));for(const k in a)e.setAttribute(k,a[k]);return e;};
  $("verdict").textContent=SAYS[w.kind];$("verdict").className=w.kind==="no"?"bad":w.kind==="same"||w.kind==="none"||w.kind==="yes-but"?"so":"";$("headline").textContent=w.headline.replace(/^[^：]*：/,"");$("headline").className=w.kind==="no"?"bad":"";
  $("lines").replaceChildren(...w.lines.map(t=>el("li",t)));const cell=(s,o)=>el("td",s?[String(s.mean),el("small",String(s.slow))]:"·",{class:!s||!o||s===o?"":s.mean<o.mean-.3?"y":s.mean>o.mean+.3?"n":""});
  const table=(title,cells,ways,heads)=>{const t=el("table");t.append(el("caption",title),el("tr",[el("th",""),...heads.map(x=>el("th",x,{scope:"col"}))]));for(const c of r.cases){const x=cells[c.id];if(x)t.append(el("tr",[el("th",c.title,{scope:"row"}),...ways.map(q=>cell(x[q],x[ways[0]]))]));}return t;};
  $("tables").replaceChildren(...(Object.keys(r.cells).length?[table(`${r.sizes.base.join("×")}：一張要幾毫秒`,r.cells,["plain","reuse","layers"],["原本","重用","重用＋分層"])]:[]),...(Object.keys(r.full).length?[table(`座艙 ${r.sizes.sharp.join("×")}`,r.full,["layers","sharp"],["一般","全解析度"])]:[]));
  $("text").value=text;$("copied").textContent="按一下，再貼到對話裡。拍下面這一塊也可以。";const gone=S.gl.isContextLost();$("again").disabled=$("toLook").disabled=gone;shown("result");$("text").style.height="auto";$("text").style.height=($("text").scrollHeight||300)+4+"px";$("result").scrollTop=0;
  $("cropsHere").replaceChildren();if(!gone&&!r.stopped){await raf();try{$("cropsHere").replaceChildren(...crops());}catch(e){console.error(e);}}
}
/** The same piece of the panel, drawn in each way; turning: from a kept picture that was made for another direction. */
function crops(){
  const base=BASE(),sharp=SHARP(),turned=[-1.33,.4],piece=(title,way,[w,h],from,at)=>{
    const p=sit("captain");light(false);S.cockpit.update();S.world.set({time:3});const o={outside:way==="sharp"?base.map(x=>Math.round(x*OUTSIDE)):undefined},pose=d=>viewOf({...p,yaw:p.yaw+d[0],pitch:p.pitch+d[1]},w/h);
    if(from)S.ways.draw(way,pose(from),w,h,o);const t=S.ways.draw(way,pose(at),w,h,o),W=Math.round(CROP.w*w),H=Math.round(CROP.h*h),x=Math.round(CROP.x*w),y=Math.round((1-CROP.y)*h)-H,d=S.ways.read(t,x,y,W,H);
    const c=document.createElement("canvas"),k=Math.max(1,Math.round(660/W));c.width=W*k;c.height=H*k;const im=new ImageData(W,H);for(let j=0;j<H;j++)im.data.set(d.subarray((H-1-j)*W*4,(H-j)*W*4),j*W*4);const s=document.createElement("canvas");s.width=W;s.height=H;s.getContext("2d").putImageData(im,0,0);const g=c.getContext("2d");g.imageSmoothingEnabled=false;g.drawImage(s,0,0,W*k,H*k);
    const f=document.createElement("figure"),q=document.createElement("figcaption");q.textContent=title;c.setAttribute("role","img");c.setAttribute("aria-label",title);f.append(c,q);return f;};
  const list=[piece("原本，頭不動","plain",base,null,[0,0]),piece("重用＋分層，頭不動","layers",base,null,[0,0]),piece("原本，正在轉頭","plain",base,null,turned),piece("重用＋分層，正在轉頭","layers",base,[0,0],turned),piece("全解析度，頭不動","sharp",sharp,null,[0,0]),piece("全解析度，正在轉頭","sharp",sharp,[0,0],turned)];S.ways.drop();return list;
}
async function copy(from,to){let ok=true;try{await navigator.clipboard.writeText(from.value);}catch{from.focus();from.select();ok=document.execCommand("copy");}to.textContent=ok?"已複製，貼到對話裡就可以。":"沒辦法自動複製。請長按下面的文字，或拍照。";}

// ---- wiring
const groups=[],sync=()=>{for(const [root,on] of groups)for(const b of root.children)b.setAttribute("aria-pressed",String(on(b.dataset.v)));$("wayNote").textContent=NOTES[way];};
function group(id,entries,on,act){$(id).replaceChildren(...entries.map(([v,t])=>{const b=document.createElement("button");b.textContent=t;b.dataset.v=v;b.onclick=()=>{act(v);sync();};return b;}));groups.push([$(id),on]);}
const safely=f=>()=>f().catch(e=>{console.error(e);trouble(S?.gl.isContextLost()||halt==="lost"?LOST:"無法啟動："+String(e.message||e).slice(0,300));});
group("ways",[["plain","原本"],["reuse","重用"],["layers","重用＋分層"],["sharp","全解析度"]],v=>v===way,v=>{way=v;});
group("views",Object.entries(VIEWS).map(([id,o])=>[id,o.title]),v=>v===view,v=>goTo(v));
group("hours",[["","白天"],["1","夜裡"]],v=>!!v===night,v=>{night=!!v;light(night);});
group("live",[["1","一直變"],["","不變"]],v=>!!v===live,v=>{live=!!v;});
const heavier=async v=>{weight=v;sync();if(S){S.work=null;if(mode==="look")await look();}};
for(const id of ["weights","weightHome"])group(id,WEIGHTS.map(w=>[w.id,w.title]),v=>v===weight,v=>{heavier(v).catch(console.error);});
$("open").onclick=()=>{$("more").hidden=!$("more").hidden;if(!$("more").hidden)$("close").focus({preventScroll:true});};$("close").onclick=()=>{$("more").hidden=true;$("open").focus();};
$("compare").onclick=safely(async()=>{wait("畫圖中");await raf();shown("crops");$("cropList").replaceChildren(...crops());light(night);wait("");});$("cropsBack").onclick=()=>{shown("look");goTo(view);};
$("back").onclick=()=>shown("home");$("goLook").onclick=$("toLook").onclick=safely(look);$("goTest").onclick=$("again").onclick=safely(test);$("stop").onclick=()=>{halt||="user";$("now").textContent="正在停止";};$("reload").onclick=()=>location.reload();
$("copy").onclick=()=>copy($("text"),$("copied"));$("earlierCopy").onclick=()=>copy($("earlierText"),$("earlierCopy"));
{const old=store.get();if(old){$("earlier").hidden=false;$("earlierText").value=old;store.set(null);}}
touch();sync();globalThis.reuse={get S(){return S;},get mode(){return mode;},get head(){return head;},get way(){return way;},test,look,VERSION,errors:()=>errors};
