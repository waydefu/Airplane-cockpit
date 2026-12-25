// SPDX-License-Identifier: GPL-2.0-only
// Start-up and wiring. Interface parts live in ui.mjs, rendering in viewer.mjs, aircraft state in sim.mjs.
import {initialState,operate,selectPosition,adjustFcu,turnControl,readouts,hasAc,requestService,operateDoor,changeLoad,operateTablet} from "./sim.mjs";
import {createTimeControl} from "./time-control.mjs";
import {setWeather as setDepartureWeather} from "./departure-logic.mjs";
import {controlById,ENCODER_BY_TARGET} from "./controls.mjs";
import {buildControlPanel,refreshControlPanel} from "./control-panel.mjs";
import {bindRange,bindSlides,showRange} from "./panel-slide.mjs";
import {createCoach} from "./coach.mjs";
import {answerOf,isHere,tabOf} from "./coach-logic.mjs";
import {createGuideMark} from "./guide-mark.mjs";
import {buildGroundPanel,refreshGroundPanel} from "./ground-panel.mjs";
import {createGripPanel} from "./grip-panel.mjs";
import {doorStatus} from "./ground-panel-logic.mjs";
import {nextStep,stepList,closingText,clockText,isDark,hourOf} from "./guide.mjs";
import {qs,toast,createSheet,bindCopies,bindStepper,buildViewMap,showViewsOf,markChoice,loadSettings,saveSettings,keepForReload,takeKept} from "./ui.mjs";
import {views} from "./views.mjs";
import {outsideViews} from "./views-outside.mjs";
import {positionsOf,roomOf,withinRoom} from "./grip-logic.mjs";
import {createProgress} from "./progress-logic.mjs";
import {createLoading} from "./loading.mjs";
import {downloads} from "./download.mjs";
import {importCode} from "./code.mjs";
import {watchGraphics} from "./graphics-watch.mjs";
import {createSubtitle} from "./subtitle.mjs";
import {createSounds} from "./sounds.mjs";
import {createKeeper} from "./state-save.mjs";
import {openSave,packSave} from "./state-save-logic.mjs";
import {offerResume,endOffer} from "./start-screen.mjs";
import {runningProcedures} from "./procedures-logic.mjs";
import {bindBenchmark} from "./bench-panel.mjs";
import {createAwake} from "./awake.mjs";
import {createLayers,elementLayer} from "./layers.mjs";
import {DEPART} from "./depart-switch-logic.mjs";
import {createDeparture} from "./departure.mjs";
import {createToolsRest} from "./tools-rest.mjs";
import {createLookAway} from "./look-away.mjs";
const settings=loadSettings();
let state=initialState(),viewer=null,started=false,busy=false,due=null; // due: the step of the guide, as nextStep() has it
let cockpitGone=false; // the GPU lost it while it was being built
// Without a 3D view nobody else hears that it can be built again.
const graphics=watchGraphics(qs("world"),{onBack:()=>{if(started&&!viewer&&!busy&&!codeBroken)void begin();}});
let codeBroken=false,freshCode=false; // an import failed for good, only a new page helps; what the browser kept of the program is no use
let place="inside",seat="captain",outsideView="outFrontLeft"; // where the camera is, and the last view of each place
// The outside view that the user asked for and has not left. It outlives everything on the way there: a download, a lost
// graphics context, a 3D view that is built again and a new page. Choosing an inside view or a failure for good ends it.
let wish=null,asked=0;
let part=null,guideDone=false,endSeen=false,goesOn=false; // goesOn: they were, to go on with the departure; the outside part on show; the guide has been completed, and its last words were put away
let pressed=null,listFrom=null; // the control or service touched last, for the tick of the guide; where the list of steps was opened from
// The control selected in the 3D cockpit; the page of the panel that is open; and whether the guide opened the one of the
// ground crew for somebody who works in the 3D cockpit.
let selected=null,opened=null,lent=false;const HELLO="點座艙裡的按鈕就能操作";let greeting=HELLO; // or what the user has to hear about a save
const {entries:panelButtons,slides}=buildControlPanel(qs("systemTabs"),qs("systemPanels"));
qs("systemTabs").append(qs("guideTab"));qs("systemPanels").append(qs("panelHint")); // after the systems
const groundButtons=buildGroundPanel(qs("serviceList"),qs("doorList"));
buildViewMap(qs("viewMap"),views);buildViewMap(qs("outsideMap"),outsideViews);
const subtitle=createSubtitle({onStop:()=>sounds.stopSpeech()});
const progress=createProgress(),loading=createLoading({progress,downloads,onApply:retry,
  onStatus(){if(mark.isDisplaced())frame();}}); // the line about downloads takes room above the control that the guide points to
const sounds=createSounds({settings,progress,subtitle,getState:()=>state,getPlace:()=>place,isFresh:()=>freshCode,
  getFacts:()=>({state,inside:place==="inside",bare:!qs("showButton").hidden,loading:!viewer||busy||progress.loading.length>0,guideStep:!!due})});
/** Two controls or a panel and the bar do not fit into the picture of a phone. */
const isSmall=matchMedia("(max-aspect-ratio:1/1),(max-height:520px)");
// The control selected in the 3D cockpit: the bar and the finger on the control do the same.
const grip=createGripPanel({slot:qs("gripSlot"),onTurn:turnSelected,onPosition:(id,index)=>choose(id,index,grip.say),onClose:()=>viewer?.select(null),onBack:()=>away.back()||viewer?.goBack()});
const away=createLookAway({now:()=>place==="outside"?outsideView:seat,go(id){sheet.close();return setView(id,{isLook:true});},say:toast,offer:on=>grip.offerBack(on?{x:0,y:0}:null)});
const mark=createGuideMark({deck:qs("simulator"),canvas:qs("world"),getState:()=>state,getPose:()=>viewer?.goal,getSelected:()=>selected,isBusy:()=>!!viewer?.inHand,onResized:step=>void showMarked(step)});
const sheet=createSheet({onChange:sheetChanged,isWhole:()=>settings.toolsRest&&isSmall.matches});
const timeControl=createTimeControl({getState:()=>state,isSpeaking:()=>sounds.speaking,isOutside:()=>place==="outside",onPassed:timePassed,onChange:refresh,
  onSize(){if(timeControl.isOpen&&isSmall.matches){if(sheet.current)sheet.close();tools.check();}frame();},onNext:()=>coach.open(),onLook:away.look,onReady:()=>sounds.announce()});
const departure=createDeparture({time:timeControl,getState:()=>state,importPart,change,notify:toast,onReady:()=>refresh(),
  lead:{show:id=>guideTo({id}),now:()=>({view:place==="outside"?outsideView:seat,panel:sheet.current&&sheet.current+"/"+sheet.at.tab}),go:id=>void setView(id),close:()=>sheet.close(),clear:uncover},getViewer:()=>viewer,
  bar:{after:qs("coach"),deck:qs("simulator"),onSize:frame},developer:{replaceState:next=>change(()=>newState(next)),getWeather:()=>settings.weather,holder:qs("simulator")}});
const coach=createCoach({folded:settings.coachFolded,onGo:goToStep,onList:toggleSteps,onOpen:()=>tools.wake(),onNext(jump){refresh();if(jump)goToStep();else bringNext();},onEnd:endGuide,onFold(on){settings.coachFolded=on;saveSettings(settings);}});
/** A panel has been opened or closed, shows another page, or has another height; the phone may have been turned. */
function sheetChanged(name){
  if(name&&name!==opened){if(name!=="more")viewer?.select(null);if(isSmall.matches)timeControl.close();} // one layer at a time; what is behind 更多 may be about the selected control
  opened=name;if(!isListOpen())listFrom=null;if(name!=="ground")lent=false;
  tools.check();refresh();frame();loading.render();
}
const tools=createToolsRest({onChange(){refresh();frame();},mayRest:()=>settings.toolsRest&&isSmall.matches&&started&&!!viewer&&!busy&&!sheet.current&&!timeControl.isOpen&&!qs("simulator").matches(".is-clean,.is-reading")});
/** Centres the 3D view in what the interface leaves free, and keeps the control that the guide points to in it. */
function frame(){viewer?.setInsets(mark.frame(sheet.insets()));}
/** Turns the head until the selected control, or else the one that the departure asks for, lies beside the bar, the strip of the guide and the panel. */
function uncover(id){if(selected||id&&place==="inside")viewer?.keepClear([grip.box(),coach.box()||departure.box(),timeControl.box()],sheet.cover(),selected||id);}
const onGrip={turn:turnSelected,tag:grip.tag,closer:grip.offerBack,resized(){grip.resized();uncover();},
  select(id){selected=id;timeControl.close();if(id&&sheet.current&&isSmall.matches)sheet.close();grip.show(id,state);uncover();mark.settle();},
  // The picture has moved. By hand, the ring of the guide goes; otherwise it is put where its control is now.
  moved(how){if(how==="hand")mark.hide();else if(how==="view")frame();else mark.settle();}};
function setText(el,text){if(el.textContent!==text)el.textContent=text;}
function lamp(id,live,busy){const c=qs(id).classList;c.toggle("is-live",!!live);c.toggle("is-busy",!!busy);}
function refresh(){
  const r=readouts(state),guides=settings.coach&&!departure.away;due=guides&&!guideDone?nextStep(state,due?.index):null;let step=due;
  if(guides&&!due)guideDone=true;
  if(started&&guides)step=coach.update(due,{now:sheet.at,pressed,end:!endSeen,coming:goesOn&&endSeen&&departure.late,state,goesOn:closingText(state)});else coach.clear();
  setText(qs("powerReadout"),r.power);setText(qs("apuReadout"),r.apu);setText(qs("irsReadout"),r.ir.replace("（示意）",""));setText(qs("enginesReadout"),r.engines);
  setText(qs("speedReadout"),r.speed);setText(qs("headingReadout"),r.heading);setText(qs("altitudeReadout"),r.altitude);
  lamp("lampPower",hasAc(state));lamp("lampApu",state.apuAvailable,state.apuStarting);lamp("lampIrs",/NAV/.test(r.ir),/ATT|校準/.test(r.ir));const running=/慢車|N1/.test(r.engines);lamp("lampEngines",running,!running&&r.engines!=="OFF");
  if(started)departure.update(guideOn());const next=step?!step.waiting&&step:departure.wanted;refreshControlPanel(panelButtons,state,next?.id||null,next?.position);showSteps();
  refreshGroundPanel(groundButtons,state,step&&!step.waiting?step.service:null);if(step?.moved&&!step.waiting)bringNext(step);
  refreshPart();grip.refresh(state);
  timeControl.update(coach.wait);
  pressed=null;mark.follow(step);timeControl.giveWay(at=>place==="inside"&&!!due&&mark.isUnder(due,at));
  setText(qs("coachToggle"),guideOn()?"關閉逐步引導":"顯示逐步引導");
  setText(qs("panelHint"),hasAc(state)?"按鍵沒有亮燈代表正常或自動，這是 A320 的暗座艙設計。":"目前沒有交流電，螢幕與 FCU 無法使用。");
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
const flight=()=>({state,guideDone,endSeen,seat,outside:wish}),keeper=createKeeper({read:flight,...DEPART&&{storage:null}}),VIEW_NAMES={inside:Object.keys(views),outside:Object.keys(outsideViews)};
/** Another aircraft, or the first one. */
function newState(next){state=next;timeControl.jumped();setDepartureWeather(state.departure,settings.weather);}
function goOnWith(saved){newState(saved.state);greeting=saved.said||HELLO;({guideDone,endSeen}=saved);seat=saved.seat||seat;wish=saved.outside;markChoice("view",seat);makeRoom();timeControl.hold(true);keeper.changed();}
// What the user does goes through here, what happens by itself through timePassed(): so sound, 3D feedback and the panel never disagree.
function change(run){
  timeControl.hold(false);timeControl.stopWaiting();
  const before=structuredClone(state),message=run();
  keeper.changed();
  sounds.audio?.sync(state,before);refresh();
  return message;
}
/** changed: something has changed by itself. said: what the user has to hear of it, or "". */
function timePassed({changed,said}){
  if(changed){keeper.changed(true);sounds.passed(state,timeControl.factor);refresh();}
  else if(state.apuAvailable)viewer?.updateDisplays(); // lets the APU page time out after AVAIL
  if(said)toast(said);
}
function move(name,dir,run,tell=message=>toast(answerOf(controlById(name)?.label||name,message))){
  const held=departure.held(name);if(held){tell(held);return;}
  pressed=name;sounds.audio?.press?.(name);viewer?.press?.(name,dir);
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
  const {id}=ENCODER_BY_TARGET[target],held=departure.held(id);if(held){toast("FCU："+held);return;}
  sounds.audio?.press?.(id);viewer?.press?.(id,Math.sign(delta));
  toast("FCU："+change(()=>adjustFcu(state,target,delta)));
}
const inform=run=>toast(change(run));
/**
 * Shows where a row of a tablet is done: a control in its view and panel, the ground panel, or just a view. On an upright
 * phone the view may be too narrow for the control: the head turns to it once the panel is there and says how much is free.
 */
function guideTo({id,view,service}){
  if(service){sheet.open("ground");sheet.selectPart("services");}
  else{
    void setView(view||controlById(id).views[0]);
    if(id){
      sheet.open("systems");sheet.selectTab(tabOf({id}));sheet.bring(document.querySelector(`[data-control="${id}"]`));
      viewer?.bringIn(id,mark.freePart());
    }
  }
  refresh();
}
/** A tablet in the cockpit was touched, see viewer-screens.mjs. */
function useTablet({touch,go,title}){if(go){guideTo(go);toast("平板："+title);}else inform(()=>operateTablet(state,touch));}
/** In a view that is there for reading, the interface makes room: styles.css .is-reading. */
function makeRoom(){qs("simulator").classList.toggle("is-reading",place==="inside"&&!!views[seat].across);}
// ---- the guide ----
/** Shows where the present step is done, from wherever the user is: in the open panel and in the 3D view. */
function goToStep(){
  const step=due;if(!step||step.waiting)return;
  if(step.service){const inPicture=sheet.current===null&&!!viewer;sheet.open("ground");sheet.selectPart("services");lent||=inPicture;}
  else{
    if(lent&&viewer)sheet.close(); // back to the 3D cockpit, where the user was
    if(sheet.current!==null||!viewer||busy){sheet.open("systems");sheet.selectTab(tabOf(step));}
    if(viewer)void showMarked(step);
  }
  refresh();bringNext(step);
}
/**
 * Shows a control in the 3D view, upright and in the middle, with a ring around it. As after coming closer to a finger,
 * 退回, "back" and two quick taps lead to the usual picture of the view.
 */
async function showMarked(step){
  const turn=asked,closer=await mark.closer(step);
  if(turn!==asked)return; // another view was chosen meanwhile
  await setView(step.view,{closer});
  if(place!=="inside"||asked!==turn+1)return;
  mark.show(step);frame();
  if(closer)grip.offerBack(mark.spot()); // not over the control
}
/** Scrolls the open page to the highlighted control, if this step is done there. */
function bringNext(step=due){const target=step&&isHere(step,sheet.at)&&document.querySelector(".is-next");if(target)sheet.bring(target);}
const guideOn=()=>settings.coach&&!(guideDone&&endSeen);
/** Begins again, from what the aircraft needs now. */
function restartGuide(){guideDone=endSeen=goesOn=false;coach.clear();mark.hide();}
/** After the last step the bar of the departure has the place of the strip; on: the user goes on with it at once. */
function endGuide(on){endSeen=true;goesOn=on;keeper.changed();if(on)sheet.close();refresh();frame();}
const isListOpen=()=>sheet.current==="systems"&&sheet.at.tab==="guide";
/** The list of all steps, and back to where the user was. */
function toggleSteps(){
  const {page,tab}=sheet.at;
  if(!isListOpen()){sheet.open("systems");sheet.selectTab("guide");listFrom={page,tab};return;}
  const from=listFrom||{page:null};
  if(from.tab&&from.tab!=="guide")sheet.selectTab(from.tab);
  if(from.page)sheet.open(from.page);else sheet.close();
}
function showSteps(){
  const list=qs("stepList");if(!list.offsetParent)return;
  stepList(state,due?.index).forEach(({text,done,now},i)=>{
    const line=list.children[i]||list.appendChild(document.createElement("li"));
    setText(line,text);line.classList.toggle("is-done",done);line.classList.toggle("is-now",now);
    line.setAttribute("aria-label",text+(done?"，已完成":now?"，現在這一步":""));
  });
}
/**
 * Goes to a view of either place. The first outside view has to load its model; until then the present view stays.
 * closer: the pose {p, t, f} of the same inside view closer to something, see guide-mark.mjs.
 */
async function setView(id,{closer=null,isLook=false}={}){
  const outside=id in outsideViews;if(!isLook)away.forget();
  showPart(null);mark.hide();frame();
  if(outside&&(!viewer||busy)){toast("3D 駕駛艙載入後才能看機外");return;}
  const turn=++asked;wish=outside?id:null;if(!outside)seat=id;
  makeRoom();
  markChoice("view",id);
  try{await viewer?.setView(id,{closer});}
  catch(error){ // the small status tells what is missing and offers to try again
    console.warn("機外視角無法使用",error);if(turn!==asked)return;
    markChoice("view",place==="outside"?outsideView:seat);
    if(!codeBroken&&error.name!=="AbortError")wish=null; // else the new 3D view or the new page goes there
  }
}
/** view: the outside view that has been reached. */
function placeChanged(next,view){
  if(view){outsideView=view;markChoice("view",view);}
  if(next===place){sounds.audio?.setEar(viewer?.eye,true);return;}
  place=next;mark.hide();makeRoom();sounds.audio?.setPlace(next,viewer?.eye);showViewsOf(next);showPart(null);
  setText(qs("placeText"),next==="outside"?"回座艙":"看機外");
}
function setTime(hours,{save=true}={}){
  settings.time=hours;qs("timeRange").value=String(hours);showRange(qs("timeRange"));qs("simulator").dataset.light=isDark(hours)?"night":"day";qs("timeReadout").textContent=clockText(hours);
  viewer?.setTime?.(hours);sounds.audio?.setTime?.(hours);if(save)saveSettings(settings);
}
function setWeather(id){settings.weather=id;setDepartureWeather(state.departure,id);markChoice("weather",id);viewer?.setWeather?.(id);sounds.setWeather(id);saveSettings(settings);}
function setTier(id){settings.tier=id;markChoice("tier",id);viewer?.setTier?.(id);saveSettings(settings);}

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
  timeControl.hold(false);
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
function closeViewer(){mark.hide();if(viewer){viewer.dispose();viewer=null;selected=null;placeChanged("inside");grip.show(null);grip.offerBack(null);}}
async function openCockpit(){
  closeViewer();
  progress.clear();progress.start("code",{total:1});loading.state("loading","正在連線");
  const {createViewer}=await importCode("cockpit",{fresh:freshCode,onProgress:(received,total)=>progress.start("code",{total,received})});
  progress.done("code");
  if(graphics.lost)throw new Error("GPU 渲染中斷");
  await departure.open();
  viewer=createViewer({canvas:qs("world"),getState:()=>state,act,notify:toast,loadState:loading.state,progress,importOutside:()=>importPart("outside"),getView:()=>seat,settings,
    onFrame:showStats,onPlace:placeChanged,onPart:showPart,onScreen:useTablet,onGrip,askView:id=>void setView(id),onRestored:contextBack,runner:timeControl.runner});
  frame();viewer.setHaptics?.(settings.haptic);
  viewer.setTier?.(settings.tier);viewer.setTime?.(settings.time);viewer.setWeather?.(settings.weather);
  await viewer.load();
  if(!settings.marksSeen){settings.marksSeen=true;saveSettings(settings);}
  refresh();toast(greeting);greeting=HELLO;
}
async function importPart(name){
  try{return await importCode(name,{fresh:freshCode});}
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
  refresh();void begin();void sounds.start();
}
function showStats(s){
  if(settings.fps&&Number.isFinite(s.fps))setText(qs("fpsReadout"),Math.round(s.fps)+" FPS");
  if(sheet.current==="settings")setText(qs("diagnostics"),"繪製 "+s.drawCalls+" 次，三角形 "+s.triangles+"，貼圖 "+s.textures+"，幾何 "+s.geometries+(s.scale?"，解析度倍率 "+s.scale.toFixed(2):"")+(s.tier?"，畫質 "+s.tier:""));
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
qs("systemsButton").addEventListener("click",()=>sheet.open("systems"));
qs("resetButton").addEventListener("click",()=>{restartGuide();change(()=>newState(initialState()));toast("已重設為冷艙");});
qs("coachToggle").addEventListener("click",()=>{settings.coach=!guideOn();restartGuide();saveSettings(settings);refresh();frame();});
for(const {kind,id,step,button} of groundButtons)button.addEventListener("click",()=>{pressed=id;inform(()=>departure.standRefusal()||({service:requestService,door:operateDoor,load:changeLoad})[kind](state,id,step));});
qs("partClose").addEventListener("click",()=>showPart(null));qs("partAction").addEventListener("click",()=>inform(()=>departure.standRefusal()||operateDoor(state,part.door)));
qs("placeButton").addEventListener("click",()=>void setView(place==="outside"?seat:outsideView));
document.querySelectorAll("[data-place]").forEach(b=>b.addEventListener("click",()=>showViewsOf(b.dataset.place)));
for(const {id,index,step,button} of panelButtons)button.addEventListener("click",()=>step?turn(id,step):index===undefined?act(id):choose(id,index));
bindSlides(slides,{getAt:id=>controlById(id).position?.(state)??0,onPosition:choose,
  onSteps:(id,steps)=>{const {target,step}=controlById(id);adjust(target,step*steps);}});
document.querySelectorAll("input[type=range]").forEach(bindRange); // before the listeners below
document.querySelectorAll("[data-adjust]").forEach(b=>bindStepper(b,()=>adjust(b.dataset.adjust,Number(b.dataset.delta))));
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{sheet.close();void setView(b.dataset.view);frame();refresh();}));
document.querySelectorAll("[data-time]").forEach(b=>b.addEventListener("click",()=>{setTime(hourOf(b.dataset.time));if(b.dataset.with)setWeather(b.dataset.with);})); // some skies need an hour and a weather
qs("timeRange").addEventListener("input",e=>setTime(Number(e.target.value),{save:false}));
qs("timeRange").addEventListener("change",()=>saveSettings(settings));
document.querySelectorAll("[data-weather]").forEach(b=>b.addEventListener("click",()=>setWeather(b.dataset.weather)));
document.querySelectorAll("[data-tier]").forEach(b=>b.addEventListener("click",()=>setTier(b.dataset.tier)));
document.querySelectorAll("[data-volume]").forEach(input=>{
  const bus=input.dataset.volume;input.value=String(settings.volume[bus]);showRange(input);
  input.addEventListener("input",()=>{settings.volume[bus]=Number(input.value);sounds.audio?.setVolume(bus,settings.volume[bus]);});
  input.addEventListener("change",()=>saveSettings(settings));
});
const bindToggle=(id,key,apply=()=>{})=>{qs(id).checked=settings[key];qs(id).addEventListener("change",e=>{settings[key]=e.target.checked;apply(settings[key]);saveSettings(settings);});};
qs("fpsReadout").hidden=!settings.fps;bindToggle("fpsToggle","fps",on=>{qs("fpsReadout").hidden=!on;viewer?.invalidate?.();});
bindToggle("lookGrabToggle","lookGrab",on=>viewer?.setLookGrab?.(on));bindToggle("hapticToggle","haptic",on=>viewer?.setHaptics?.(on));
qs("resetButton").addEventListener("click",()=>keeper.clear()); // after the listener that resets
const awake=createAwake({isOn:()=>settings.awake,inCockpit:()=>started,isBusy:()=>runningProcedures(state).length>0});
qs("awakeRow").hidden=!awake.supported;bindToggle("awakeToggle","awake");bindToggle("toolsRestToggle","toolsRest");bindToggle("placeStaysToggle","placeStays");
bindBenchmark(()=>viewer);
const clean=on=>{qs("simulator").classList.toggle("is-clean",on);qs("showButton").hidden=!on;if(on){sheet.close();timeControl.close();}tools.check();};
for(const [id,on] of [["hideButton",true],["showButton",false]])qs(id).addEventListener("click",()=>clean(on));
if(!document.documentElement.requestFullscreen)qs("fullscreenButton").hidden=true;bindCopies();
qs("fullscreenButton").addEventListener("click",()=>{
  const done=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen({navigationUI:"hide"});
  done.catch(()=>toast("瀏覽器不允許全螢幕"));
});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape")return;
  if(!qs("aboutModal").hidden)qs("closeAbout").click();
  else if(timeControl.isOpen)timeControl.close();
  else if(sheet.current)sheet.close();else viewer?.select(null);
});
// "Back" on a phone closes the topmost of these; only then does it leave the page.
const layers=createLayers({inCockpit:()=>started,onHint(){keeper.write();toast("再返回一次就會離開網頁"+(keeper.kept?"，進度已存在這個瀏覽器":""));},layers:[
  elementLayer(qs("aboutModal"),qs("closeAbout")),elementLayer(qs("manualModal"),qs("enterButton"),()=>started),
  {isOpen:()=>timeControl.isOpen,close:timeControl.close},{isOpen:()=>qs("departMore")?.hidden===false,close:()=>document.querySelector(".depart-dots").click()}, // the choice of speeds; what the bar of the departure has folded away
  elementLayer(document.querySelector(".grip-bar"),document.querySelector(".grip-close")), // the selected control
  {isOpen:()=>isListOpen()&&!!listFrom?.page,close:toggleSteps}, // the list of steps, opened over a page of the panel
  elementLayer(qs("sidePanel"),qs("sheetClose")),
  elementLayer(document.querySelector(".grip-back"),document.querySelector(".grip-back")), // the picture came closer to a control
  elementLayer(qs("showButton"),qs("showButton")), // the hidden interface; the card of a part
  {isOpen:()=>!qs("partCard").hidden,close:()=>showPart(null)}]});
let lastTick=performance.now();
setInterval(()=>{
  const now=performance.now(),elapsed=(now-lastTick)/1000;lastTick=now;
  awake.tick();layers.sync();timeControl.tick(now);
  sounds.audio?.setEar(viewer?.eye);
  sounds.tick(elapsed,!busy&&viewer&&!progress.loading.length,timeControl.factor>1);
},250);
document.addEventListener("visibilitychange",()=>{if(document.hidden){sounds.stopSpeech();timeControl.stopWaiting();}});
newState(state);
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
