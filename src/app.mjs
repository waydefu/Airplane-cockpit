// SPDX-License-Identifier: GPL-2.0-only
// Start-up and wiring. Interface parts live in ui.mjs, rendering in viewer.mjs, aircraft state in sim.mjs.
import {initialState,operate,selectPosition,adjustFcu,turnControl,advance,needsTick,readouts,hasAc,requestService,operateDoor,operateTablet} from "./sim.mjs";
import {controlById,ENCODER_BY_TARGET} from "./controls.mjs";
import {buildControlPanel,refreshControlPanel} from "./control-panel.mjs";
import {buildGroundPanel,refreshGroundPanel} from "./ground-panel.mjs";
import {createGripPanel} from "./grip-panel.mjs";
import {doorStatus} from "./ground-panel-logic.mjs";
import {nextStep,clockText,taipeiHours,benchmarkVerdict} from "./guide.mjs";
import {qs,toast,createSheet,bindStepper,buildViewMap,showViewsOf,markChoice,loadSettings,saveSettings,keepForReload,takeKept} from "./ui.mjs";
import {views} from "./views.mjs";
import {outsideViews} from "./views-outside.mjs";
import {positionsOf,roomOf,withinRoom} from "./grip-logic.mjs";
import {createProgress} from "./progress-logic.mjs";
import {createLoading} from "./loading.mjs";
import {downloads,DownloadError,PRIORITY} from "./download.mjs";
import {importCode} from "./code.mjs";
import {watchGraphics} from "./graphics-watch.mjs";
import {createSubtitle} from "./subtitle.mjs";
import {createKeeper} from "./state-save.mjs";
import {openSave,packSave} from "./state-save-logic.mjs";
import {offerResume,endOffer} from "./start-screen.mjs";
import {runningProcedures} from "./procedures-logic.mjs";
import {createAwake} from "./awake.mjs";
import {createLayers,elementLayer} from "./layers.mjs";
const settings=loadSettings();
let state=initialState(),viewer=null,audio=null,atc=null,chatter=null,started=false,busy=false,soundBusy=false,soundTrouble=null,chatterBusy=false,guiding=false; // guiding: a step of the guide is waiting for the user
let cockpitGone=false; // the GPU lost it while it was being built
// Without a 3D view nobody else hears that it can be built again.
const graphics=watchGraphics(qs("world"),{onBack:()=>{if(started&&!viewer&&!busy&&!codeBroken)void begin();}});
let codeBroken=false,freshCode=false; // an import failed for good, only a new page helps; what the browser kept of the program is no use
let place="inside",seat="captain",outsideView="outFrontLeft"; // where the camera is, and the last view of each place
// The outside view that the user asked for and has not left. It outlives everything on the way there: a download, a lost
// graphics context, a 3D view that is built again and a new page. Choosing an inside view or a failure for good ends it.
let wish=null,asked=0;
let part=null,guideDone=false; // the outside part on show; the guide has been completed
const panelButtons=buildControlPanel(qs("systemTabs"),qs("systemPanels"));
const groundButtons=buildGroundPanel(qs("serviceList"),qs("doorList"));
buildViewMap(qs("viewMap"),views);buildViewMap(qs("outsideMap"),outsideViews);
const subtitle=createSubtitle({onStop:()=>atc?.stop()});
const progress=createProgress(),loading=createLoading({progress,downloads,onApply:retry});
const sheet=createSheet({onChange:(name,insets)=>{if(name)viewer?.select(null);viewer?.setInsets?.(insets);loading.render();}});
// The control selected in the 3D cockpit: the bar and the finger on the control do the same.
const grip=createGripPanel({slot:qs("gripSlot"),onTurn:turnSelected,onPosition:(id,index)=>choose(id,index,grip.say),onClose:()=>viewer?.select(null),onBack:()=>viewer?.goBack()});
const uncover=()=>viewer?.keepClear(grip.box());
const onGrip={turn:turnSelected,tag:grip.tag,closer:grip.offerBack,resized:uncover,select(id){grip.show(id,state);uncover();}};
function setText(el,text){if(el.textContent!==text)el.textContent=text;}
function lamp(id,live,busy){const c=qs(id).classList;c.toggle("is-live",!!live);c.toggle("is-busy",!!busy);}
function refresh(){
  const r=readouts(state),step=settings.coach&&!guideDone?nextStep(state):null;
  if(settings.coach&&!guideDone&&!step){guideDone=true;toast("逐步引導完成。可以到機外看看，或重設為冷艙再走一次");}
  guiding=!!step;
  setText(qs("powerReadout"),r.power);setText(qs("apuReadout"),r.apu);setText(qs("irsReadout"),r.ir.replace("（示意）",""));setText(qs("enginesReadout"),r.engines);
  setText(qs("speedReadout"),r.speed);setText(qs("headingReadout"),r.heading);setText(qs("altitudeReadout"),r.altitude);
  lamp("lampPower",hasAc(state));lamp("lampApu",state.apuAvailable,state.apuStarting);lamp("lampIrs",/NAV/.test(r.ir),/ATT/.test(r.ir));const idle=r.engines.includes("慢車");lamp("lampEngines",idle,!idle&&r.engines!=="OFF");
  refreshControlPanel(panelButtons,state,step&&!step.waiting?step.id:null,step?.position);
  refreshGroundPanel(groundButtons,state,step&&!step.waiting?step.service:null);
  refreshPart();grip.refresh(state);
  qs("coach").hidden=!started||!step||sheet.current!==null||!qs("partCard").hidden;qs("coach").disabled=!!step?.waiting;
  if(step){setText(qs("coachCount"),(step.index+1)+"/"+step.total);setText(qs("coachText"),step.text);}
  setText(qs("coachToggle"),settings.coach?"關閉逐步引導":"顯示逐步引導");
  setText(qs("panelHint"),hasAc(state)?"按鍵沒有亮燈代表正常或自動，這是 A320 的暗座艙設計。":"目前沒有交流電，螢幕、慣性系統與 FCU 無法使用。");
  viewer?.updateDisplays();
}
/** The card about the outside part that was tapped; a door can be opened and closed from there. */
function refreshPart(){
  qs("partCard").hidden=!part||place!=="outside"||sheet.current!==null;
  if(!part)return;
  const door=part.door&&doorStatus(state,part.door);
  setText(qs("partName"),part.name);setText(qs("partText"),part.text+(door?"目前"+door.text+"。":""));
  qs("partAction").hidden=!door;if(door)setText(qs("partAction"),door.action);
}
function showPart(next){part=next;refresh();}
// What a later visit goes on with. Until the cockpit is open, or the user does something, a resumed aircraft stands still.
const flight=()=>({state,guideDone,seat,outside:wish}),keeper=createKeeper({read:flight}),VIEW_NAMES={inside:Object.keys(views),outside:Object.keys(outsideViews)};
let waiting=false;
function goOnWith(saved){state=saved.state;guideDone=saved.guideDone;seat=saved.seat||seat;wish=saved.outside;markChoice("view",seat);makeRoom();waiting=true;keeper.changed();}
// Every state change goes through here so sound, 3D feedback and the panel never disagree.
function change(run,byItself=false){
  if(!byItself)waiting=false;
  const before=structuredClone(state),message=run();
  keeper.changed(byItself);
  audio?.sync(state,before);refresh();
  return message;
}
function move(name,dir,run,tell=message=>toast((controlById(name)?.label||name)+"："+message)){
  audio?.press?.(name);viewer?.press?.(name,dir);
  tell(change(run));
}
const act=(name,dir=1)=>move(name,dir,()=>operate(state,name,dir));
/** Sets a control with several positions straight to one of them. */
function choose(name,index,tell){
  const now=positionsOf(controlById(name)).position(state);
  if(index!==now)move(name,Math.sign(index-now),()=>selectPosition(state,name,index),tell);
}
function turnSelected(name,steps){
  if(withinRoom(steps,roomOf(controlById(name).grip,state)))move(name,Math.sign(steps),()=>turnControl(state,name,steps),grip.say);
  else grip.say("已經到底");
}
/** One level up or down, as far as the end stop. */
const turn=(name,step)=>{const {position,positions}=controlById(name),to=position(state)+step;if(positions[to])choose(name,to);};
function adjust(target,delta){
  const {id}=ENCODER_BY_TARGET[target];
  audio?.press?.(id);viewer?.press?.(id,Math.sign(delta));
  toast("FCU："+change(()=>adjustFcu(state,target,delta)));
}
const inform=run=>toast(change(run));
/**
 * Shows where something is done: a control in its view and panel, the ground panel, or just a view. On an upright phone
 * the view may be too narrow for the control: the head turns to it once the panel is there and says how much is free.
 */
function guideTo({id,view,service}){
  if(service)sheet.open("ground");
  else{void setView(view||controlById(id).views[0]);if(id){sheet.open("systems");sheet.selectTab(controlById(id).group);viewer?.bringIn(id);}}
  refresh();
}
/** A tablet in the cockpit was touched, see viewer-screens.mjs. */
function useTablet({touch,go,title}){if(go){guideTo(go);toast("平板："+title);}else inform(()=>operateTablet(state,touch));}
/** In a view that is there for reading, the interface makes room: styles.css .is-reading. */
function makeRoom(){qs("simulator").classList.toggle("is-reading",place==="inside"&&!!views[seat].across);}
/** Goes to a view of either place. The first outside view has to load its model; until then the present view stays. */
async function setView(id){
  const outside=id in outsideViews;
  showPart(null);
  if(outside&&(!viewer||busy)){toast("3D 駕駛艙載入後才能看機外");return;}
  const turn=++asked;wish=outside?id:null;if(!outside)seat=id;
  makeRoom();
  markChoice("view",id);
  try{await viewer?.setView(id);}
  catch(error){ // the small status tells what is missing and offers to try again
    console.warn("機外視角無法使用",error);if(turn!==asked)return;
    markChoice("view",place==="outside"?outsideView:seat);
    if(!codeBroken&&error.name!=="AbortError")wish=null; // else the new 3D view or the new page goes there
  }
}
/** view: the outside view that has been reached. */
function placeChanged(next,view){
  if(view){outsideView=view;markChoice("view",view);}
  if(next===place)return;
  place=next;makeRoom();audio?.setPlace(next);showViewsOf(next);showPart(null);
  setText(qs("placeButton"),next==="outside"?"回座艙":"看機外");
}
function setTime(hours,{save=true}={}){
  settings.time=hours;qs("timeRange").value=String(hours);qs("timeReadout").textContent=clockText(hours);
  viewer?.setTime?.(hours);audio?.setTime?.(hours);if(save)saveSettings(settings);
}
function setWeather(id){settings.weather=id;markChoice("weather",id);viewer?.setWeather?.(id);audio?.setWeather?.(id);listRadio();saveSettings(settings);}
function setTier(id){settings.tier=id;markChoice("tier",id);viewer?.setTier?.(id);saveSettings(settings);}

/** Sound and the radio demo. The retry button calls it again for what could not be fetched. */
async function startAudio(){
  if(soundBusy)return;soundBusy=true;soundTrouble=null;
  if(progress.get("sound"))progress.start("sound");
  let note="";
  if(audio)await audio.retry();
  else try{
    const {createAudio}=await importCode("sound",{fresh:freshCode});
    audio=createAudio({baseUrl:new URL("./public/audio/",document.baseURI).href,
      fetchBytes:(url,options)=>downloads.fetchBytes(url,{...options,priority:PRIORITY.scenery}),onFailures:()=>tellSound()});
    for(const [bus,volume] of Object.entries(settings.volume))audio.setVolume(bus,volume);
    await audio.unlock();
    audio.setWeather?.(settings.weather);audio.setTime?.(settings.time);audio.setPlace(place);audio.sync(state,initialState());
  }catch(error){
    audio=null;console.warn("音效無法使用",error);
    if(error instanceof DownloadError)soundTrouble=error;
    else{note="無法啟動（"+error.message+"）";toast("這個瀏覽器無法播放聲音，其他功能不受影響。");}
  }
  // Subtitles work without sound, so the radio demo does not depend on the step above; sound may also arrive later.
  if(!atc)try{
    const {createAtc}=await importCode("radio",{fresh:freshCode});
    atc=createAtc({audio:{get ctx(){return audio?.ctx;},bus:name=>audio.bus(name),unlock:()=>audio?.unlock()},
      fetch:async(url,{signal})=>new Response(await downloads.fetchBytes(url,{signal,priority:PRIORITY.asked})),
      onSubtitle:subtitle.show,onWaiting:subtitle.wait,onEnd:()=>{subtitle.hide();listRadio();}});
    listRadio();
  }catch(error){
    soundTrouble||=error;console.warn("塔台示範無法使用",error);
    qs("atcList").textContent="塔台示範沒有載入成功，可按畫面上方的「重試」。";
  }
  soundBusy=false;tellSound(note);
}
/** A missing program part counts first, then the recordings that did not come. */
function tellSound(note=""){
  if(soundBusy)return;
  const failed=[...audio?.failures.values()||[]],error=soundTrouble||failed[0]&&new Error(failed.length+" 個聲音沒有載入成功。"+failed[0].message);
  if(error)progress.fail("sound",error,startAudio);else progress.done("sound",note||progress.get("sound")?.note);
}
/** Random radio exchanges and announcements: last of all, once the cockpit and everything else has arrived. */
async function startChatter(){
  if(chatter||chatterBusy)return;chatterBusy=true;
  try{
    const {createChatter}=await importCode("chatter",{fresh:freshCode});
    chatter=createChatter({holder:qs("chatterPanel"),settings,save:()=>saveSettings(settings),player:atc.player,getAudio:()=>audio,notify:toast,
      getFacts:()=>({state,inside:place==="inside",bare:!qs("showButton").hidden,loading:!viewer||busy||progress.loading.length>0,guideStep:guiding})});
    progress.done("chatter");chatterBusy=false;
  }catch(error){console.warn("隨機對話無法使用",error);progress.fail("chatter",error,()=>{chatterBusy=false;void startChatter();});}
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
      if(active)atc.stop();
      else{atc.start(scenario.id);listRadio(scenario.id);}
    });
    list.append(button);
  }
}
async function begin(){
  if(busy)return;busy=true;
  for(let again=false;;again=true)try{await openCockpit();break;}
  catch(error){
    closeViewer();codeBroken||=!!error.needsNewPage;
    // Files that are not the ones listed: the site was probably updated while this page was open or loading. The lists
    // are read afresh from now on, which usually is all it takes. If not, only a new page gets the new program as well.
    if(error.damaged){if(!again)continue;codeBroken=true;}
    if(progress.get("code").state==="loading")progress.fail("code",error);
    if(graphics.lost&&!codeBroken){loading.state("error","GPU 渲染中斷。恢復後會自動重建座艙；也可以重新載入，飛機狀態會保留");refresh();break;}
    loading.state("error",(error.needsNewPage?"3D ":"")+error.message+(error.damaged?"。網站可能剛更新，請按下方按鈕取得新版本。":"。請確認網路後重試，已收到的部分不必重新下載。")+"沒有 3D 畫面時，「系統」面板仍可操作。");
    refresh();break;
  }
  busy=false;
  if(cockpitGone){cockpitGone=false;void begin();return;}
  waiting=false;
  goOn();
}
/** The graphics context is back. gone: nothing is left of the 3D view, so it is built again from the browser store. */
function contextBack(gone){
  if(!gone)goOn();
  else if(busy)cockpitGone=true;
  else void begin();
}
/** To the outside view that something came in the way of. */
function goOn(){if(viewer&&wish)void setView(wish);}
function closeViewer(){if(viewer){viewer.dispose();viewer=null;placeChanged("inside");grip.show(null);grip.offerBack(null);}}
async function openCockpit(){
  closeViewer();
  progress.clear();progress.start("code",{total:1});loading.state("loading","正在連線");
  const {createViewer}=await importCode("cockpit",{fresh:freshCode,onProgress:(received,total)=>progress.start("code",{total,received})});
  progress.done("code");
  if(graphics.lost)throw new Error("GPU 渲染中斷");
  viewer=createViewer({canvas:qs("world"),getState:()=>state,act,notify:toast,loadState:loading.state,progress,importOutside,getView:()=>seat,settings,
    onFrame:showStats,onPlace:placeChanged,onPart:showPart,onScreen:useTablet,onGrip,askView:id=>void setView(id),onRestored:contextBack});
  viewer.setInsets?.(sheet.insets());viewer.setHaptics?.(settings.haptic);
  viewer.setTier?.(settings.tier);viewer.setTime?.(settings.time);viewer.setWeather?.(settings.weather);
  await viewer.load();
  if(!settings.marksSeen){settings.marksSeen=true;saveSettings(settings);}
  refresh();toast("點座艙裡的按鈕就能操作");
}
async function importOutside(){
  try{return await importCode("outside",{fresh:freshCode});}
  catch(error){codeBroken||=!!error.needsNewPage;throw error;}
}
/** After a failed import, or when the graphics context does not return, only a new page helps. It goes on by itself with the same aircraft, view, time and weather. */
function retry(){
  if(!codeBroken&&!graphics.lost){void begin();return;}
  keepForReload(packSave(flight(),Date.now()));location.reload();
}
function start(){
  started=true;endOffer();qs("manualModal").hidden=true;qs("simulator").inert=false;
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
    result.textContent=(r.place==="outside"?"機外：":"機內：")+benchmarkVerdict(r)+"\n平均 "+r.avgFps.toFixed(1)+" FPS，最慢 1% 為 "+r.p1Fps.toFixed(1)+" FPS，掉幀 "+r.droppedPct.toFixed(1)+"%"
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
qs("resetButton").addEventListener("click",()=>{guideDone=false;change(()=>{state=initialState();});toast("已重設為冷艙");});
qs("coachToggle").addEventListener("click",()=>{settings.coach=!settings.coach;guideDone=false;saveSettings(settings);refresh();});
qs("coach").addEventListener("click",()=>{
  const step=nextStep(state);if(!step||step.waiting)return;
  guideTo(step);
  document.querySelector(".is-next")?.scrollIntoView({block:"nearest"});
});
for(const {kind,id,button} of groundButtons)button.addEventListener("click",()=>inform(()=>kind==="service"?requestService(state,id):operateDoor(state,id)));
qs("partAction").addEventListener("click",()=>inform(()=>operateDoor(state,part.door)));
qs("placeButton").addEventListener("click",()=>void setView(place==="outside"?seat:outsideView));
document.querySelectorAll("[data-place]").forEach(b=>b.addEventListener("click",()=>showViewsOf(b.dataset.place)));
for(const {id,index,step,button} of panelButtons)button.addEventListener("click",()=>step?turn(id,step):index===undefined?act(id):choose(id,index));
document.querySelectorAll("[data-adjust]").forEach(b=>bindStepper(b,()=>adjust(b.dataset.adjust,Number(b.dataset.delta))));
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{sheet.close();void setView(b.dataset.view);refresh();}));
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
qs("resetButton").addEventListener("click",()=>keeper.clear()); // after the listener that resets
const awake=createAwake({isOn:()=>settings.awake,inCockpit:()=>started,isBusy:()=>runningProcedures(state).length>0});
qs("awakeRow").hidden=!awake.supported;qs("awakeToggle").checked=settings.awake;
qs("awakeToggle").addEventListener("change",e=>{settings.awake=e.target.checked;saveSettings(settings);});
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
  if(!qs("aboutModal").hidden)qs("closeAbout").click();
  else if(sheet.current)sheet.close();else viewer?.select(null);
});
// "Back" on a phone closes the topmost of these; only then does it leave the page.
const layers=createLayers({inCockpit:()=>started,onHint(){keeper.write();toast("再返回一次就會離開網頁"+(keeper.kept?"，進度已存在這個瀏覽器":""));},layers:[
  elementLayer(qs("aboutModal"),qs("closeAbout")),elementLayer(qs("manualModal"),qs("enterButton"),()=>started),
  elementLayer(document.querySelector(".grip-bar"),document.querySelector(".grip-close")), // the selected control
  elementLayer(qs("sidePanel"),qs("sheetClose")),
  elementLayer(document.querySelector(".grip-back"),document.querySelector(".grip-back")), // the picture came closer to a control
  elementLayer(qs("showButton"),qs("showButton")), // the hidden interface
  {isOpen:()=>!qs("partCard").hidden,close:()=>showPart(null)}]});
let lastTick=performance.now();
setInterval(()=>{
  const now=performance.now(),elapsed=(now-lastTick)/1000;lastTick=now;
  let finished=false;
  awake.tick();layers.sync();
  if(!waiting&&needsTick(state))change(()=>{finished=advance(state,elapsed);},true);
  else if(state.apuAvailable)viewer?.updateDisplays(); // lets the APU page time out after AVAIL
  if(finished)toast(state.last);
  if(chatter)chatter.tick(elapsed);
  else if(atc&&!chatterBusy&&!busy&&viewer&&!progress.loading.length)void startChatter();
},250);
document.addEventListener("visibilitychange",()=>{if(document.hidden)atc?.stop();});
const back=openSave(takeKept(),VIEW_NAMES);
if(back){goOnWith(back);freshCode=true;}
setTime(settings.time,{save:false});markChoice("weather",settings.weather);markChoice("tier",settings.tier);markChoice("view",seat);showViewsOf(place);makeRoom();
if(back)start();
else{
  offerResume(keeper.last(VIEW_NAMES),{coach:settings.coach,onResume(saved){goOnWith(saved);start();refresh();}});
  qs("simulator").inert=true;qs("manualTitle").focus({preventScroll:true});
}
refresh();
window.pageStarted(); // see index.html
