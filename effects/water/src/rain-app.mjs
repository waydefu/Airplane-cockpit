// SPDX-License-Identifier: GPL-2.0-only
// The rain page: look at the water on the glass at any speed, and a short measurement.
import {createFrame} from "./lib/frame.mjs";
import {NEW} from "./lib/tune.mjs";
import {createRide} from "./ride.mjs";
import {rateOf} from "./water/rain-logic.mjs";
import {limiter,median,slowLimit} from "./judge.mjs";
import city from "./city/city.mjs";
import sky from "./sky/sky.mjs";
import {weather} from "./weather/weather.mjs";
const $=id=>document.getElementById(id),canvas=$("view"),ask=new URLSearchParams(location.search),ride=createRide(),rain=weather(),accept=limiter();
const OLD_WATER={...NEW,water:false},NEW_WATER=NEW,VIEWS_={front:{title:"前面",yaw:-3,pitch:2,fov:50},left:{title:"左窗",yaw:-62,pitch:0,fov:58},right:{title:"右邊",yaw:40,pitch:0,fov:56}};
let frame=null,mode="home",way="new",last=0,gaps=[],told=0,problems=[],hour=14,wet=.4,halt="",knob=0;
const raf=()=>new Promise(r=>requestAnimationFrame(r)),wait=t=>{$("wait").hidden=!t;$("wait").textContent=t||"";};
const shown=id=>{for(const p of ["home","look","result","trouble"])$(p).hidden=p!==id;$("busy").hidden=id!=="busy";$("cut").hidden=id!=="look"||way!=="split";mode=id;last=0;};
function trouble(text){wait("");$("why").textContent=text;shown("trouble");}
async function start(){
  if(frame)return;wait("準備天空");await raf();
  frame=await createFrame({canvas,onProgress:f=>wait(`準備天空 ${Math.round(f*100)}%`),onProblem:(id,what,error)=>{problems.push(`${id} ${what}: ${String(error?.message||error).slice(0,900)}`);console.error(id,what,error);}});
  frame.poseNow=ride.pose;frame.shared.wipers=[0,0];frame.shared.reduced=matchMedia("(prefers-reduced-motion:reduce)").matches;canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();halt="lost";trouble("手機把 3D 畫面收走了，可能是繪圖記憶體不夠。請重新載入。");});
  frame.set(NEW_WATER);frame.setCockpit(ask.get("light")===null);const T={city:"蓋城市",sky:"堆雲",weather:"下雨"};
  await frame.use([city,sky,rain].map(kind=>({kind,level:"normal",amount:1})),async k=>{wait(`正在${T[k.id]}…`);await raf();await raf();});frame.cockpit=true;look_("front");setWeather();wait("");if(problems.length)$("bad").textContent="沒有成功的部分："+problems.join("；");requestAnimationFrame(loop);
}
function look_(id){const v=VIEWS_[id];Object.assign(frame.head,{yaw:v.yaw,pitch:v.pitch,fov:innerHeight>innerWidth?Math.min(80,v.fov*1.35):v.fov});}
function setWeather(){frame.world.set({hours:hour,rain:wet,clockRate:1,weatherRate:1,settle:true});}
function setWay(v){way=v;frame.split=v==="split"?.5:null;frame.set(v==="old"?OLD_WATER:NEW_WATER);$("cut").hidden=v!=="split"||mode!=="look";}
function advance(dt){ride.pass(dt);if(ride.hop){frame.shared.hop=true;ride.hop=false;}}
function resize(){const w=innerWidth,h=innerHeight,shrink=Number(ask.get("shrink"))||1,k=Math.min(devicePixelRatio||1,3,Math.sqrt(1.7e6/(w*h)))*shrink,W=Math.max(16,Math.round(w*k)),H=Math.max(16,Math.round(h*k));if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}}
function loop(now){
  requestAnimationFrame(loop);if(mode!=="look"||document.hidden||halt||rainTest.hold){last=0;return;}if(!accept(now))return;const d=last?now-last:0;last=now;if(d)gaps.push(d);resize();const dt=Math.min(.1,d/1000);advance(dt);frame.render(dt);if(now-told>500)tell(now);
}
function tell(now){told=now;const fps=gaps.length?1000*gaps.length/gaps.reduce((a,b)=>a+b,0):0;gaps=[];$("line").textContent=`${fps?Math.round(fps):"–"} 幀（沒有真的座艙）　${canvas.width}×${canvas.height}`;}
const groups=[],sync=()=>{for(const [root,on] of groups)for(const b of root.children)b.setAttribute("aria-pressed",String(on(b.dataset.v)));$("speedText").textContent=`${Math.round(ride.v)} 節`;$("rainText").textContent=wet<=0?"沒下":`${rateOf(wet).toFixed(rateOf(wet)<3?1:0)} 毫米／時`;};
function group(id,entries,on,act){$(id).replaceChildren(...entries.map(([v,t])=>{const b=document.createElement("button");b.textContent=t;b.dataset.v=v;b.onclick=()=>{act(v);sync();};return b;}));groups.push([$(id),on]);}
function touch(){
  const at=new Map();let apart=0,moved=0,began=0;
  canvas.onpointerdown=e=>{at.set(e.pointerId,[e.clientX,e.clientY]);try{canvas.setPointerCapture(e.pointerId);}catch{}if(at.size===1){moved=0;began=e.timeStamp;}apart=0;};
  canvas.onpointermove=e=>{const p=at.get(e.pointerId);if(!p||mode!=="look")return;const h=frame.head,k=h.fov/innerHeight,x=e.clientX-p[0],y=e.clientY-p[1];moved+=Math.abs(x)+Math.abs(y);if(at.size===1){h.yaw+=x*k;h.pitch=Math.max(-60,Math.min(70,h.pitch-y*k));}
    at.set(e.pointerId,[e.clientX,e.clientY]);if(at.size===2){const [a,b]=[...at.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(apart)h.fov=Math.max(12,Math.min(95,h.fov*apart/d));apart=d;}};
  canvas.onpointerup=canvas.onpointercancel=e=>{const one=at.size===1;at.delete(e.pointerId);apart=0;if(one&&mode==="look"&&e.type==="pointerup"&&moved<10&&e.timeStamp-began<350)$("deck").hidden=!$("deck").hidden;};
  canvas.onwheel=e=>{if(mode==="look")frame.head.fov=Math.max(12,Math.min(95,frame.head.fov*Math.exp(e.deltaY*.001)));};
  canvas.onkeydown=e=>{const s={ArrowLeft:[-3,0],ArrowRight:[3,0],ArrowUp:[0,3],ArrowDown:[0,-3]}[e.key];if(!s||mode!=="look")return;e.preventDefault();frame.head.yaw+=s[0];frame.head.pitch=Math.max(-60,Math.min(70,frame.head.pitch+s[1]));};
}
async function look(){shown("look");resize();await start();sync();}
// ---- the short measurement: the same picture with the old and the new water, in turns
const SIZE=[1828,822],ROUNDS=5,quick=ask.get("quick")!==null;let stopped="",running=false;
const TESTS=[{id:"stand",title:"停機位的雨夜",mode:"stand",v:0,rain:.4,hour:20.5,knob:0},{id:"wiper",title:"停機位大雨、雨刷快",mode:"stand",v:0,rain:1,hour:20.5,knob:2},{id:"fly",title:"雨夜 1,000 呎、140 節",mode:"air",v:140,rain:.4,hour:20.5,knob:0}];
const spread=a=>{const s=[...a].sort((x,y)=>x-y);return s.length>2?(s[s.length-2]-s[1])/2:0;},ms=x=>x.toFixed(1);
function gpuName(){const gl=frame.gl,e=gl.getExtension("WEBGL_debug_renderer_info"),n=String(gl.getParameter(e?e.UNMASKED_RENDERER_WEBGL:gl.RENDERER)||"未知");return (/SwiftShader|(Adreno|Mali|Immortalis|Xclipse|PowerVR|Apple)[^,/]*/i.exec(n)?.[0]||n).trim().slice(0,40);}
const browserName=()=>/(?:Chrome|CriOS|Firefox|FxiOS)\/\d+/.exec(navigator.userAgent)?.[0].replace("/"," ")||"其他瀏覽器";
function stage(t){Object.assign(ride,{mode:t.mode,v:t.v,a:-1000,far:5200,turn:.35});frame.shared.hop=true;frame.shared.wipers=[t.knob,t.knob];Object.assign(frame.head,{yaw:-3,pitch:2,fov:50});frame.world.set({hours:t.hour,rain:t.rain,clockRate:1,weatherRate:1,t:0,settle:true});frame.world.cloudX=frame.world.cloudZ=0;}
/** ms for one picture, nothing to wait for: some to warm up and to see how many are needed, then an even number that counts. */
async function timed(t,water){stage(t);frame.set(water);frame.onStep=advance; // the aircraft moves on in every picture that is measured
  try{frame.burst(4);const a=frame.burst(4),n=quick?2:2*Math.max(1,Math.min(30,Math.round(350/Math.max(a,.5))));const r=a>200?a:frame.burst(n);if(frame.blank)throw Error("畫面是空的");speeds[t.id]=rain_speed();await raf();return r;}finally{frame.onStep=null;}}
const speeds={},rain_speed=()=>Math.round(frame.samples.find(i=>i.kind.id==="weather")?.made.state?.v??-1);
/** The new water in its hardest moment as a game would show it. */
const soak=(t,time)=>new Promise(done=>{stage(t);frame.set(NEW_WATER);frame.rest();const out=[],ok=limiter();let from=0,before=0;const f=now=>{if(stopped||frame.gl.isContextLost())return done(out);if(!ok(now))return requestAnimationFrame(f);from||=now;if(before&&now-from>1000)out.push(now-before);const d=before?Math.min(.1,(now-before)/1000):1/60;before=now;if(now-from>time+1000)return done(out);advance(d);frame.render(d);requestAnimationFrame(f);};requestAnimationFrame(f);});
async function goTest(){
  if(running)return;running=true;stopped="";shown("busy");$("now").textContent="準備中";const began=performance.now(),keep={hour,wet,knob,way,mode:ride.mode,v:ride.v},rows=TESTS.map(t=>({t,old:[],new:[]}));let lock=null,error="",gaps_=[],done=0;const all=ROUNDS*TESTS.length*2+4,step=()=>{$("bar").firstChild.style.width=Math.min(100,100*++done/all)+"%";},tick=setInterval(()=>{$("clock").textContent=`請讓畫面亮著，不要切換程式｜${Math.round((performance.now()-began)/1000)} 秒`;},500),hide=()=>{if(document.hidden)stopped="中途切到別的程式";};
  document.addEventListener("visibilitychange",hide);try{lock=await navigator.wakeLock?.request("screen");}catch{}
  try{await start();frame.split=null;const shrink=Number(ask.get("shrink"))||1;canvas.width=Math.round(SIZE[0]*shrink);canvas.height=Math.round(SIZE[1]*shrink);
    for(let k=0;k<ROUNDS&&!stopped;k++)for(const r of k&1?[...rows].reverse():rows)for(const w of k&1?["new","old"]:["old","new"]){if(stopped)break;if(performance.now()-began>48000){stopped="時間到，只算已經測完的";break;}$("now").textContent=`${r.t.title}（第 ${k+1} 輪）`;r[w].push(await timed(r.t,w==="old"?OLD_WATER:NEW_WATER));step();}
    if(!stopped){$("now").textContent="連續畫 6 秒：停機位大雨、雨刷快";gaps_=await soak(TESTS[1],quick?300:6000);for(let i=0;i<4;i++)step();}
  }catch(e){error=String(e.message||e).slice(0,200);console.error(e);}
  clearInterval(tick);document.removeEventListener("visibilitychange",hide);try{await lock?.release();}catch{}running=false;
  if(halt==="lost"||frame?.gl.isContextLost()){halt="lost";return trouble("測試時手機把 3D 畫面收走了。重新載入後可以再試一次。");}if(!frame)return trouble("3D 畫面打不開。"+error);
  frame.rest();({hour,wet,knob}=keep);ride.mode=keep.mode;ride.v=keep.v;frame.shared.wipers=[knob,knob];setWeather();setWay(keep.way);look_("front");
  const lines=[],good=rows.filter(r=>r.old.length>2&&r.new.length>2);for(const r of good){r.d=r.old.map((x,i)=>r.new[i]===undefined?null:x-r.new[i]).filter(x=>x!==null);r.save=median(r.d);r.noise=Math.max(.2,spread(r.d));lines.push(`${r.t.title}：原本 ${ms(median(r.old))}｜新版 ${ms(median(r.new))}｜${Math.abs(r.save)<=r.noise?"差不多":r.save>0?`省 ${ms(r.save)}`:`多 ${ms(-r.save)}`}（來回 ±${ms(r.noise)}）`);}
  const fps=gaps_.length?1000*gaps_.length/gaps_.reduce((a,b)=>a+b,0):0,low=gaps_.length?1000/([...gaps_].sort((a,b)=>b-a)[Math.floor(gaps_.length/100)]||1):0,top=rows[0],enough=fps>58&&low>slowLimit();
  $("headline").textContent=!good.length?"沒有測完，沒有結果。":`停機位的雨夜：新版一張 ${ms(median(top.new))} 毫秒，原本 ${ms(median(top.old))}。${fps?`連續畫每秒 ${Math.round(fps)} 幀${enough?"。":"，不夠 60。"}`:""}`;$("headline").className=good.length&&(!fps||enough)?"":"bad";
  $("text").value=[`A320 雨水測試 1｜${gpuName()}｜${browserName()}`,`螢幕 ${innerWidth}×${innerHeight}，每點 ${+(devicePixelRatio||1).toFixed(2)}，反鋸齒 ${frame.antialias} 倍`,`畫 ${SIZE.join("×")}，座艙是替身；一張幾毫秒（不等螢幕），兩種輪流各 ${Math.max(...rows.map(r=>r.new.length))} 次取中間`,...lines,fps?`新版連續 6 秒（大雨、雨刷快）：平均 ${ms(fps)}，最慢的 1% ${ms(low)} 幀`:"",stopped?`沒有做完：${stopped}`:"",error?`錯誤：${error}`:"",problems.length?`問題：${[...new Set(problems)].slice(0,2).join("；")}`:"",`共 ${Math.round((performance.now()-began)/1000)} 秒`].filter(Boolean).join("\n");
  $("copied").textContent="按一下，再貼到對話裡。";shown("result");sync();
}
async function copy(){let ok=true;try{await navigator.clipboard.writeText($("text").value);}catch{$("text").focus();$("text").select();ok=document.execCommand("copy");}$("copied").textContent=ok?"已複製，貼到對話裡就可以。":"沒辦法自動複製。請長按上面的文字，或拍照。";}
group("way",[["old","原本"],["split","左右對照"],["new","新版"]],v=>v===way,setWay);
group("knob",[["0","雨刷關"],["1","慢"],["2","快"]],v=>Number(v)===knob,v=>{knob=Number(v);frame.shared.wipers=[knob,knob];});
group("day",[["14","白天"],["20.5","晚上"]],v=>Number(v)===hour,v=>{hour=Number(v);frame.world.set({hours:hour});});
group("mode",[["stand","停機位"],["ground","跑道上"],["air","1,000 呎"],["approach","進場"]],v=>v===ride.mode,v=>{ride.mode=v;if(v==="stand"||v==="ground"&&ride.v>150)ride.v=0;else if(v!=="ground"&&ride.v<120)ride.v=140;if(v==="approach")ride.far=5200;$("speed").value=ride.v;});
group("where",Object.entries(VIEWS_).map(([k,v])=>[k,v.title]),()=>false,look_);
$("speed").oninput=()=>{ride.v=Number($("speed").value);sync();};$("rain").oninput=()=>{wet=Number($("rain").value);frame.world.set({rain:wet,settle:true});sync();};
$("goLook").onclick=look;$("back").onclick=()=>shown("home");$("reload").onclick=()=>location.reload();$("goTest").onclick=$("again").onclick=goTest;$("stop").onclick=()=>{stopped="按了停止";};$("copy").onclick=copy;$("credits").textContent=[...new Set([city,sky,rain].flatMap(k=>k.credits||[]))].join("\n");$("toLook").onclick=look;
touch();
globalThis.rainTest={get frame(){return frame;},ride,rain,OLD_WATER,NEW_WATER,speeds,problems,look,setWay,advance,test:goTest,hold:false,get mode(){return mode;}};
