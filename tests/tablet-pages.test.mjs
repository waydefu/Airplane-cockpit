// SPDX-License-Identifier: GPL-2.0-only
// The pages 航班 and 天氣 of the tablets, and pages that turn with the phase of the flight: from the real state only, once for
// each phase, and never against the user.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {initialState,operate,operateDoor,operateTablet,requestService,selectPosition,settle,advance,adjustFcu} from "../src/sim.mjs";
import {KNOT,REPORTED,WIND} from "../src/air-logic.mjs";
import {SCENARIOS,ROLES} from "../src/atc.mjs";
import {STAGES,WEATHER,setWeather} from "../src/departure-logic.mjs";
import {hasAc} from "../src/electrical-logic.mjs";
import {controlById} from "../src/controls.mjs";
import {packSave,restoreState} from "../src/state-save-logic.mjs";
import {WEATHERS} from "../src/environment-logic.mjs";
import {flightData} from "../src/flight-data-logic.mjs";
import {FLIGHT,FUEL_PLAN,PASSENGER_WITH_BAGS,PEOPLE,plannedFuel,plannedTimes} from "../src/flight-plan-logic.mjs";
import {engineRunning} from "../src/engine-logic.mjs";
import {totalFuel} from "../src/fuel-logic.mjs";
import {nextStep} from "../src/guide.mjs";
import {NEED_TEXT,STAGE_TEXT} from "../src/departure-texts.mjs";
import {CLOUD_WIND,PRESETS,ceiling} from "../src/sky-logic.mjs";
import {MARKS,paintMark} from "../src/tablet-marks-logic.mjs";
import {PAGES,paintTabletView,tabletView,touchTabletView} from "../src/tablet-logic.mjs";
import {NO_DATA} from "../src/tablet-kit-logic.mjs";
import {PHASES,PHASE_OF_STAGE,phaseOf} from "../src/tablet-phase-logic.mjs";
import {shortly} from "../src/tablet-flight-logic.mjs";
import {MASS_WITHOUT_FUEL} from "../src/takeoff-speeds-logic.mjs";
import {KINDS,reportedVisibility,runwayWind,weatherReport} from "../src/weather-logic.mjs";
import {align,clearToStart,follow,onGroundPower,press,run,startEngines,withApuBleed,withBothEngines,withEngine2} from "./aircraft-kit.mjs";

const scene={timeText:"06:30",localText:"14:30"},IDS=Object.keys(PRESETS);
const awake=s=>{s.scene=scene;operateTablet(s,{wake:true});return s;};
const show=(s,page,part=0)=>{operateTablet(s,{page,title:page});operateTablet(s,{part,title:"part"});return tabletView(s).rows;};
const values=(s,page,part)=>Object.fromEntries(show(s,page,part).map(r=>[r.label,r.value]));
const shown=s=>[s.tablet.phase,s.tablet.page,s.tablet.part];
const wide=t=>[...t].reduce((n,ch)=>n+(ch.charCodeAt(0)>0x2e80?1:.56),0);

// ---- phases
test("every phase leads to a page and a part that exist, and none to a page that is not built",()=>{
  for(const [id,{page,part,title}] of Object.entries(PHASES)){
    const there=PAGES.find(p=>p.id===page);assert.ok(there,id+" wants the page "+page);assert.ok(there.parts[part],id);assert.ok(title);
  }
  const titleOf=id=>{const {page,part}=PHASES[id];return PAGES.find(p=>p.id===page).parts[part];};
  assert.deepEqual(["power","service","running","shutdown"].map(titleOf),["供電與慣性","車輛與人員","啟動引擎之後","停妥之後"]);
  assert.deepEqual(PAGES.map(p=>p.title).filter(t=>/機場圖|航路|降落/.test(t)),[],"steps 2 and 3 of issue #66");
  assert.deepEqual(Object.keys(PHASE_OF_STAGE).sort(),STAGES.map(s=>s.id).filter(id=>id!=="parked").sort(),"every stage of the way out");
  for(const id of Object.values(PHASE_OF_STAGE))assert.ok(PHASES[id]);
});
test("from cold to both engines and back the right page opens by itself",()=>{
  const s=awake(initialState());assert.deepEqual(shown(s),["cold","flight",0]);
  press(s,"BatteryBtn1","BatteryBtn2");assert.equal(s.tablet.phase,"cold","batteries alone");
  press(s,"ExtPwrBtn");assert.deepEqual(shown(s),["power","checklist",0]);
  requestService(s,"fuelling");assert.deepEqual(shown(s),["service","ground",3]);
  run(s,620);assert.deepEqual(shown(s),["power","checklist",0],"the truck has left");
  press(s,"APUMasterBtn","APUStartBtn");run(s,67);press(s,"APUBleedBtn");assert.equal(s.tablet.phase,"power");
  clearToStart(s);assert.deepEqual(shown(s),["start","departure",0]);
  press(s,"BeaconLtSwtch","eng_mode","Rcutoff");run(s,60);assert.equal(s.tablet.phase,"start","one engine is not both");
  press(s,"Lcutoff");run(s,60);assert.deepEqual(shown(s),["running","checklist",2]);
  operate(s,"Rcutoff");assert.deepEqual(shown(s),["shutdown","checklist",3]);operate(s,"Lcutoff");run(s,90);
  assert.equal(s.tablet.phase,"shutdown","dark, with the beacon still on");press(s,"BeaconLtSwtch");assert.equal(s.tablet.phase,"shutdown");
  requestService(s,"stairs");assert.deepEqual(shown(s),["service","ground",3]);
});
test("a second start after a shutdown is a start, and an engine that fails is no shutdown",()=>{
  const s=awake(withBothEngines());assert.equal(s.tablet.phase,"running");
  s.engines[0].phase="stopping";settle(s);assert.equal(s.tablet.phase,"running","its master is still on");
  const again=awake(withBothEngines());press(again,"Lcutoff","Rcutoff");run(again,90);assert.equal(again.tablet.phase,"shutdown");
  requestService(again,"clearance");assert.equal(again.tablet.phase,"start");
});
test("a selected target never makes a phase",()=>{
  const s=awake(onGroundPower());adjustFcu(s,"altitude",4000);adjustFcu(s,"speed",20);selectPosition(s,"FlapsLever",1);assert.equal(s.tablet.phase,"power");
  // Switches without what they ask for: the master is on, but nothing turns.
  const cold=awake(initialState());press(cold,"APUMasterBtn","eng_mode","BeaconLtSwtch");assert.equal(cold.tablet.phase,"cold");
  press(cold,"BatteryBtn1","BatteryBtn2","ExtPwrBtn");assert.equal(cold.tablet.phase,"start","with power they count");
});
test("a dot on the open tab leads back when only the part was turned",()=>{
  const s=awake(onGroundPower()),dots=()=>tabletView(s).tabs.filter(t=>t.now).map(t=>t.id);assert.deepEqual(dots(),[],"nothing was chosen");
  operateTablet(s,{part:2,of:"checklist",title:""});assert.deepEqual([s.tablet.chosen,dots()],[true,["checklist"]]);
  const trace=[];const c=new Proxy({},{get:(t,k)=>k in t?t[k]:(...a)=>{if(k==="arc")trace.push(a);},set:(t,k,v)=>{t[k]=v;return true;}});
  paintTabletView(c,tabletView(s),1024);assert.ok(trace.length,"the dot is painted");
  operateTablet(s,{page:"checklist",title:""});assert.deepEqual([shown(s),s.tablet.chosen,dots()],[["power","checklist",0],false,[]]);
});
test("arrows work on whatever the glass shows, also when the wanted page is switched off",()=>{
  for(const gone of ["ground","flight","checklist"]){
    const pages=PAGES.filter(p=>p.id!==gone),s=awake(onGroundPower());operateTablet(s,{page:gone,title:""});
    const view=()=>tabletView(s,pages),press=x=>operateTablet(s,touchTabletView(view(),x/1024,166/768)),first=pages[0];
    assert.equal(view().tabs[0].current,true);press(960);assert.deepEqual([view().tabs[0].current,view().part],[true,1],gone);assert.equal(s.tablet.page,first.id);
    press(64);assert.equal(view().part,0);
  }
});
test("the way out is known from its stage",()=>{
  for(const [stage,phase] of Object.entries(PHASE_OF_STAGE)){const s=initialState();s.departure.stage=stage;assert.equal(phaseOf(s,"start"),phase);}
});
test("the page turns once: what the user does afterwards in the same phase stays",()=>{
  const s=awake(onGroundPower());show(s,"weather",1);for(let i=0;i<40;i++)advance(s,.25);assert.deepEqual(shown(s),["power","weather",1]);
});
test("a page that the user has chosen is not taken away by any phase",()=>{
  const s=awake(initialState());operateTablet(s,{page:"weather",title:""});
  press(s,"BatteryBtn1","BatteryBtn2","ExtPwrBtn");requestService(s,"stairs");run(s,30);assert.deepEqual(shown(s),["service","weather",0]);
  assert.deepEqual(tabletView(s).tabs.filter(t=>t.now).map(t=>t.id),["ground"],"a dot shows where the phase would lead");
  const part=awake(onGroundPower());operateTablet(part,{part:1,title:""});requestService(part,"stairs");assert.deepEqual(shown(part),["service","checklist",1],"a turned part is a choice too");
});
test("it follows again from the page with the dot, or after it was closed",()=>{
  const s=awake(onGroundPower());operateTablet(s,{page:"about",title:""});operateTablet(s,{page:"checklist",title:""});
  requestService(s,"stairs");assert.deepEqual(shown(s),["service","ground",3]);
  operateTablet(s,{page:"about",title:""});operateTablet(s,{sleep:true});operateTablet(s,{wake:true});assert.deepEqual(shown(s),["service","ground",3]);
  operateTablet(s,{sleep:true});requestService(s,"stairs");run(s,60);assert.equal(s.tablet.phase,"power");operateTablet(s,{wake:true});assert.deepEqual(shown(s),["power","checklist",0],"also what changed while it was dark");
});
test("nothing has happened to a cold aircraft: its tablet is as at the start",()=>{
  const s=initialState(),before=structuredClone(s.tablet);settle(s);assert.deepEqual(s.tablet,before);
});

// ---- 航班
test("the flight is invented, and says so; the plan is called a plan",()=>{
  const s=awake(initialState()),one=values(s,"flight",0),two=values(s,"flight",1);
  assert.equal(one["班號"],FLIGHT.callsign+"（虛構）");assert.ok(ROLES.pilot.label.includes(FLIGHT.callsign),"one call sign for tablet and radio");
  assert.equal(one["航線"],"松山 RCSS → 台東 RCFN");assert.equal(one["機型"],"A320neo");assert.match(tabletView(s).note,/虛構.*計畫值.*示意/);
  for(const label of Object.keys({...one,...two}))if(!["班號","航線","機型","下一件事","機上燃油"].includes(label))assert.match(label,/^計畫/);
});
test("people and fuel of the plan fit what the simulation carries",()=>{
  assert.ok(Math.abs(PEOPLE.passengers*PASSENGER_WITH_BAGS-(MASS_WITHOUT_FUEL-44300))<100,"13.7 t of load");
  assert.equal(plannedFuel,Object.values(FUEL_PLAN).reduce((a,b)=>a+b));assert.ok(plannedFuel<=totalFuel(initialState()));
});
test("the fuel on board is what is in the tanks now",()=>{
  const s=awake(onGroundPower()),row=()=>show(s,"flight",1).find(r=>r.label==="機上燃油");
  assert.deepEqual([row().value,row().tone,row().share],["6.0 公噸，足夠","green",1]);
  s.fuel.kg=[1400,0,1400];assert.deepEqual([row().value,row().tone,row().go],["2.8 公噸，還差 1.7 公噸","amber",{service:true}]);assert.ok(row().share>.6&&row().share<.64);
  s.fuel.kg=[2249,0,2250];assert.equal(row().value,"4.5 公噸，還差 0.1 公噸","never short of 0.0");
  requestService(s,"fuelling");run(s,200);assert.ok(parseFloat(row().value)>4.9,"rises while the truck pumps");
});
test("planned times are those of the next flight, and nothing without a clock",()=>{
  assert.deepEqual(plannedTimes("14:30"),{offBlock:"15:30",takeoff:"15:40",arrival:"16:30"});assert.equal(plannedTimes("14:45").offBlock,"15:30");
  assert.deepEqual(plannedTimes("23:30"),{offBlock:"00:30",takeoff:"00:40",arrival:"01:30"});
  for(const bad of [undefined,"","--:--","9:30"])assert.equal(plannedTimes(bad),null);
  const s=awake(initialState());delete s.scene;assert.equal(values(s,"flight",1)["計畫後推"],NO_DATA);
});
test("the next thing is that of the guide, all the way, short enough and without a countdown",()=>{
  const s=awake(initialState()),texts=[];let steps=0;
  for(let i=0;i<4000;i++){
    const row=show(s,"flight",0).find(r=>r.label==="下一件事"),step=nextStep(s);
    assert.ok(wide(row.label)*40+wide(row.value)*36<1024-26-74-72,row.value);assert.doesNotMatch(row.value,/undefined|%|（|）/);
    if(texts.at(-1)!==row.value)texts.push(row.value);
    if(!step)break;
    if(step.waiting){assert.match(row.value,/^等待：/);assert.equal(row.go,undefined);run(s,1);}
    else{assert.deepEqual(row.go,step.service?{service:true}:{id:step.id});assert.equal(row.tone,"act");follow(s,step);steps++;}
  }
  assert.ok(steps>=20);for(const want of ["接通 1 號電池","等待：旅客上機與裝載","請地勤確認引擎周圍淨空"])assert.ok(texts.includes(want),want+" in "+texts);
  assert.ok(texts.length<40,"painted "+texts.length+" times");
  assert.equal(values(s,"flight",0)["下一件事"],"可以開始後推示範");
});
test("after the engines were shut down the next thing comes from the checklist for that",()=>{
  const s=awake(withBothEngines());press(s,"BeaconLtSwtch","Lcutoff","Rcutoff");const next=()=>show(s,"flight",0).at(-1);
  assert.deepEqual([next().value,next().go],["等待：引擎停轉",undefined],"both masters are off: nothing to press");
  assert.deepEqual(show(s,"checklist",3).slice(1,3).map(r=>[r.value,!!r.go]),[["仍在轉動",false],["開",true]]);
  press(s,"BeaconLtSwtch");assert.equal(show(s,"checklist",3)[2].go,undefined,"off already: a tap would lead to switching it on");press(s,"BeaconLtSwtch");
  run(s,90);assert.equal(next().value,"停妥之後：防撞燈");press(s,"BeaconLtSwtch");for(let i=0;i<9&&next().go;i++)operate(s,next().go.id);
  run(s,40);assert.equal(next().value,"「停妥之後」已完成");
});
test("with one engine master still on it names that one",()=>{
  const s=awake(withBothEngines());press(s,"Lcutoff");assert.deepEqual([show(s,"flight",0).at(-1).value,show(s,"flight",0).at(-1).go],["停妥之後：引擎 1、2",{id:"Rcutoff"}]);
});
/** Follows the guide to its end, or until `stop` says so. each(step) looks on before anything is done. */
function guided(s,each=()=>{},stop=()=>false){
  for(let i=0;i<4000;i++){const step=nextStep(s);each(step);if(!step||stop())return s;if(step.waiting)run(s,1);else follow(s,step);}
  assert.fail("the guide does not end");
}
/** Does what 下一件事 leads to after a flight, by pressing the control it links to. Returns what it said. */
function putAway(s){
  const said=[],now=()=>show(s,"flight",0).at(-1);
  for(let i=0;i<400&&!s.tablet.rest.done;i++){
    const {value,go}=now();if(said.at(-1)!==value)said.push(value);assert.ok(wide(value)<=19,value);
    if(!go)run(s,1);else if(go.service)requestService(s,"power");else{assert.ok(controlById(go.id),go.id+" is no control");follow(s,{id:go.id,position:go.id==="FlapsLever"?0:undefined});}
  }
  assert.ok(s.tablet.rest.done,"never finished: "+said);return said;
}
test("from the real end of the guide the flaps come in, and the tablet says what they lack",()=>{
  const s=awake(startEngines(guided(initialState())));assert.equal(s.flapLever,1);run(s,200);press(s,"Lcutoff","Rcutoff");
  const said=putAway(s);
  assert.deepEqual(said,["等待：引擎停轉","停妥之後：防撞燈","停妥之後：燃油泵","停妥之後：襟翼","停妥之後：襟翼沒液壓，請地勤接電源","等待：接上外部電源線","停妥之後：襟翼沒液壓，打開 EXT PWR","停妥之後：襟翼沒液壓，打開 ELEC 黃","等待：液壓建立中","等待：襟翼收回中"]);
  assert.equal(s.slats+s.flaps+s.flapLever,0);assert.equal(show(s,"flight",0).at(-1).value,"「停妥之後」已完成");assert.equal(s.tablet.phase,"shutdown");
});
test("the way to pressure when a line, a tie or the PTU is missing",()=>{
  const s=awake(startEngines(guided(initialState())));run(s,200);press(s,"Lcutoff","Rcutoff");run(s,90);selectPosition(s,"FlapsLever",0);
  const flaps=()=>{const {value,go}=show(s,"checklist",3).at(-1);return [value,go];};
  assert.equal(s.externalConnected,false);assert.deepEqual(flaps(),["手柄 0，沒有液壓",{service:true}],"the cable is away");
  requestService(s,"power");assert.deepEqual([s.externalConnected,flaps()[1]],[false,undefined],"on its way");run(s,60);assert.equal(s.externalConnected,true);assert.deepEqual(flaps()[1],{id:"ExtPwrBtn"});
  press(s,"ExtPwrBtn","BusTieBtn");assert.equal(hasAc(s),false);assert.deepEqual(flaps()[1],{id:"BusTieBtn"});press(s,"BusTieBtn");
  assert.deepEqual(flaps()[1],{id:"YellowElecPump"});press(s,"PTU2","YellowElecPump");run(s,10);assert.deepEqual(flaps()[1],{id:"PTU2"});
  press(s,"PTU2");run(s,8);assert.deepEqual(flaps(),["手柄 0，尚未到位",undefined]);run(s,60);assert.deepEqual(flaps(),["手柄 0，已到位",{id:"FlapsLever"}]);
});
test("a second start after a complete shutdown: phase and next thing agree with the guide all the way",()=>{
  for(const variant of ["power stays on","power off in between","saved in between"]){
    let s=awake(startEngines(guided(initialState())));run(s,200);press(s,"Lcutoff","Rcutoff");putAway(s);
    if(variant==="power off in between"){press(s,"YellowElecPump","ExtPwrBtn");run(s,60);assert.equal(s.tablet.phase,"shutdown","no power alone ends nothing");press(s,"BatteryBtn1","BatteryBtn2");run(s,60);assert.equal(s.tablet.phase,"shutdown");}
    if(variant==="saved in between"){s=restoreState(JSON.parse(JSON.stringify(packSave({state:s},1).state))).state;s.scene=scene;assert.equal(s.tablet.phase,"shutdown");assert.ok(s.tablet.rest.done);}
    const phases=[];let first=true;
    guided(s,step=>{
      const {value,go}=show(s,"flight",0).at(-1);if(phases.at(-1)!==s.tablet.phase)phases.push(s.tablet.phase);
      if(first){first=false;assert.equal(value,"「停妥之後」已完成");return;}
      assert.notEqual(s.tablet.phase,"shutdown",variant+" while the guide says "+step?.text);
      if(!step)return;
      if(step.waiting)assert.match(value,/^等待：/);else assert.deepEqual([value,go],[shortly(step.text),step.service?{service:true}:{id:step.id}],variant);
    });
    startEngines(s,()=>{show(s,"flight",0);if(phases.at(-1)!==s.tablet.phase)phases.push(s.tablet.phase);});
    assert.equal(phases[0],"shutdown");assert.deepEqual(phases.slice(-2),["start","running"],variant+": "+phases);
    assert.equal(s.tablet.rest.done,false,"the next flight starts anew");
  }
});
test("what was left on is no new preparation, and an unfinished list is not over",()=>{
  const s=awake(withBothEngines());press(s,"APUMasterBtn","APUStartBtn");run(s,80);press(s,"Lcutoff","Rcutoff");run(s,90);assert.equal(s.tablet.phase,"shutdown");
  press(s,"ExtPwrBtn");assert.equal(s.tablet.phase,"shutdown","the list is not complete: power for the flaps");
  putAway(s);run(s,60);assert.equal(s.tablet.phase,"shutdown","APU, ground power and IRS were on all the time");
  press(s,"APUMasterBtn");run(s,200);assert.equal(s.tablet.phase,"shutdown","switching off is no beginning");press(s,"APUMasterBtn");assert.equal(s.tablet.phase,"power");
  for(const act of [s=>press(s,"BeaconLtSwtch"),s=>press(s,"eng_mode"),s=>operate(s,show(s,"checklist",1)[0].go.id)]){
    const again=awake(withBothEngines());press(again,"Lcutoff","Rcutoff");run(again,90);putAway(again);assert.equal(again.tablet.phase,"shutdown");act(again);assert.notEqual(again.tablet.phase,"shutdown",String(act));
  }
});
test("no word is said twice, and nobody is told that the ground crew has done what it is to be asked for",()=>{
  assert.equal(shortly("請地勤確認引擎周圍淨空，等指揮員許可開車"),"請地勤確認引擎周圍淨空");assert.equal(shortly("請打開液壓泵"),"打開液壓泵");
  const s=awake(initialState()),said=[];guided(s,()=>said.push(show(s,"flight",0).at(-1).value));
  assert.ok(said.includes("請地勤確認引擎周圍淨空"));assert.deepEqual(said.filter(v=>/等待：\s*等待|^等待：$/.test(v)),[]);assert.ok(said.some(v=>v.startsWith("等待：")));
});
test("on the way out it says what the stage waits for",()=>{
  const s=awake(withBothEngines());
  for(const {id} of STAGES){if(id==="parked")continue;s.departure.stage=id;const {value}=show(s,"flight",0).at(-1);assert.ok(value&&wide(value)<=19,id+": "+value);}
  for(const t of [...Object.values(NEED_TEXT).flatMap(v=>typeof v==="string"?[v]:typeof v==="function"?[v(3,"5:31")]:Object.values(v).map(x=>typeof x==="function"?x(2):x)),...Object.values(STAGE_TEXT)])
    assert.ok(shortly(t)&&wide(shortly(t))<=19,shortly(t));
});

// ---- 天氣
test("view, instruments, radio and tablet tell the same weather, whichever is set",()=>{
  assert.deepEqual(Object.keys(WEATHERS).sort(),[...IDS].sort());
  for(const id of IDS){
    const s=awake(initialState());assert.ok(setWeather(s.departure,id));
    const page=values(s,"weather",0),layers=show(s,"weather",1),report=weatherReport(id),said=SCENARIOS.find(x=>x.id==="atis-"+id).lines[0].cues.map(c=>c.zh).join("");
    // Wind: radio, page, clouds and the figures of the instruments.
    assert.equal(page["風"],"090 度，4 節");assert.match(said,/風向 090 度，風速 4 節/);assert.equal(CLOUD_WIND.from,WIND.from);assert.deepEqual({...flightData(s).wind},{...WIND});
    assert.equal(REPORTED.headwind,WIND.kt*KNOT);
    // Temperature and QNH: radio, page and the air the aircraft moves in.
    assert.equal(page["氣壓 QNH"],REPORTED.qnh+" hPa");assert.match(said,new RegExp("QNH "+REPORTED.qnh));
    assert.equal(page["溫度"],`${REPORTED.celsius}°C，露點 ${report.dewpoint}°C`);assert.ok(said.includes(`溫度 ${REPORTED.celsius} 度，露點 ${report.dewpoint} 度`));assert.ok(report.dewpoint<=REPORTED.celsius);
    // Visibility: never more than what is drawn.
    const far=WEATHERS[id].visibility;assert.ok(report.visibility<=far);
    if(far<10000)assert.ok(report.visibility>=far*.9,id);
    const [,n,unit]=page["能見度"].match(/^([\d,]+) (公里|公尺)/);assert.equal(Number(n)*(unit==="公里"?1000:1),report.visibility);
    if(!report.cavok)assert.ok(said.includes("能見度 "+n+" "+unit),id);
    // Clouds: those of the picture, from the top down.
    const rows=layers.filter(r=>/雲底/.test(r.value));
    if(id==="fog"){assert.equal(rows.length,0);assert.match(layers[0].value,/1,000 呎/);assert.match(page["雲"],/霧/);}
    else{
      assert.deepEqual(rows.map(r=>r.value),[...PRESETS[id].layers].reverse().map(l=>KINDS[l.kind]+"，雲底 "+l.feet.toLocaleString("en-US")+" 呎"));
      assert.equal(/雲幕 \d/.test(page["雲"]),ceiling(id)!==null);
      if(!report.cavok)for(const l of PRESETS[id].layers)assert.ok(said.includes("雲底 "+l.feet+" 呎"),id);
    }
    assert.match(layers.at(-1).value,WEATHER[id].wet?/^濕/:/^乾/);
  }
});
test("with a weather that nobody knows there are no data, not a clear sky",()=>{
  const s=awake(initialState());for(const conditions of [{wet:false,ceiling:null},{id:"snow"},{id:"toString"}]){
    s.departure.conditions=conditions;for(const part of [0,1])assert.deepEqual(show(s,"weather",part).map(r=>r.value),[NO_DATA]);
  }
});
test("the visibility is rounded down as reports do it",()=>{
  assert.deepEqual([42000,10000,9999,5200,4960,799,500,549].map(reportedVisibility),[10000,10000,9000,5000,4900,750,500,500]);
});
test("the wind on the runway",()=>{
  assert.deepEqual(runwayWind(WIND),{head:4,cross:0});assert.deepEqual(runwayWind({from:277.22,kt:10}),{head:-10,cross:0});assert.deepEqual(runwayWind({from:187.22,kt:20}).cross,20);
});
test("the names of the weather in the scene panel are those the tablet knows",()=>{
  const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
  assert.deepEqual([...new Set([...html.matchAll(/data-weather="(\w+)"/g)].map(m=>m[1]))].sort(),[...IDS].sort());for(const id of IDS)assert.ok(weatherReport(id));
});
test("every symbol can be drawn, stays in its place, and shows its value",()=>{
  const draw=mark=>{
    const seen=[],pen={line:(c,w,...p)=>seen.push(...p),poly:p=>seen.push(...p),arc:(x,y,r)=>seen.push(x-r,y-r,x+r,y+r),
      c:{beginPath(){},closePath(){},fill(){},moveTo(){},arc:(x,y,r,a,b)=>seen.push(["share",(b-a)/Math.PI/2])}};
    paintMark(pen,mark,0,0,"#fff");return seen;
  };
  for(const kind of MARKS){const seen=draw({kind,from:90,eighths:4});assert.ok(seen.length);for(const v of seen)if(!Array.isArray(v))assert.ok(Math.abs(v)<=24,kind+" "+v);}
  for(const eighths of [2,4,6,8])assert.equal(draw({kind:"cover",eighths}).find(Array.isArray)[1],eighths/8);
  const [x0,y0,x1,y1]=draw({kind:"wind",from:90});assert.ok(x1<x0&&Math.abs(y1-y0)<1e-9,"from the east it flies to the left, north up");
  assert.ok(draw({kind:"wind",from:0})[3]>0,"from the north it flies down");
});
test("all pages paint in every phase of a whole start",()=>{
  const stub=()=>new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
  for(const s of [initialState(),align(onGroundPower()),withApuBleed(),withEngine2(),withBothEngines()]){
    awake(s);operateDoor(s,"L1");
    for(const page of PAGES)for(let part=0;part<page.parts.length;part++){
      show(s,page.id,part);const broken=[],trace=[];paintTabletView(stub(),tabletView(s,PAGES,what=>broken.push(what)),1024,trace);
      assert.deepEqual(broken,[]);assert.ok(trace.length>8);for(const {text} of trace)assert.doesNotMatch(String(text),/undefined|NaN|null/);
    }
  }
});
test("the checklist never leads to ENG MASTER while an engine starts: a press there would end the start",()=>{
  const s=awake(withApuBleed()),row=()=>show(s,"checklist",2)[0];
  assert.deepEqual(row().go,{id:"eng_mode"});press(s,"eng_mode");assert.deepEqual(row().go,{id:"Rcutoff"});
  press(s,"Rcutoff");for(let i=0;i<50&&!engineRunning(s,1);i++){assert.equal(row().go,undefined);assert.match(row().wait,/2 號引擎啟動/);run(s,2);}
  assert.deepEqual(row().go,{id:"Lcutoff"});press(s,"Lcutoff");run(s,5);assert.equal(row().go,undefined);run(s,60);assert.equal(row().done,true);
  // A failed start does lead there: the switch has to be closed first.
  const failed=awake(withApuBleed());press(failed,"APUBleedBtn");run(failed,3);press(failed,"eng_mode","Rcutoff");run(failed,15);assert.deepEqual(show(failed,"checklist",2)[0].go,{id:"Rcutoff"});
});
test("nor does it lead to APU START while the APU starts",()=>{
  const s=awake(onGroundPower()),row=()=>show(s,"checklist",1)[1];press(s,"APUMasterBtn");assert.deepEqual(row().go,{id:"APUStartBtn"});
  press(s,"APUStartBtn");run(s,30);assert.equal(row().go,undefined);assert.match(row().wait,/APU/);run(s,40);assert.deepEqual(row().go,{id:"APUBleedBtn"});
});
