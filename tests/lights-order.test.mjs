// SPDX-License-Identifier: GPL-2.0-only
// Which light is switched on when: what may shine beside the ground crew, what has to wait until they have gone, and that the
// departure asks for each one at its moment. With it the signs of the cabin and its light.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {CONTROLS,controlById} from "../src/controls.mjs";
import {STAGES,openNeeds,returnToStand,startDeparture,stageText} from "../src/departure-logic.mjs";
import {restoreDeparture} from "../src/departure-save-logic.mjs";
import {displayModel} from "../src/displays-logic.mjs";
import {exteriorLighting} from "../src/exterior-lights-logic.mjs";
import {lampOn} from "../src/feedback-logic.mjs";
import {STEPS} from "../src/guide.mjs";
import {cabinLight} from "../src/lighting-logic.mjs";
import {LIGHTS,crewLightsOff} from "../src/lights-order-logic.mjs";
import {emergencyExitLights,noSmokingSign,seatBeltSign,signsSet} from "../src/signs-logic.mjs";
import {initialState,operate,requestService,selectPosition} from "../src/sim.mjs";
import {CHECKLIST_PAGE} from "../src/tablet-checklist-logic.mjs";
import {AWAY,headsetNear} from "../src/tug-crew-logic.mjs";
import {onGroundPower,press,run} from "./aircraft-kit.mjs";
import {atStage,readyToLeave,readyWithApu,until,wait} from "./motion-kit.mjs";

const NEAR=["clearing","askPushback","coupling","pushback","pushed","uncoupling","afterStart"];
/** Every light that dazzles: [control, the positions in which it shines, the brightest one in which it does not]. */
const DAZZLING=[["NoseLtSwtch",[1,2],0],["TurnoffLtSwtch",[1],0],["LandingLtSwtch",[2],1],["LandingLtRSwtch",[2],1],["StrobeLtSwtch",[2],1]];
const HARMLESS=["NavLogoLtSwtch","BeaconLtSwtch","WingLtSwtch","SeatBeltSwtch","NoSmokingSwtch","EmerExtLtSwtch","DomeLtSwtch"];
const at=(s,id)=>controlById(id).position(s),asked=s=>openNeeds(s).map(n=>n.control);

test("one table names every light with its moment and who switches it, and the manual shows the same",()=>{
  const manual=fs.readFileSync(new URL("../docs/MANUAL.zh-TW.md",import.meta.url),"utf8");
  for(const {id,label,when,who,beside} of LIGHTS){
    if(id)assert.ok(controlById(id),id);
    assert.equal(typeof beside,"boolean");assert.ok(manual.includes("| "+[label,when,who,beside?"可以":"要等地勤走開"].join(" | ")+" |"),label+" in the manual");
  }
  for(const c of CONTROLS)if(c.group==="exterior"&&!/WIPER/.test(c.label))assert.ok(LIGHTS.some(({id})=>id===c.id),c.id+" has no moment");
  assert.deepEqual([...new Set(LIGHTS.filter(({beside})=>!beside).map(({id})=>id))].sort(),DAZZLING.map(([id])=>id).sort());
});
test("nothing that dazzles can be switched on from the start of the departure until the headset person has walked away",()=>{
  const flight=readyWithApu(),{s}=flight,seen=new Set();startDeparture(s);
  until(flight,atStage("askTaxi"),900,()=>{
    if(seen.has(s.departure.stage))return;seen.add(s.departure.stage);
    assert.equal(headsetNear(s.departure.stage,s.departure.seconds),true);
    for(const [id,lit,dark] of DAZZLING){
      const before=at(s,id);
      for(const position of lit){assert.match(selectPosition(s,id,position),/地勤|耳機員/,id+" in "+s.departure.stage);assert.equal(at(s,id),before);}
      selectPosition(s,id,dark);assert.equal(at(s,id),dark,"what does not shine is free");selectPosition(s,id,0);assert.equal(at(s,id),0,"off always works");
    }
    for(const id of HARMLESS){const now=at(s,id),other=now?0:1;selectPosition(s,id,other);assert.equal(at(s,id),other,id);selectPosition(s,id,now);}
  });
  assert.deepEqual([...seen],NEAR);
  flight.user=null;assert.match(selectPosition(s,"NoseLtSwtch",1),/耳機員.*眼睛/);
  until(flight,()=>s.departure.seconds>=AWAY,20);assert.equal(s.departure.stage,"askTaxi");
  assert.match(selectPosition(s,"NoseLtSwtch",1),/→ TAXI$/);assert.equal(at(s,"NoseLtSwtch"),1);
});
test("a plain tap on a refused position turns back instead of asking for the same again",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);
  operate(s,"StrobeLtSwtch");assert.equal(at(s,"StrobeLtSwtch"),1);
  operate(s,"StrobeLtSwtch");assert.equal(at(s,"StrobeLtSwtch"),1);operate(s,"StrobeLtSwtch");assert.equal(at(s,"StrobeLtSwtch"),0);
});
test("on the stand everything can be tried, with a word about the crew, and is off before they come",()=>{
  const flight=readyToLeave(),{s}=flight;
  for(const [id,lit] of DAZZLING){assert.match(selectPosition(s,id,lit.at(-1)),/實際.*地勤走開/,id);assert.equal(at(s,id),lit.at(-1));}
  assert.match(startDeparture(s),/^還不能後推：.*地勤/);assert.equal(s.departure.stage,"parked");
  for(let i=0;i<9&&openNeeds(s).length;i++){const [{control,position}]=openNeeds(s);selectPosition(s,control,position);}
  assert.deepEqual(DAZZLING.map(([id])=>at(s,id)),DAZZLING.map(([,,dark])=>dark));startDeparture(s);assert.equal(s.departure.stage,"clearing");
});
test("the departure asks for each light at its moment, and nothing comes on by itself",()=>{
  const cold=readyWithApu().s;for(const id of ["NavLogoLtSwtch","BeaconLtSwtch","SeatBeltSwtch","NoSmokingSwtch","EmerExtLtSwtch"])selectPosition(cold,id,0);
  assert.deepEqual(asked(cold),["NavLogoLtSwtch","SeatBeltSwtch","NoSmokingSwtch","EmerExtLtSwtch","BeaconLtSwtch"]);
  requestService(cold,"fuelling");assert.ok(!asked(cold).includes("SeatBeltSwtch"),"not while it is fuelled");assert.match(selectPosition(cold,"SeatBeltSwtch",1),/加油/);

  const flight=readyToLeave(),{s}=flight;flight.user=null;startDeparture(s);
  const goOn=()=>{for(const {control,position} of openNeeds(s))if(control)position===undefined?operate(s,control):selectPosition(s,control,position);};
  until(flight,atStage("pushed"),900);goOn();until(flight,atStage("afterStart"),100);
  goOn();until(flight,atStage("askTaxi"),10);assert.deepEqual(asked(s),[],"nobody asks for a light before the clearance");
  wait(flight,30);assert.equal(s.departure.stage,"askTaxi");assert.match(stageText(s),/收到滑行許可/);
  assert.deepEqual(asked(s),["NoseLtSwtch","TurnoffLtSwtch"]);goOn();wait(flight,.5);assert.equal(s.departure.stage,"taxi");assert.equal(at(s,"NoseLtSwtch"),1);
  until(flight,atStage("askLineUp"),600);assert.deepEqual(asked(s),[]);wait(flight,30);
  assert.equal(s.departure.stage,"askLineUp");assert.deepEqual(asked(s),["StrobeLtSwtch"]);goOn();until(flight,atStage("askTakeoff"),300);
  assert.match(stageText(s),/等待起飛許可/);assert.deepEqual(asked(s),[]);until(flight,atStage("lineUp"),11);
  assert.deepEqual(asked(s),["LandingLtSwtch","LandingLtRSwtch","NoseLtSwtch"]);assert.match(stageText(s),/收到起飛許可/);
  wait(flight,60);assert.equal(s.departure.stage,"lineUp","without them nobody takes off");assert.deepEqual(s.exteriorLights.landing,[0,0]);
  goOn();assert.match(stageText(s),/秒後自動起飛/);assert.equal(until(flight,atStage("takeoff"),20),10);
});
test("the table, the guide and the list on the tablet ask for the same",()=>{
  const steps=STEPS.map(({id})=>id);
  assert.ok(steps.indexOf("ExtPwrBtn")<steps.indexOf("NavLogoLtSwtch")&&steps.indexOf("SeatBeltSwtch")<steps.indexOf("BeaconLtSwtch"));
  const part=CHECKLIST_PAGE.parts.indexOf("燈光與標示"),flight=readyToLeave(),{s}=flight,rows=()=>CHECKLIST_PAGE.rows(s,part);
  assert.deepEqual(rows().map(row=>row.done),[true,true,false,false,false]);assert.ok(rows().slice(2).every(row=>row.wait&&!row.go),"the crew is here");
  startDeparture(s);until(flight,atStage("takeoff"),1800);assert.ok(rows().every(row=>row.done));
});
test("back at the stand, and in an older save with the crew at the nose, nothing dazzles them",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,atStage("takeoff"),1800);assert.deepEqual(s.exteriorLights.landing,[2,2]);
  returnToStand(s);assert.deepEqual(DAZZLING.map(([id])=>at(s,id)),[0,0,1,1,1]);assert.equal(at(s,"NavLogoLtSwtch"),1);
  const before=readyToLeave();startDeparture(before.s);until(before,atStage("afterStart"),900);const raw=JSON.parse(JSON.stringify(before.s));raw.exteriorLights.nose=1;
  before.s.exteriorLights.nose=1;restoreDeparture(before.s,raw);assert.equal(before.s.exteriorLights.nose,0);until(before,atStage("taxi"),300);
  const fresh=initialState(),same=structuredClone(fresh);crewLightsOff(fresh);assert.deepEqual(fresh,same);
});
test("STROBE AUTO flashes in the air and not on the wheels; the logo lights need the wheels or the slats",()=>{
  const s=onGroundPower();selectPosition(s,"StrobeLtSwtch",1);selectPosition(s,"NavLogoLtSwtch",1);
  const now=()=>{const {strobe,logo,nav}=exteriorLighting(s);return [strobe,logo,nav];};
  assert.deepEqual(now(),[false,true,true]);
  s.motion.height=.5;assert.deepEqual(now(),[true,false,true],"clean, in the air");s.slats=18;assert.deepEqual(now(),[true,true,true]);
  s.motion.height=0;s.slats=0;assert.deepEqual(now(),[false,true,true],"after landing");
  selectPosition(s,"StrobeLtSwtch",0);s.motion.height=100;assert.equal(now()[0],false);
});
test("the three switches for signs: positions, light, gear and the memo",()=>{
  const s=initialState();assert.deepEqual([seatBeltSign(s),noSmokingSign(s),emergencyExitLights(s),signsSet(s)],[false,false,false,false]);
  assert.match(selectPosition(s,"EmerExtLtSwtch",1),/ARM/);assert.equal(emergencyExitLights(s),true,"armed, and there is no mains power");
  press(s,"BatteryBtn1","BatteryBtn2","ExtPwrBtn");assert.equal(emergencyExitLights(s),false);
  selectPosition(s,"EmerExtLtSwtch",2);assert.equal(emergencyExitLights(s),true);selectPosition(s,"EmerExtLtSwtch",0);assert.equal(lampOn("EmerExtLtBtn2O",s),true);
  selectPosition(s,"EmerExtLtSwtch",1);assert.equal(lampOn("EmerExtLtBtn2O",s),false);
  selectPosition(s,"SeatBeltSwtch",1);assert.equal(signsSet(s),false);selectPosition(s,"NoSmokingSwtch",1);assert.equal(signsSet(s),true);
  s.scene={};run(s,60);const memo=()=>displayModel("EWD",s).memoLeft;
  assert.deepEqual([noSmokingSign(s),memo()],[true,["SEAT BELTS","NO SMOKING"]]);
  s.motion.gear=0;assert.deepEqual([noSmokingSign(s),memo()],[false,["SEAT BELTS"]]);selectPosition(s,"NoSmokingSwtch",2);assert.equal(noSmokingSign(s),true);
});
test("SIGNS of the memo before the take-off wants SEAT BELTS and NO SMOKING",()=>{
  const {s}=readyToLeave(),done=()=>displayModel("EWD",s).takeoffMemo.find(({text})=>text==="SIGNS").done;s.scene={};
  assert.equal(done(),true);selectPosition(s,"NoSmokingSwtch",0);assert.equal(done(),false);selectPosition(s,"NoSmokingSwtch",2);assert.equal(done(),true);
  selectPosition(s,"SeatBeltSwtch",0);assert.equal(done(),false);
});
test("the cabin is lit with mains power, and dimmed in the dark from the holding point until after the lift-off",()=>{
  assert.equal(cabinLight(initialState()),0);assert.equal(cabinLight(onGroundPower()),1);
  const flight=readyToLeave(),{s}=flight,by={night:{},day:{}};startDeparture(s);
  until(flight,atStage("over"),1800,()=>{
    for(const [name,localText] of [["night","21:00"],["day","12:00"]]){s.scene={localText};(by[name][s.departure.stage]??=new Set()).add(cabinLight(s));}
  });
  assert.ok(Object.values(by.day).every(set=>[...set].join()==="1"),"by day it stays");
  const dim=["holding","askLineUp","liningUp","askTakeoff","lineUp"];
  for(const {id} of STAGES)if(by.night[id]){
    const seen=[...by.night[id]];
    if(dim.includes(id))assert.ok(seen.length===1&&seen[0]>0&&seen[0]<.6,id+" "+seen);else if(id==="takeoff")assert.equal(seen.length,2,"bright again on the way up");else assert.deepEqual(seen,[1],id);
  }
});
