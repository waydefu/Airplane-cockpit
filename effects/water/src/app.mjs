// SPDX-License-Identifier: GPL-2.0-only
// The page: looking around, and the automatic test. What the numbers mean is in judge.mjs.
import {createFrame} from "./lib/frame.mjs";
import {WEATHERS} from "./lib/state.mjs";
import {PLACES,VIEWS} from "./lib/camera.mjs";
import {VERSION,LEVELS,LEVEL_TITLES,TARGET,limiter,median,judge,runTest,words,report,rowOf} from "./judge.mjs";
import {OLD,NEW,CHANGES,FURTHER} from "./lib/tune.mjs";
import city from "./city/city.mjs";
import sky from "./sky/sky.mjs";
import cards from "./sky/sky-cheap.mjs";
import {weather} from "./weather/weather.mjs";
const $=id=>document.getElementById(id),canvas=$("view"),ask=new URLSearchParams(location.search),rain=weather(),KINDS={city,sky,"sky-cheap":cards,weather:rain},NAMES={city:"城市",sky:"天空",weather:"天氣"};
/** What the four amounts mean for each sample: its own level and how many times as much. */
const AMOUNT={low:["normal",.25,.25,.25],middle:["normal",1,1,1],high:["ultra",1,1,1],extreme:["ultra",4,8,8]};
const chosen=(ids,level)=>ids.map(id=>{const [l,...n]=AMOUNT[level];return {kind:KINDS[id],level:l,amount:n[id==="city"?0:id==="weather"?2:1]};});
const SIZES=[{id:"normal",title:"一般解析度",width:1828,height:822},{id:"fine",title:"精細解析度",width:2285,height:1027}];
const WAYS={old:OLD,new:NEW},PAIRS=[...["old","new"].map(from=>({id:"tiny-"+from,title:"幾乎不上色",from,set:{tiny:true},fixed:true,once:true})),...CHANGES.map(c=>({id:c.id,title:c.title,from:"old",set:c.set})),...FURTHER.map(c=>({id:c.id,title:c.title,from:"new",set:c.set}))];
const TEST_SCENES={main:{hours:20.5,weather:"rain",place:"mid",view:"windshield"},dry:{title:"晴天 1,000 呎",hours:10.5,weather:"clear",place:"mid",view:"windshield"},stand:{title:"停機位的雨夜",hours:20.5,weather:"rain",place:"stand",view:"windshield"},dusk:{title:"傍晚的停機位",hours:18.2,weather:"cloudy",place:"stand",view:"windshield"},cloud:{title:"雲裡、沒有座艙",hours:16.5,weather:"cloudy",place:"cloud",view:"open"}};
const SCENES={dry:{id:"dry",title:TEST_SCENES.dry.title},more:["stand","dusk","cloud"].map(id=>({id,title:TEST_SCENES[id].title,free:!VIEWS[TEST_SCENES[id].view].cockpit}))};
const WEATHER=["fog","clear","cloudy","rain","storm"],STORE="a320-outside-test";
const WAY_TITLES={old:"原本",split:"左右對照",new:"新版"};
const TOUR=[
  {title:"傍晚的停機位",note:"雲被夕陽照亮，街上的燈正要亮",hours:18.45,weather:"cloudy",place:"stand",view:"windshield"},
  {title:"夜裡的臺北，1,000 呎",note:"臺北市的街道與路燈數來自公開資料，市界外是示意",hours:20.5,weather:"clear",place:"mid",view:"right",air:true},
  {title:"雨夜",note:"雨刷掃過玻璃，地面映著燈",hours:20.5,weather:"rain",place:"stand",view:"windshield"},
  {title:"從白天到晚上",note:"一分鐘走完一個半小時",hours:17.6,weather:"cloudy",place:"mid",view:"open",rate:90},
  {title:"雷雨",note:"怕閃光的話，先到「更多」按「減少閃光」",hours:20.8,weather:"storm",place:"stand",view:"windshield"},
  {title:"雲底下，3,000 呎",note:"離雲底兩百多公尺，抬頭就是雲的肚子",hours:17.2,weather:"cloudy",place:"high",view:"open"},
  {title:"起霧的早晨",note:"能見度 600 公尺",hours:6.4,weather:"fog",place:"runway",view:"windshield"},
  {title:"白天的城市",note:"9,529 棟依建照外框，其餘房屋是示意",hours:9.5,weather:"clear",place:"mid",view:"right",air:true}
];
let frame=null,mode="home",level="middle",way="new",kind="sky",only="all",sharp=2,scene=0,last=0,gaps=[],told=0,ready="",halt="",problems=[],hurry=0,hidden=false;
const NO_ROOM="繪圖記憶體不夠",accept=limiter(),glErrors=[],quick=Number(ask.get("quick"))||1,shrink=Number(ask.get("shrink"))||1;
const store={get(){try{return localStorage.getItem(STORE);}catch{return null;}},set(v){try{v===null?localStorage.removeItem(STORE):localStorage.setItem(STORE,v);}catch{/* a file opened from another app may not store anything */}}};
const raf=()=>new Promise(r=>{const t=setTimeout(done,300),f=requestAnimationFrame(done);function done(){clearTimeout(t);cancelAnimationFrame(f);r();}});
const clock=h=>{h=((h%24)+24)%24;const m=Math.floor(h*60+1e-6)%1440;return `${String(m/60|0).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;};

// ---- pages
const shown=id=>{for(const p of ["home","look","result","trouble"])$(p).hidden=p!==id;$("busy").hidden=id!=="busy";$("more").hidden=true;$("cut").hidden=id!=="look"||way!=="split";mode=id;last=0;};
const wait=text=>{$("wait").hidden=!text;$("wait").textContent=text||"";};
function trouble(text){wait("");$("why").textContent=text;shown("trouble");}
function lost(e){e?.preventDefault();halt="lost";if(mode==="look"||mode==="home")trouble("手機把 3D 畫面收走了：可能是繪圖記憶體不夠，也可能是剛才切到別的程式。請重新載入；如果又發生，把「數量」調低一級再看。");}
async function start(){
  if(frame)return;wait("準備天空");await raf();
  frame=await createFrame({canvas,onProgress:f=>wait(`準備天空 ${Math.round(f*100)}%`),onProblem:(id,what,error)=>{problems.push(`${NAMES[id]||id} ${what}: ${String(error?.message||error).slice(0,160)}`);console.error(id,what,error);}});
  canvas.addEventListener("webglcontextlost",lost);if(matchMedia("(prefers-reduced-motion:reduce)").matches)setCalm(true);wait("");requestAnimationFrame(loop);
}
/** Notes the errors of GL. Gives back what it means in words: a refused command draws nothing, and nothing is quickly drawn. "": no error. */
function drain(where){const gl=frame.gl;let why="";for(let e,i=0;i<8&&(e=gl.getError())&&e!==gl.CONTEXT_LOST_WEBGL;i++){if(e===gl.OUT_OF_MEMORY||e===gl.INVALID_FRAMEBUFFER_OPERATION)why=NO_ROOM;else why||="有東西沒有畫出來";glErrors.push(`${where} ${e===gl.OUT_OF_MEMORY?"記憶體不足":e}`);}return why;}

// ---- looking
function place(o){const v=VIEWS[o.view];Object.assign(frame.head,{yaw:v.yaw,pitch:v.pitch,fov:v.fov});const tall=innerHeight>innerWidth;if(tall)frame.head.fov=o.air?58:Math.min(80,v.fov*1.25);frame.cockpit=v.cockpit&&!(tall&&o.air);if(tall&&o.air)frame.head.pitch=-10;Object.assign(frame.place,{id:o.place,seconds:0,move:true});}
function goto_(i){scene=(i+TOUR.length)%TOUR.length;const s=TOUR[scene];place(s);frame.world.set({hours:s.hours,weather:s.weather,clockRate:s.rate||1,weatherRate:1,settle:true});hurry=0;$("sceneTitle").textContent=s.title;$("sceneNote").textContent=s.note;$("weather").value=WEATHER.indexOf(s.weather);sync();}
function resize(){const w=innerWidth,h=innerHeight,k=Math.min(devicePixelRatio||1,sharp,Math.sqrt((sharp>2?2.4e6:1.7e6)/(w*h)))*shrink,W=Math.max(16,Math.round(w*k)),H=Math.max(16,Math.round(h*k));if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}}
/** The caption no longer fits once somebody changes the picture. */
function own(){$("sceneTitle").textContent=PLACES[frame.place.id].title;$("sceneNote").textContent="你自己調的畫面；按 ◀ ▶ 換下一幕";}
const key=()=>level+kind;
/** Builds what is not there yet; buttons are blocked by the message only as long as that takes. */
let queue=Promise.resolve();const load=()=>queue=queue.then(async()=>{
  if(mode!=="look"||ready===key())return;const want=key();frame.setCockpit(false);problems=[];wait("準備中");
  const list=chosen(["city",kind,"weather"],level),T={city:"蓋城市",sky:"堆雲","sky-cheap":"畫雲",weather:"下雨"};await frame.use(list,async k=>{wait(`正在${T[k.id]}…`);await raf();await raf();});
  if(frame.gl.isContextLost())return lost();drain("look");ready=want;showOnly();wait("");const bad=[...new Set(problems)];if(madeUp())bad.push("這支瀏覽器太舊，解不開真實資料，現在的地形、街道和房屋全部是示意");$("samples").textContent=bad.length?"沒有成功的部分："+bad.join("；"):"";if(want!==key())return load();
});
/** Without DecompressionStream the town is made up from noise; then nothing may be called real. */
const madeUp=()=>frame.samples.some(i=>i.kind.id==="city"&&i.made.info&&!i.made.info.real);
/** Old, new, or both in one picture with a line between them. */
function setWay(v){way=v;if(!frame)return;frame.split=way==="split"?.5:null;frame.set(way==="old"?OLD:NEW);$("cut").hidden=way!=="split"||mode!=="look";}
function showOnly(){frame.show(only==="all"?null:[only==="sky"?kind:only]);}
async function look(){shown("look");resize();await start();setWay(way);if(!$("sceneTitle").textContent)goto_(0);sync();await load();}
function group(id,entries,on,act){$(id).replaceChildren(...entries.map(([v,t])=>{const b=document.createElement("button");b.textContent=t;b.dataset.v=v;b.onclick=()=>{act(v);sync();};return b;}));groups.push([$(id),on]);}
const groups=[],sync=()=>{for(const [root,on] of groups)for(const b of root.children)b.setAttribute("aria-pressed",String(on(b.dataset.v)));$("weatherText").textContent=WEATHERS[WEATHER[$("weather").value]].title;$("weather").setAttribute("aria-valuetext",$("weatherText").textContent);};
function setCalm(on){frame.world.set({calm:on});$("calm").setAttribute("aria-pressed",String(on));}
function loop(now){
  requestAnimationFrame(loop);if(mode!=="look"||!ready||document.hidden||frame.gl.isContextLost()){last=0;return;}if(!accept(now))return;
  const d=last?now-last:0;last=now;if(d)gaps.push(d);resize();
  if(hurry>0){hurry-=d/1000;if(hurry<=0)frame.world.set({weatherRate:1});}
  frame.render(Math.min(.1,d/1000));if(now-told>500)tell(now);
}
function tell(now){told=now;const w=frame.world,h=((w.hours%24)+24)%24,fps=gaps.length?1000*gaps.length/gaps.reduce((a,b)=>a+b,0):0;gaps=[];$("line").textContent=`${fps?Math.round(fps):"–"} 幀（沒有真的座艙）\n${canvas.width}×${canvas.height}｜${LEVEL_TITLES[level]}｜${WAY_TITLES[way]}`;if(document.activeElement!==$("hours")||w.clockRate>1)$("hours").value=h;$("hoursText").textContent=clock(h);}
function touch(){
  const at=new Map();let apart=0,moved=0,began=0;
  canvas.onpointerdown=e=>{at.set(e.pointerId,[e.clientX,e.clientY]);try{canvas.setPointerCapture(e.pointerId);}catch{}if(at.size===1){moved=0;began=e.timeStamp;}apart=0;};
  canvas.onpointermove=e=>{const p=at.get(e.pointerId);if(!p||mode!=="look")return;const h=frame.head,k=h.fov/innerHeight,x=e.clientX-p[0],y=e.clientY-p[1];moved+=Math.abs(x)+Math.abs(y);
    if(at.size===1){h.yaw+=x*k;h.pitch=Math.max(-80,Math.min(85,h.pitch-y*k));} // drag right, look right: as in the game
    at.set(e.pointerId,[e.clientX,e.clientY]);if(at.size===2){const [a,b]=[...at.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(apart)h.fov=Math.max(12,Math.min(95,h.fov*apart/d));apart=d;}};
  canvas.onpointerup=canvas.onpointercancel=e=>{const one=at.size===1;at.delete(e.pointerId);apart=0;if(one&&mode==="look"&&e.type==="pointerup"&&moved<10&&e.timeStamp-began<350){if(!$("more").hidden)$("more").hidden=true;else $("deck").hidden=!$("deck").hidden;}};
  canvas.onwheel=e=>{if(mode==="look")frame.head.fov=Math.max(12,Math.min(95,frame.head.fov*Math.exp(e.deltaY*.001)));};
  canvas.onkeydown=e=>{const s={ArrowLeft:[-3,0],ArrowRight:[3,0],ArrowUp:[0,3],ArrowDown:[0,-3]}[e.key];if(!s||mode!=="look")return;e.preventDefault();frame.head.yaw+=s[0];frame.head.pitch=Math.max(-80,Math.min(85,frame.head.pitch+s[1]));};
}

// ---- the automatic test
function gpuName(){const gl=frame.gl,e=gl.getExtension("WEBGL_debug_renderer_info"),n=String(gl.getParameter(e?e.UNMASKED_RENDERER_WEBGL:gl.RENDERER)||"未知");return (/SwiftShader|(Adreno|Mali|Immortalis|Xclipse|PowerVR|Apple)[^,/]*/i.exec(n)?.[0]||n).trim().slice(0,40);}
const browserName=()=>{const u=navigator.userAgent;return /(?:Chrome|CriOS|Firefox|FxiOS)\/\d+/.exec(u)?.[0].replace("/"," ")||(/Version\/([\d.]+).*Safari/.exec(u)?"Safari "+/Version\/([\d.]+)/.exec(u)[1]:"其他瀏覽器");};
function makeBench(){
  const gl=frame.gl,timer=gl.getExtension("EXT_disjoint_timer_query_webgl2");let size=SIZES[0],current={ids:[],level:"low"},left=0,wrong="",seen=null,where="main";
  const stop=()=>halt||(gl.isContextLost()?"lost":hidden||document.hidden?"hidden":"");
  const count=()=>{for(const i of frame.samples){try{i.made.dispose?.();}catch{}left+=i.ctx.left;}};
  /** The same place, the same second and the same rain on the glass every time, so that two ways of drawing are asked for the same pictures. */
  const start=()=>{const s=TEST_SCENES[where];place({...s});frame.head.fov=VIEWS[s.view].fov;frame.world.set({hours:s.hours,weather:s.weather,clockRate:1,weatherRate:1,t:0,settle:true});frame.world.cloudX=frame.world.cloudZ=0;};
  return {
    now:()=>performance.now(),stop,
    async refresh(){const t=[];let b=0;await new Promise(done=>{const end=performance.now()+1200*quick;const f=now=>{if(b)t.push(now-b);b=now;performance.now()<end&&!stop()?requestAnimationFrame(f):done();};requestAnimationFrame(f);});const m=median(t.slice(3)),near=t.slice(3).filter(x=>Math.abs(x-m)<m*.25);return globalThis.paceHook?.refresh||(m?near.reduce((a,b)=>a+b,0)/near.length:1000/60);},
    async load(ids,l){count();const got=await frame.use(chosen(ids,l),async k=>{$("clock").dataset.part=`準備${NAMES[k.id]}`;await raf();});$("clock").dataset.part="";current={ids,level:l};let short=false;if(!stop()){frame.render(1/60);short=drain(ids.length?"窗外":"替身")===NO_ROOM;}await raf();return {failed:[...ids.filter(i=>!got.includes(i)).map(i=>NAMES[i]),...(short&&!stop()?[NO_ROOM]:[])]};},
    make(o){frame.split=null;frame.set({...OLD,...o});},
    size(s){size=s;frame.rest();canvas.width=Math.round(s.width*shrink);canvas.height=Math.round(s.height*shrink);},
    scene(id){where=id;start();},
    /** Why the pictures since the last call were not whole: their times would look better than they are. */
    fault(){let w=wrong;wrong="";if(!stop()){w=drain(size.title)||w;const gone=current.ids.filter(i=>!frame.samples.some(x=>x.kind.id===i)).map(i=>NAMES[i]);if(gone.length)w=gone.join("、")+"出錯，沒有畫";if(gl.drawingBufferWidth<canvas.width||gl.drawingBufferHeight<canvas.height)w||="瀏覽器把畫面縮小了";}return stop()?"":w;},
    memory(){return frame.bytes().samples.reduce((a,b)=>a+b.texture+b.buffer,0)/1e6;},
    async free(){count();await frame.use([]);frame.rest();const n=left;left=0;return n;},
    /** Shows pictures as the game does, at most 60 a second, for `ms` after `warm`. Gives back the time between them. */
    play({times,warm,ms}){start();if(times===1)frame.rest();ms*=quick;warm*=quick;return new Promise(done=>{
      const out=[],cpu=[],gpu=[],waiting=[],ok=limiter();let from=0,before=0,drawn=0;const poll=()=>{while(waiting.length&&gl.getQueryParameter(waiting[0],gl.QUERY_RESULT_AVAILABLE)){const q=waiting.shift(),x=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;gl.deleteQuery(q);if(!gl.getParameter(timer.GPU_DISJOINT_EXT)&&x>0)gpu.push(x);}};
      const end=()=>{if(timer)for(const q of waiting)gl.deleteQuery(q);done({gaps:globalThis.paceHook?.gaps?.({times,size:size.id,scene:frame.place.id,tune:{...frame.tune},...current})||out,cpu:median(cpu),gpu:median(gpu)});};
      const f=now=>{try{picture(now);}catch(e){if(!gl.isContextLost()){wrong||=String(e.message||e).slice(0,80);console.error(e);}else halt||="lost";end();}},picture=now=>{
        if(stop())return end();if(!ok(now))return requestAnimationFrame(f);from||=now;const count_=now-from>=warm&&drawn>2;if(before&&count_)out.push(now-before);before=now;
        if(count_&&now-from>warm+ms&&out.length>(quick<1?1:7))return end();if(now-from>9000+ms)return end(); // too slow to wait for
        const a=performance.now(),q=timer&&count_&&drawn%6===0&&waiting.length<6?gl.createQuery():null;if(q)gl.beginQuery(timer.TIME_ELAPSED_EXT,q);frame.render(1/60,times);if(q){gl.endQuery(timer.TIME_ELAPSED_EXT);waiting.push(q);}
        if(count_)cpu.push(performance.now()-a);drawn++;if(timer)poll();requestAnimationFrame(f);};requestAnimationFrame(f);});},
    /**
     * ms for one picture without waiting for the display. Four pictures first, not counted: programs are finished and pictures made at their
     * first use. Four more say how many are needed and keep the clock of the GPU up. An even number is counted, because some work is done on
     * every second picture.
     */
    async timed(ms){try{start();frame.burst(4);let t=frame.burst(4);seen=frame.glance;if(globalThis.paceHook?.ms)t=globalThis.paceHook.ms({...current,size:size.id,scene:frame.place.id,tune:{...frame.tune}});else if(t<200)t=frame.burst(2*Math.max(1,Math.min(40,Math.round(ms*quick/2/Math.max(t,.3)))));if(frame.blank&&!frame.tune.tiny)wrong||="畫面是空的";await raf();return t;}catch(e){if(gl.isContextLost())halt||="lost";else wrong||=String(e.message||e).slice(0,80);return 0;}},
    /** Mean brightness of 8 x 8 parts of the eighth picture of the last timing: old and new are then at the same moment, however many each has drawn since. */
    glance:()=>frame.tune.tiny?null:seen
  };
}
async function test(){
  shown("busy");$("now").textContent="準備中";$("clock").textContent="";$("bar").firstChild.style.width="0";halt="";hidden=false;ready="";problems=[];glErrors.length=0;let lock=null,result=null,error=null;
  let turned=0,tall=innerHeight>innerWidth;const turn=()=>{const t=innerHeight>innerWidth;if(t!==tall){tall=t;turned++;}};const hide=()=>{if(document.hidden)hidden=true;},began=performance.now(),tick=setInterval(()=>{const s=(performance.now()-began)/1000|0;$("clock").textContent=`${$("clock").dataset.part||"請讓畫面亮著，不要切換程式"}｜${s/60|0}:${String(s%60).padStart(2,"0")}`;$("bar").firstChild.style.width=Math.min(97,100*(1-Math.exp(-s/130)))+"%";},500);
  addEventListener("resize",turn);document.addEventListener("visibilitychange",hide);try{lock=await navigator.wakeLock?.request("screen");}catch{}
  const about=()=>({gpu:gpuName(),browser:browserName(),screen:`螢幕 ${innerWidth}×${innerHeight}，每點 ${+(devicePixelRatio||1).toFixed(2)}，反鋸齒 ${frame.antialias} 倍`,sizes:SIZES,scenes:SCENES});let info={gpu:"未知",browser:browserName(),screen:"",sizes:SIZES,scenes:SCENES},step="";
  const full=r=>report(r,info)+(glErrors.length?`\n繪圖錯誤：${[...new Set(glErrors)].slice(0,3).join("；")}`:"")+(problems.length?`\n${[...new Set(problems)].slice(0,2).join("\n")}`:"");
  try{
    await start();info=about();frame.split=null;await frame.use([]);frame.setCockpit(true);if(sceneCalm===null)sceneCalm=frame.world.calm;frame.world.set({calm:true});
    let sofar=null;const keep=()=>store.set(`沒有跑完，停在：${step}\n${sofar?full(sofar):`${VERSION}｜${info.gpu}｜${info.browser}`}`);
    result=await runTest(makeBench(),{sizes:SIZES,ways:WAYS,pairs:PAIRS,scenes:SCENES,soak:20000,say:t=>{$("now").textContent=step=t;keep();},onRow:r=>{sofar=r;keep();}});
  }catch(e){error=e;console.error(e);}
  clearInterval(tick);removeEventListener("resize",turn);if(result)result.turned=turned;document.removeEventListener("visibilitychange",hide);try{await lock?.release();}catch{}store.set(null);
  if(frame&&!frame.gl.isContextLost()){await frame.use([]);frame.rest();frame.setCockpit(false);frame.world.set({calm:sceneCalm});sceneCalm=null;}
  if(error&&!result)return trouble("測試時發生錯誤："+String(error.message||error).slice(0,300)+(halt==="lost"?"（手機把 3D 畫面收走了）":""));
  showResult(result,full(result));return result;
}
let sceneCalm=null;
function showResult(r,text){
  const w=words(r,SIZES,SCENES);$("headline").textContent=w.headline;$("headline").className=w.good?"":"bad";$("lines").replaceChildren(...w.lines.map(t=>{const l=document.createElement("li");l.textContent=t;return l;}));
  const el=(t,x,a={})=>{const e=document.createElement(t);if(x!==undefined)e.textContent=x;for(const k in a)e.setAttribute(k,a[k]);return e;},table=(title,heads,rows)=>{const t=el("table");t.append(el("caption",title));const h=el("tr");h.append(el("th",""),...heads.map(x=>el("th",x,{scope:"col"})));t.append(h);for(const [name,...cells] of rows){const q=el("tr");q.append(el("th",name,{scope:"row"}),...cells.map(([x,c])=>el("td",x,{class:c||""})));t.append(q);}return t;};
  const ms=(x,s)=>x?.ms?[`${x.ms}${x.one?.kind==="holds"?x.times>1?" ✓✓":" ✓":x.one?" ✕":""}`,x.broken||x.one&&x.one.kind!=="holds"?"n":SCENES.more.some(c=>c.free&&c.id===x.scene)?"":x.ms<=TARGET[s.id]?"yy":x.way==="new"?"n":""]:["·"],sizes=SIZES.filter(s=>r.rows.some(x=>x.size===s.id)),T=[];
  if(sizes.length){const all=[{id:"main",title:"雨夜 1,000 呎"},SCENES.dry,...SCENES.more].filter(c=>r.rows.some(x=>x.scene===c.id));for(const s of sizes)T.push(table(`${s.title} ${s.width}×${s.height}：一張要幾毫秒，越小越好（目標 ${TARGET[s.id]} 以內）`,["原本","新版"],all.filter(c=>r.rows.some(x=>x.scene===c.id&&x.size===s.id)).map(c=>[c.title,...["old","new"].map(q=>ms(rowOf(r,q,c.id,s.id),s))])));}
  const list=[...new Map(r.pairs.map(p=>[p.id,p])).values()];if(list.length)for(const [from,title] of [["old","原本只改一項，省幾毫秒"],["new","新版再改一項，省幾毫秒"]]){const L=list.filter(p=>p.from===from);if(L.length)T.push(table(title,sizes.map(s=>s.title.slice(0,2)),L.map(p=>[p.title,...sizes.map(s=>{const x=r.pairs.find(y=>y.id===p.id&&y.size===s.id);return !x?["·"]:!x.clear?["分不出"]:[(x.saves>0?"":"多花 ")+Math.abs(x.saves),x.saves>0?"y":"n"];})])));}
  $("tables").replaceChildren(...T);
  $("legend").hidden=!r.rows.length;$("text").value=text;$("copied").textContent="按一下，再貼到對話裡。拍下面這一塊也可以。";shown("result");$("text").style.height="auto";$("text").style.height=($("text").scrollHeight||300)+4+"px";$("result").scrollTop=0;$("again").disabled=$("toLook").disabled=halt==="lost";level="middle";$("again").textContent=halt==="lost"?"要再測，請重新載入":"再測一次";
}
async function copy(from,to){let ok=true;try{await navigator.clipboard.writeText(from.value);}catch{from.focus();from.select();ok=document.execCommand("copy");}to.textContent=ok?"已複製，貼到對話裡就可以。":"沒辦法自動複製。請長按下面的文字，或拍照。";}

// ---- wiring
group("way",Object.entries(WAY_TITLES),v=>v===way,v=>setWay(v));
group("only",[["all","全部"],["city","城市"],["sky","天空"],["weather","天氣"]],v=>v===only,v=>{only=v;if(ready)showOnly();});
group("amount",LEVELS.map(l=>[l,LEVEL_TITLES[l]]),v=>v===level,v=>{level=v;load();});
group("places",Object.entries(PLACES).map(([id,o])=>[id,o.title]),v=>v===frame?.place.id,v=>{Object.assign(frame.place,{id:v,seconds:0});own();});
let viewNow="";group("views",Object.entries(VIEWS).map(([id,o])=>[id,o.title]),v=>v===viewNow,v=>{viewNow=v;place({view:v,place:frame.place.id});});
group("rates",[[1,"真實"],[90,"90 倍"],[600,"600 倍"]],v=>Number(v)===frame?.world.clockRate,v=>frame.world.set({clockRate:Number(v)}));
group("sharp",[[2,"一般"],[2.5,"精細"]],v=>Number(v)===sharp,v=>{sharp=Number(v);});
group("clouds",[["sky","立體"],["sky-cheap","卡片（省力）"]],v=>v===kind,v=>{kind=v;load();});
$("hours").oninput=e=>{frame.world.set({hours:Number(e.target.value),clockRate:1});$("hoursText").textContent=clock(Number(e.target.value));own();sync();};$("hours").onchange=()=>$("hours").blur();
$("weather").oninput=e=>{frame.world.set({weather:WEATHER[e.target.value],weatherRate:20});hurry=22;own();sync();}; // the change itself is worth seeing: twenty times as fast as in nature
$("calm").onclick=()=>setCalm(!frame.world.calm);$("full").hidden=!document.documentElement.requestFullscreen;$("full").onclick=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{});};document.addEventListener("fullscreenchange",()=>$("full").setAttribute("aria-pressed",String(!!document.fullscreenElement)));
$("before").onclick=()=>goto_(scene-1);$("next").onclick=()=>goto_(scene+1);$("open").onclick=()=>{$("more").hidden=!$("more").hidden;if(!$("more").hidden)$("close").focus({preventScroll:true});};$("close").onclick=()=>{$("more").hidden=true;$("open").focus();};
$("back").onclick=()=>shown("home");const safely=f=>()=>f().catch(e=>{console.error(e);trouble("無法啟動："+String(e.message||e).slice(0,300));});
$("goLook").onclick=$("toLook").onclick=safely(look);$("goTest").onclick=$("again").onclick=safely(test);$("stop").onclick=()=>{halt||="user";$("now").textContent="正在停止";};$("reload").onclick=()=>location.reload();
$("copy").onclick=()=>copy($("text"),$("copied"));$("earlierCopy").onclick=()=>copy($("earlierText"),$("earlierCopy"));$("credits").textContent=[...new Set(Object.values(KINDS).flatMap(k=>k.credits||[]))].join("\n");
$("real").replaceChildren(...[city,sky,rain].map(k=>{const l=document.createElement("li");l.textContent=k.note;return l;}));
{const old=store.get();if(old){$("earlier").hidden=false;$("earlierText").value=old;store.set(null);}}
touch();sync();globalThis.outside={get frame(){return frame;},get mode(){return mode;},get ready(){return ready;},get problems(){return problems;},glErrors,test,look,goto:goto_,VERSION,judge,TUNE:{OLD,NEW,CHANGES,FURTHER}};
