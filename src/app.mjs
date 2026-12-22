// SPDX-License-Identifier: GPL-2.0-only
// Start-up and wiring. Interface parts live in ui.mjs, rendering in viewer.mjs, aircraft state in sim.mjs.
import {initialState,operate,adjustFcu,advance,readouts,hasAc,apuSpoolingDown,CONTROL_LABELS} from "./sim.mjs";
import {legend,stateText,nextStep,clockText,taipeiHours,benchmarkVerdict} from "./guide.mjs";
import {qs,toast,createSheet,bindStepper,markChoice,loadSettings,saveSettings} from "./ui.mjs";
const settings=loadSettings();
let state=initialState(),viewer=null,audio=null,atc=null,started=false,loading=false,selectedView="captain";
const controls=[...document.querySelectorAll("[data-control]")].map(button=>({
  button,id:button.dataset.control,light:button.querySelector("i"),text:button.querySelector("small")
}));
const sheet=createSheet({onChange:(_name,insets)=>viewer?.setInsets?.(insets)});
// Loading is a durable state. UI interactions must never overwrite it.
function loadState(phase,message,progress){
  const el=qs("loadStatus"),failed=phase==="error";
  el.dataset.phase=phase;
  qs("loadTitle").textContent=failed?"3D 駕駛艙沒有載入成功":"正在準備駕駛艙";
  qs("loadMessage").textContent=message;
  if(Number.isFinite(progress))qs("loadBar").style.transform="scaleX("+Math.min(1,Math.max(0,progress))+")";
  qs("retryButton").hidden=!failed;
}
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

async function startAudio(){
  if(!audio)try{
    const {createAudio}=await import("./audio.mjs");
    audio=createAudio({baseUrl:new URL("./public/audio/",document.baseURI).href});
    for(const [bus,volume] of Object.entries(settings.volume))audio.setVolume(bus,volume);
    await audio.unlock();
    audio.setWeather?.(settings.weather);audio.setTime?.(settings.time);audio.sync(state,initialState());
  }catch(error){
    audio=null;console.warn("音效無法使用",error);
    toast("這個瀏覽器無法播放聲音，其他功能不受影響。");
  }
  // Subtitles work without sound, so the radio demo does not depend on the step above.
  if(!atc)try{
    const {createAtc}=await import("./atc.mjs");
    atc=createAtc({audio,onSubtitle:showSubtitle,onEnd:()=>{qs("subtitle").hidden=true;listRadio();}});
    listRadio();
  }catch(error){console.warn("塔台示範無法使用",error);qs("atcList").textContent="塔台示範載入失敗，請重新整理頁面。";}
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
  if(loading)return;loading=true;
  try{
    loadState("loading","正在初始化 3D 引擎",0);
    if(viewer){viewer.dispose();viewer=null;}
    const {createViewer}=await import("./viewer.mjs");
    viewer=createViewer({canvas:qs("world"),getState:()=>state,act,notify:toast,loadState,getView:()=>selectedView,settings,onFrame:showStats});
    viewer.setInsets?.(sheet.insets());viewer.setHaptics?.(settings.haptic);
    viewer.setTier?.(settings.tier);viewer.setTime?.(settings.time);viewer.setWeather?.(settings.weather);
    await viewer.load();
    refresh();toast("點座艙裡的按鈕就能操作");
  }catch(error){
    if(viewer){viewer.dispose();viewer=null;}
    loadState("error","請確認網路後重試。沒有 3D 畫面時，「系統」面板仍可操作。（"+error.message+"）");
    refresh();
  }finally{loading=false;}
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
  started=true;qs("manualModal").hidden=true;qs("simulator").inert=false;
  qs("enterButton").textContent="返回駕駛艙";
  void startAudio();void begin();
});
qs("manualButton").addEventListener("click",()=>openGate("manualModal","enterButton"));
qs("aboutButton").addEventListener("click",()=>openGate("aboutModal","closeAbout"));
qs("closeAbout").addEventListener("click",()=>closeGate("aboutModal","aboutButton"));
qs("retryButton").addEventListener("click",()=>void begin());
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
setTime(settings.time,{save:false});markChoice("weather",settings.weather);markChoice("tier",settings.tier);markChoice("view",selectedView);
qs("simulator").inert=true;
qs("manualTitle").focus({preventScroll:true});
refresh();
