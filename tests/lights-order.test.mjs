// SPDX-License-Identifier: GPL-2.0-only
// Which light is switched on when: what may shine beside the ground crew, what has to wait until they have gone, and that the
// departure asks for each one at its moment. With it the signs of the cabin and its light.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {CONTROLS,controlById} from "../src/controls.mjs";
import {STAGES,holdTakeoff,openNeeds,returnToStand,startDeparture,stageText} from "../src/departure-logic.mjs";
import {restoreDeparture} from "../src/departure-save-logic.mjs";
import {openSave,packSave} from "../src/state-save-logic.mjs";
import {displayModel} from "../src/displays-logic.mjs";
import {exteriorLighting} from "../src/exterior-lights-logic.mjs";
import {lampOn} from "../src/feedback-logic.mjs";
import {STEPS,nextStep} from "../src/guide.mjs";
import {cabinLight} from "../src/lighting-logic.mjs";
import {LIGHTS,crewLightsOff,crewNear} from "../src/lights-order-logic.mjs";
import {emergencyExitLights,exitSigns,noSmokingSign,seatBeltSign,signsSet} from "../src/signs-logic.mjs";
import {initialState,operate,requestService,selectPosition} from "../src/sim.mjs";
import {CHECKLIST_PAGE} from "../src/tablet-checklist-logic.mjs";
import {NOSE_OVERHANG,WHEELBASE} from "../src/aircraft-size-logic.mjs";
import {departureView,saidNow} from "../src/departure-view-logic.mjs";
import {OUR_STAND} from "../src/airport-logic.mjs";
import {AWAY,headsetNear,newPersonPlace} from "../src/tug-crew-logic.mjs";
import {UNCOUPLING,tugPlan} from "../src/tug-logic.mjs";
import {onGroundPower,press,run} from "./aircraft-kit.mjs";
import {atStage,readyToLeave,readyWithApu,until,wait} from "./motion-kit.mjs";

const {placeCrew:placeTugCrew}=tugPlan(OUR_STAND);
const NEAR=["clearing","cabinReady","coupling","askPushback","confirmPush","chocks","brakesOff","pushback","pushed","uncoupling","afterStart"];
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
  flight.user=null;assert.equal(headsetNear("askTaxi",0),false,"he has gone before anybody asks to taxi");
  assert.match(selectPosition(s,"NoseLtSwtch",1),/→ TAXI$/);assert.equal(at(s,"NoseLtSwtch"),1);
});
test("the captain answers the pin and the thumb with one flash of the taxi light, and only then the headset person goes",()=>{
  const flight=readyWithApu(),{s}=flight,lit=[];startDeparture(s);until(flight,atStage("uncoupling"),900);
  until(flight,atStage("askTaxi"),300,()=>{
    const {stage,seconds}=s.departure,on=s.exteriorLights.nose===1,man=placeTugCrew("headset",stage,seconds,s.motion.way,0,newPersonPlace());
    if(on){lit.push(seconds);assert.equal(stage,"uncoupling");assert.ok(!man.walking&&seconds>=UNCOUPLING.wave[0]&&seconds<UNCOUPLING.wave[1]);assert.match(departureView(s).detail+saidNow(s),/滑行燈.*示意/);assert.match(selectPosition(s,"NoseLtSwtch",2),/先不要開/);}
    if(stage==="uncoupling"&&seconds>=UNCOUPLING.wave[0]&&man.walking)assert.fail("goes at "+seconds);
    if(stage==="afterStart"&&seconds<AWAY-.5&&seconds>.5)assert.ok(man.walking);
  });
  assert.ok(lit.length>=4&&lit.at(-1)-lit[0]<2,"once: "+lit);assert.equal(s.exteriorLights.nose,0);assert.equal(headsetNear(s.departure.stage,s.departure.seconds),false);
  const [ahead,left]=[23.7-(WHEELBASE+NOSE_OVERHANG),15];assert.ok(Math.atan2(left,ahead)>60*Math.PI/180,"he stands far beside the beam");
});
test("a flight that is opened again during the flash names no light, and flashes again",()=>{
  const flight=readyWithApu(),{s}=flight;startDeparture(s);until(flight,()=>s.exteriorLights.nose===1,900);
  assert.equal(restoreDeparture(s,JSON.parse(JSON.stringify(s))),"");assert.equal(s.exteriorLights.nose,0);wait(flight,.5);assert.equal(s.exteriorLights.nose,1);until(flight,atStage("askTaxi"),200);assert.equal(s.exteriorLights.nose,0);
});
test("a plain tap on a refused position turns back instead of asking for the same again",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);
  operate(s,"StrobeLtSwtch");assert.equal(at(s,"StrobeLtSwtch"),1);
  operate(s,"StrobeLtSwtch");assert.equal(at(s,"StrobeLtSwtch"),1);operate(s,"StrobeLtSwtch");assert.equal(at(s,"StrobeLtSwtch"),0);
});
test("on the stand everything can be tried, with a word about the crew, and is off before they come",()=>{
  const flight=readyToLeave(),{s}=flight;s.ground.startClearance=false; // nobody is there
  for(const [id,lit] of DAZZLING){assert.match(selectPosition(s,id,lit.at(-1)),/實際.*地勤走開/,id);assert.equal(at(s,id),lit.at(-1));}
  assert.match(startDeparture(s),/^還不能後推：.*地勤/);assert.equal(s.departure.stage,"parked");
  for(let i=0;i<9&&openNeeds(s).length;i++){const [{control,position}]=openNeeds(s);selectPosition(s,control,position);}
  assert.deepEqual(DAZZLING.map(([id])=>at(s,id)),DAZZLING.map(([,,dark])=>dark));startDeparture(s);assert.equal(s.departure.stage,"clearing");
});
test("the departure asks for each light at its moment, and nothing comes on by itself",()=>{
  const cold=readyWithApu().s;for(const id of ["NavLogoLtSwtch","BeaconLtSwtch","SeatBeltSwtch","NoSmokingSwtch","EmerExtLtSwtch"])selectPosition(cold,id,0);
  assert.deepEqual(asked(cold),["NavLogoLtSwtch","SeatBeltSwtch","NoSmokingSwtch","EmerExtLtSwtch"],"the beacon has its moment later");
  requestService(cold,"fuelling");assert.ok(!asked(cold).includes("SeatBeltSwtch"),"not while it is fuelled");assert.match(selectPosition(cold,"SeatBeltSwtch",1),/加油/);

  const flight=readyToLeave(),{s}=flight;flight.user=null;startDeparture(s);
  const goOn=()=>{for(const {control,position} of openNeeds(s))if(control)position===undefined?operate(s,control):selectPosition(s,control,position);};
  selectPosition(s,"BeaconLtSwtch",0);until(flight,atStage("confirmPush"),400);assert.deepEqual(asked(s),[],"not before the headset person has said that the ground is clear");
  wait(flight,30);assert.equal(s.departure.stage,"confirmPush","without the beacon nothing goes on");assert.deepEqual(asked(s),["BeaconLtSwtch"]);assert.match(stageText(s),/地面淨空/);goOn();
  until(flight,atStage("brakesOff"),60);wait(flight,30);assert.deepEqual([s.departure.stage,s.departure.chocks],["brakesOff",false]);assert.deepEqual(asked(s),["ParkBrk"]);goOn();
  until(flight,atStage("pushed"),900);goOn();until(flight,atStage("afterStart"),100);
  goOn();until(flight,atStage("askTaxi"),12);assert.deepEqual(asked(s),[],"nobody asks for a light before the clearance");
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
  assert.ok(steps.indexOf("ExtPwrBtn")<steps.indexOf("NavLogoLtSwtch")&&steps.includes("SeatBeltSwtch"));assert.ok(!steps.includes("BeaconLtSwtch"),"on the stand nobody asks for it");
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

const VIEWS={inside:["captain"],outside:[]};
test("a light or sign that was switched off on the way is asked for again before the take-off, and each switch once",()=>{
  const all=["NavLogoLtSwtch","SeatBeltSwtch","NoSmokingSwtch","EmerExtLtSwtch","BeaconLtSwtch","TurnoffLtSwtch"];
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,atStage("taxi"),1800);flight.user=null;
  for(const id of all)selectPosition(s,id,0);
  until(flight,atStage("holding"),900);assert.deepEqual(asked(s),all);wait(flight,30);assert.equal(s.departure.stage,"holding");
  for(const {control,position} of openNeeds(s))selectPosition(s,control,position);
  flight.user=null;until(flight,()=>asked(s).includes("StrobeLtSwtch"),60);selectPosition(s,"StrobeLtSwtch",2);until(flight,atStage("lineUp"),300);
  for(const id of [...all,"NoseLtSwtch"])selectPosition(s,id,0);
  assert.deepEqual(asked(s).toSorted(),[...all,"LandingLtSwtch","LandingLtRSwtch","NoseLtSwtch"].toSorted());
  wait(flight,60);assert.equal(s.departure.stage,"lineUp");
});
test("on the stand nothing dazzles somebody at the nose: with the power cable, for the clearance and during the start",()=>{
  const s=onGroundPower(),refused=()=>DAZZLING.every(([id,lit])=>/先不要開.*地勤|先不要開.*耳機員/.test(selectPosition(s,id,lit[0])));
  assert.equal(crewNear(s),false,"the cable lies there, but nobody is with it");
  selectPosition(s,"StrobeLtSwtch",2);assert.match(requestService(s,"clearance"),/STROBE.*AUTO/);assert.equal(s.ground.services.clearance,undefined,"nobody walks into the light");
  selectPosition(s,"StrobeLtSwtch",1);requestService(s,"clearance");assert.ok(refused(),"he is about to come");
  run(s,30);assert.equal(s.ground.startClearance,true);assert.ok(refused(),"he watches the start");
  assert.match(requestService(s,"stairs"),/./);assert.equal(s.ground.startClearance,false);run(s,60);assert.equal(crewNear(s),false);
  press(s,"ExtPwrBtn");selectPosition(s,"NoseLtSwtch",1);assert.match(requestService(s,"power"),/NOSE/);assert.ok(s.ground.services.power);
  selectPosition(s,"NoseLtSwtch",0);requestService(s,"power");assert.ok(refused(),"he takes the cable away");run(s,60);assert.equal(s.ground.services.power,undefined);
  assert.match(selectPosition(s,"NoseLtSwtch",1),/→ TAXI/);selectPosition(s,"NoseLtSwtch",0);requestService(s,"power");assert.ok(refused(),"he brings it");
});
test("a refusal says what makes the headset person walk away",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);
  for(const stage of ["pushback","uncoupling"]){until(flight,atStage(stage),900);assert.equal(openNeeds(s).length,0);assert.match(selectPosition(s,"NoseLtSwtch",1),/等後推與拆拖車做完，他就會走開/,stage);}
  until(flight,atStage("afterStart"),900);flight.user=null;
  s.flapLever=0;assert.match(selectPosition(s,"NoseLtSwtch",1),/正在走開/);wait(flight,AWAY+.25);assert.equal(s.departure.stage,"afterStart");
  assert.match(selectPosition(s,"NoseLtSwtch",1),/→ TAXI$/,"he has gone, although the list is not done");selectPosition(s,"NoseLtSwtch",0);
  s.flapLever=1;until(flight,atStage("askTaxi"),60);
});
test("whoever is put back to the stand, or goes on with a save, hears which lights went out",()=>{
  const flight=readyToLeave(),{s}=flight;assert.equal(returnToStand(s),"回到 88 號停機位","nothing was on");
  startDeparture(s);until(flight,atStage("takeoff"),1800);assert.match(returnToStand(s),/^回到 88 號停機位。已關掉 NOSE、RWY TURN OFF、LAND L、LAND R，STROBE 轉回 AUTO/);
  const other=readyToLeave();startDeparture(other.s);until(other,atStage("afterStart"),900);
  const save=()=>openSave(JSON.parse(JSON.stringify(packSave({state:other.s,guideDone:true,endSeen:true,seat:"captain",outside:null},1000))),VIEWS);
  assert.equal(save().said,"");other.s.exteriorLights.nose=1;const back=save();assert.match(back.said,/已關掉 NOSE/);assert.equal(back.state.exteriorLights.nose,0);
});
test("the list on the tablet agrees with the departure about what is too early, and about the seat belts during fuelling",()=>{
  const part=CHECKLIST_PAGE.parts.indexOf("燈光與標示"),{s}=readyToLeave(),rows=()=>CHECKLIST_PAGE.rows(s,part);s.ground.startClearance=false;
  for(const [id,lit] of DAZZLING)selectPosition(s,id,lit.at(-1));
  for(const row of rows().slice(2)){assert.equal(row.done,false,row.label);assert.equal(row.wait,"");assert.match(row.value,/先關|轉回 AUTO/);assert.match(row.todo,/關掉|轉回/);assert.ok(DAZZLING.some(([id])=>id===row.go.id));}
  for(const [id,,dark] of DAZZLING)selectPosition(s,id,dark);assert.ok(rows().slice(2).every(row=>!row.done&&row.wait));
  selectPosition(s,"SeatBeltSwtch",0);assert.equal(rows()[1].go.id,"SeatBeltSwtch");
  s.engineMasters=[false,false];s.ground.services.fuelling={phase:"active",progress:.5,next:"",wait:"",cancel:false,docked:true};
  assert.deepEqual([rows()[1].done,rows()[1].wait,rows()[1].go],[false,"加油完成",undefined]);
  selectPosition(s,"NoSmokingSwtch",0);assert.equal(rows()[1].go.id,"NoSmokingSwtch","what can be done now comes first");
});
test("on the runway the title never asks for a button that is not there",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,atStage("lineUp"),1800);flight.user=null;
  holdTakeoff(s);assert.ok(openNeeds(s).length);assert.match(stageText(s),/收到起飛許可/);assert.doesNotMatch(stageText(s),/按「開始起飛」/);
  for(const {control,position} of openNeeds(s))selectPosition(s,control,position);assert.match(stageText(s),/按「開始起飛」/);
});
test("what is asked for and what is marked are the same position",()=>{
  const {s}=readyToLeave();s.ground.startClearance=false;selectPosition(s,"StrobeLtSwtch",2);
  const [{text,position}]=openNeeds(s);assert.equal(position,1);assert.match(text,/STROBE 轉回 AUTO/);assert.doesNotMatch(text,/關掉/);
});
test("without power no sentence says that a sign is lit",()=>{
  const s=initialState();assert.equal(selectPosition(s,"NoSmokingSwtch",1),"NO SMOKING → AUTO（沒有電，不會亮）");
  assert.match(selectPosition(onGroundPower(),"NoSmokingSwtch",1),/標示亮/);
});
test("the EXIT signs go with NO SMOKING; armed, they wait for the loss of all mains power, the emergency lights for that of AC BUS 1",()=>{
  const s=onGroundPower(),now=()=>[exitSigns(s),emergencyExitLights(s)];
  for(const id of ["NoSmokingSwtch","EmerExtLtSwtch"])selectPosition(s,id,0);assert.deepEqual(now(),[false,false]);
  selectPosition(s,"NoSmokingSwtch",1);assert.deepEqual(now(),[true,false]);s.motion.gear=0;assert.deepEqual(now(),[false,false]);
  selectPosition(s,"EmerExtLtSwtch",2);assert.deepEqual(now(),[true,true]);selectPosition(s,"EmerExtLtSwtch",1);assert.deepEqual(now(),[false,false]);
  press(s,"ExtPwrBtn");assert.deepEqual(now(),[true,true]);
  const {s:only2}=readyToLeave();for(const id of ["EmerExtLtSwtch"])selectPosition(only2,id,1);only2.motion.gear=0;press(only2,"Gen1Btn","BusTieBtn");
  assert.deepEqual([exitSigns(only2),emergencyExitLights(only2)],[false,true],"AC BUS 1 alone is lost");
});
test("the guide has the lights put out before it calls somebody to the nose",()=>{
  const s=onGroundPower();press(s,"ExtPwrBtn");requestService(s,"power");run(s,60);selectPosition(s,"StrobeLtSwtch",2);
  const step=nextStep(s);assert.deepEqual([step.id,step.position],["StrobeLtSwtch",1]);assert.match(step.text,/STROBE 轉回 AUTO/);
  selectPosition(s,step.id,step.position);assert.equal(nextStep(s).service,"power");
});
test("the list on the tablet leads to the strobes and the last lights only with their clearance",()=>{
  const part=CHECKLIST_PAGE.parts.indexOf("燈光與標示"),flight=readyToLeave(),{s}=flight,row=i=>CHECKLIST_PAGE.rows(s,part)[i],is=(i,wait)=>{assert.equal(row(i).wait,wait);assert.equal(!row(i).go,wait!=="");};
  startDeparture(s);until(flight,atStage("taxi"),1800);is(3,"進跑道許可");is(4,"起飛許可");assert.equal(row(2).done,true);
  selectPosition(s,"StrobeLtSwtch",2);assert.equal(row(3).done,false,"too early");selectPosition(s,"StrobeLtSwtch",1);
  until(flight,atStage("askLineUp"),900);is(3,"進跑道許可");flight.user=null;wait(flight,15);is(3,"");assert.equal(row(3).go.id,"StrobeLtSwtch");is(4,"起飛許可");
  selectPosition(s,"StrobeLtSwtch",2);assert.equal(row(3).done,true);until(flight,atStage("askTakeoff"),300);is(4,"起飛許可");
  until(flight,atStage("lineUp"),20);is(4,"");assert.equal(row(4).go.id,"LandingLtSwtch");
});
