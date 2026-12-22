// SPDX-License-Identifier: GPL-2.0-only
// Start-up and wiring. Interface parts live in ui.mjs, rendering in viewer.mjs, aircraft state in sim.mjs.
import {initialState,operate,adjustFcu,advance,readouts,hasAc,apuSpoolingDown,CONTROL_LABELS} from "./sim.mjs";
import {legend,stateText,nextStep,clockText,taipeiHours,benchmarkVerdict} from "./guide.mjs";
import {qs,toast,createSheet,bindStepper,markChoice,loadSettings,saveSettings,keepForReload,takeKept} from "./ui.mjs";
import {createProgress} from "./progress-logic.mjs";
import {createLoading} from "./loading.mjs";
import {downloads,DownloadError} from "./download.mjs";
import {fetchCode,importModule} from "./code.mjs";
const settings=loadSettings();
let state=initialState(),viewer=null,audio=null,atc=null,started=false,busy=false,soundBusy=false,selectedView="captain",codeBroken=false,freshCode=false;
const controls=[...document.querySelectorAll("[data-control]")].map(button=>({
  button,id:button.dataset.control,light:button.querySelector("i"),text:button.querySelector("small")
}));
const progress=createProgress(),loading=createLoading({progress,downloads,onApply:()=>void begin()});
const sheet=createSheet({onChange:(_name,insets)=>{viewer?.setInsets?.(insets);loading.render();}});
function setText(el,text){if(el.textContent!==text)el.textContent=text;}
function lamp(id,live,busy){const c=qs(id).classList;c.toggle("is-live",!!live);c.toggle("is-busy",!!busy);}
function refresh(){
  const r=readouts(state),step=settings.coach?nextStep(state):null;
  setText(qs("powerReadout"),r.power);setText(qs("apuReadout"),r.apu);setText(qs("irsReadout"),r.ir.replace("（示意）",""));
  setText(qs("speedReadout"),r.speed);setText(qs("headingReadout"),r.heading);setText(qs("altitudeReadout"),r.altitude);
  lamp("lampPower",hasAc(state));lamp("lampApu",state.apuAvailable,state.apuStarting);lamp("lampIrs",state.ir.some(Boolean));
  for(const c of controls){
    const l=legend(state,c.id);
    setText(c.light,l.text);if(c.light.dataset.tone!==l.tone)c.light.dataset.tone=l.tone;
    setText(c.text,stateText(state,c.id));
    c.button.classList.toggle("is-next",!!step&&!step.waiting&&step.id===c.id);
  }
  qs("coach").hidden=!started||!step||step.waiting||sheet.current!==null;
  if(step){setText(qs("coachCount"),(step.index+1)+"/"+step.total);setText(qs("coachText"),step.text);}
  setText(qs("coachToggle"),settings.coach?"關閉逐步引導":"顯示逐步引導");
  setText(qs("panelHint"),hasAc(state)?"按鍵沒有亮燈代表正常或自動，這是 A320 的暗座艙設計。":"目前沒有交流電，螢幕、慣性系統與 FCU 無法使用。");
  viewer?.updateDisplays();
}
// Every state change goes through here so sound, 3D feedback and the panel never disagree.
function change(run){
  const before=structuredClone(state),message=run();
  audio?.sync(state,before);refresh();
  return message;
}
function act(name,dir=1){
  audio?.press?.(name);viewer?.press?.(name,dir);
  const message=change(()=>operate(state,name,dir));
  toast((CONTROL_LABELS[name]||name)+"："+message);
}
const FCU_KNOB={speed:"spd-sel",heading:"hdg_sel",altitude:"alt-sel"};
function adjust(key,delta){audio?.press?.(FCU_KNOB[key]);viewer?.press?.(FCU_KNOB[key],Math.sign(delta));toast("FCU："+change(()=>adjustFcu(state,key,delta)));}
function setView(id){
  selectedView=id;markChoice("view",id);viewer?.setView(id);
}
function setTime(hours,{save=true}={}){
  settings.time=hours;qs("timeRange").value=String(hours);qs("timeReadout").textContent=clockText(hours);
  viewer?.setTime?.(hours);audio?.setTime?.(hours);if(save)saveSettings(settings);
}
function setWeather(id){settings.weather=id;markChoice("weather",id);viewer?.setWeather?.(id);audio?.setWeather?.(id);listRadio();saveSettings(settings);}
function setTier(id){settings.tier=id;markChoice("tier",id);viewer?.setTier?.(id);saveSettings(settings);}

/** Sound and the radio demo. The retry button calls it again if one of them could not be fetched. */
async function startAudio(){
  if(soundBusy)return;soundBusy=true;
  let missing=null,note="";
  if(!audio)try{
    const {createAudio}=await importModule("audio.mjs");
    audio=createAudio({baseUrl:new URL("./public/audio/",document.baseURI).href,
      onError:(name,error)=>progress.done("sound","有聲音沒有下載成功（"+name+"），使用時會再試："+error.message)});
    for(const [bus,volume] of Object.entries(settings.volume))audio.setVolume(bus,volume);
    await audio.unlock();
    audio.setWeather?.(settings.weather);audio.setTime?.(settings.time);audio.sync(state,initialState());
  }catch(error){
    audio=null;console.warn("音效無法使用",error);
    if(error instanceof DownloadError)missing=error;
    else{note="無法啟動（"+error.message+"）";toast("這個瀏覽器無法播放聲音，其他功能不受影響。");}
  }
  // Subtitles work without sound, so the radio demo does not depend on the step above; sound may also arrive later.
  if(!atc)try{
    const {createAtc}=await importModule("atc.mjs"),sound={get ctx(){return audio?.ctx;},bus:name=>audio.bus(name),unlock:()=>audio?.unlock()};
    atc=createAtc({audio:sound,onSubtitle:showSubtitle,onEnd:()=>{qs("subtitle").hidden=true;listRadio();}});
    listRadio();
  }catch(error){
    missing||=error;console.warn("塔台示範無法使用",error);
    qs("atcList").textContent="塔台示範沒有載入成功，可按畫面上方的「重試」。";
  }
  soundBusy=false;
  if(missing)progress.fail("sound",missing,startAudio);else if(!progress.get("sound")?.note)progress.done("sound",note);
}
function showSubtitle(line){
  if(!line){qs("subtitle").hidden=true;return;}
  qs("subtitleWho").textContent=line.label||line.speaker||"示範";
  qs("subtitleWho").dataset.who=line.role||"system";
  qs("subtitleZh").textContent=line.zh||"";qs("subtitleEn").textContent=line.en||"";
  qs("subtitle").hidden=false;
}
// Weather-bound broadcasts are only offered when they agree with the view outside.
function listRadio(playing=atc?.playing){
  if(!atc)return;
  const list=qs("atcList");list.textContent="";
  for(const scenario of atc.scenarios){
    if(scenario.weather&&scenario.weather!==settings.weather&&playing!==scenario.id)continue;
    const button=document.createElement("button"),words=document.createElement("span"),note=document.createElement("em"),tail=document.createElement("small"),active=playing===scenario.id;
    button.type="button";words.textContent=scenario.title;note.textContent=scenario.description;words.append(note);
    tail.textContent=active?"停止":"播放";button.append(words,tail);button.classList.toggle("is-playing",active);
    button.addEventListener("click",()=>{
      if(active){atc.stop();qs("subtitle").hidden=true;listRadio(null);}
      else{atc.start(scenario.id);listRadio(scenario.id);}
    });
    list.append(button);
  }
}
async function begin(){
  if(busy)return;busy=true;
  for(let again=false;;again=true)try{await openCockpit();break;}
  catch(error){
    viewer?.dispose();viewer=null;
    // Files that are not the ones listed: the site was probably updated while this page was open or loading. The lists
    // are read afresh from now on, which usually is all it takes. If not, only a new page gets the new program as well.
    if(error.damaged){if(!again)continue;codeBroken=true;}
    if(progress.get("code").state==="loading")progress.fail("code",error);
    loading.state("error",error.message+(error.damaged?"。網站可能剛更新，請按下方按鈕取得新版本。":"。請確認網路後重試，已收到的部分不必重新下載。")+"沒有 3D 畫面時，「系統」面板仍可操作。");
    refresh();break;
  }
  busy=false;
}
async function openCockpit(){
  if(viewer){viewer.dispose();viewer=null;}
  progress.clear();progress.start("code",{total:1});loading.state("loading","正在連線");
  await fetchCode({fresh:freshCode,onProgress:(received,total)=>progress.start("code",{total,received})});
  let createViewer;
  // The files are there, so a failure now is lasting: this page would only ever see the same failure again.
  try{({createViewer}=await import("./viewer.mjs"));}catch(error){codeBroken=true;throw new Error("3D 程式無法啟動（"+error.message+"）");}
  progress.done("code");
  viewer=createViewer({canvas:qs("world"),getState:()=>state,act,notify:toast,loadState:loading.state,progress,getView:()=>selectedView,settings,onFrame:showStats});
  viewer.setInsets?.(sheet.insets());viewer.setHaptics?.(settings.haptic);
  viewer.setTier?.(settings.tier);viewer.setTime?.(settings.time);viewer.setWeather?.(settings.weather);
  await viewer.load();
  refresh();toast("點座艙裡的按鈕就能操作");
}
/** After a failed import only a new page helps. It goes on by itself with the same aircraft, view, time and weather. */
function retry(){
  if(!codeBroken){void begin();return;}
  keepForReload({state,view:selectedView,time:settings.time,weather:settings.weather});location.reload();
}
function start(){
  started=true;qs("manualModal").hidden=true;qs("simulator").inert=false;
  qs("enterButton").textContent="返回駕駛艙";
  void begin();void startAudio();
}
function showStats(s){
  if(settings.fps&&Number.isFinite(s.fps))setText(qs("fpsReadout"),Math.round(s.fps)+" FPS");
  if(sheet.current==="settings")setText(qs("diagnostics"),"繪製 "+s.drawCalls+" 次，三角形 "+s.triangles+"，貼圖 "+s.textures+"，幾何 "+s.geometries+(s.scale?"，解析度倍率 "+s.scale.toFixed(2):"")+(s.tier?"，畫質 "+s.tier:""));
}
async function benchmark(){
  const button=qs("benchButton"),result=qs("benchResult");
  if(!viewer?.runBenchmark){result.textContent="請先載入 3D 駕駛艙。";return;}
  button.disabled=true;result.textContent="測試中，請不要碰觸畫面…";
  try{
    const r=await viewer.runBenchmark(20);
    result.textContent=benchmarkVerdict(r)+"\n平均 "+r.avgFps.toFixed(1)+" FPS，最慢 1% 為 "+r.p1Fps.toFixed(1)+" FPS，掉幀 "+r.droppedPct.toFixed(1)+"%"
      +"\n畫質 "+r.tier+"，解析度 "+r.width+"×"+r.height+"，最低倍率 "+r.minScale.toFixed(2)+"\n"+r.gpu;
  }catch(error){result.textContent="測試中斷："+error.message;}
  finally{button.disabled=false;}
}
function openGate(id,focus){qs(id).hidden=false;qs("simulator").inert=true;qs(focus).focus({preventScroll:true});}
function closeGate(id,focus){qs(id).hidden=true;qs("simulator").inert=false;qs(focus).focus({preventScroll:true});}
qs("enterButton").addEventListener("click",()=>{
  if(started){closeGate("manualModal","manualButton");return;}
  start();
});
qs("manualButton").addEventListener("click",()=>openGate("manualModal","enterButton"));
qs("aboutButton").addEventListener("click",()=>openGate("aboutModal","closeAbout"));
qs("closeAbout").addEventListener("click",()=>closeGate("aboutModal","aboutButton"));
qs("retryButton").addEventListener("click",retry);
qs("systemsButton").addEventListener("click",()=>{sheet.open("systems");refresh();});
qs("resetButton").addEventListener("click",()=>{change(()=>{state=initialState();});toast("已重設為冷艙");});
qs("coachToggle").addEventListener("click",()=>{settings.coach=!settings.coach;saveSettings(settings);refresh();});
qs("coach").addEventListener("click",()=>{
  const step=nextStep(state);if(!step)return;
  setView(step.view);sheet.open("systems");
  sheet.selectTab(step.id.startsWith("IR")?"irs":step.id.startsWith("APU")?"apu":"elec");refresh();
});
for(const c of controls)c.button.addEventListener("click",()=>act(c.id));
document.querySelectorAll("[data-adjust]").forEach(b=>bindStepper(b,()=>adjust(b.dataset.adjust,Number(b.dataset.delta))));
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{setView(b.dataset.view);sheet.close();}));
document.querySelectorAll("[data-sheet],#sheetClose").forEach(b=>b.addEventListener("click",refresh));
document.querySelectorAll("[data-time]").forEach(b=>b.addEventListener("click",()=>setTime(b.dataset.time==="now"?Math.round(taipeiHours(new Date())*4)/4%24:Number(b.dataset.time))));
qs("timeRange").addEventListener("input",e=>setTime(Number(e.target.value),{save:false}));
qs("timeRange").addEventListener("change",()=>saveSettings(settings));
document.querySelectorAll("[data-weather]").forEach(b=>b.addEventListener("click",()=>setWeather(b.dataset.weather)));
document.querySelectorAll("[data-tier]").forEach(b=>b.addEventListener("click",()=>setTier(b.dataset.tier)));
document.querySelectorAll("[data-volume]").forEach(input=>{
  const bus=input.dataset.volume;input.value=String(settings.volume[bus]);
  input.addEventListener("input",()=>{settings.volume[bus]=Number(input.value);audio?.setVolume(bus,settings.volume[bus]);});
  input.addEventListener("change",()=>saveSettings(settings));
});
qs("fpsToggle").checked=settings.fps;qs("fpsReadout").hidden=!settings.fps;
qs("fpsToggle").addEventListener("change",e=>{settings.fps=e.target.checked;qs("fpsReadout").hidden=!settings.fps;viewer?.invalidate?.();saveSettings(settings);});
qs("lookGrabToggle").checked=settings.lookGrab;
qs("lookGrabToggle").addEventListener("change",e=>{settings.lookGrab=e.target.checked;viewer?.setLookGrab?.(settings.lookGrab);saveSettings(settings);});
qs("hapticToggle").checked=settings.haptic;
qs("hapticToggle").addEventListener("change",e=>{settings.haptic=e.target.checked;viewer?.setHaptics?.(settings.haptic);saveSettings(settings);});
qs("benchButton").addEventListener("click",()=>void benchmark());
const clean=on=>{qs("simulator").classList.toggle("is-clean",on);qs("showButton").hidden=!on;if(on)sheet.close();};
qs("hideButton").addEventListener("click",()=>clean(true));
qs("showButton").addEventListener("click",()=>clean(false));
if(!document.documentElement.requestFullscreen)qs("fullscreenButton").hidden=true;
qs("fullscreenButton").addEventListener("click",()=>{
  const done=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen({navigationUI:"hide"});
  done.catch(()=>toast("瀏覽器不允許全螢幕"));
});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape")return;
  if(!qs("aboutModal").hidden)qs("closeAbout").click();else sheet.close();
});
let lastTick=performance.now();
setInterval(()=>{
  const now=performance.now(),elapsed=(now-lastTick)/1000;lastTick=now;
  let finished=false;
  if(state.apuStarting||apuSpoolingDown(state))change(()=>{finished=advance(state,elapsed);});
  else if(state.apuAvailable)viewer?.updateDisplays(); // lets the APU page time out after AVAIL
  if(finished)toast(state.last);
},250);
const kept=takeKept();
if(kept){
  state={...state,...kept.state};selectedView=kept.view;settings.time=kept.time;settings.weather=kept.weather;
  freshCode=true; // what the browser kept of the program could not be used
}
setTime(settings.time,{save:false});markChoice("weather",settings.weather);markChoice("tier",settings.tier);markChoice("view",selectedView);
if(kept)start();
else{qs("simulator").inert=true;qs("manualTitle").focus({preventScroll:true});}
refresh();
window.pageStarted(); // see index.html
