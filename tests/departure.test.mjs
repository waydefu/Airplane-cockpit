// SPDX-License-Identifier: GPL-2.0-only
// From stand 88 into the climb, with everything that has to be ready before the aircraft may move.
import test from "node:test";
import assert from "node:assert/strict";
import {OUR_STAND} from "../src/airport-logic.mjs";
import {parkedAt} from "../src/aircraft-size-logic.mjs";
import {CONTROLS,controlById} from "../src/controls.mjs";
import {passFrame,setGoal} from "../src/clock-logic.mjs";
import {STAGES,WEATHER,advanceDeparture,haltTaxi,heldByTractor,heldText,holdTakeoff,initialDeparture,openNeeds,plannedTakeoff,rejectTakeoff,resumeTaxi,returnToStand,
  setWeather,stageOf,stageText,standRefusal,startDeparture,startTakeoff,stopReason,takeoffAgain,endText} from "../src/departure-logic.mjs";
import {departureProcedures,needsFrames,timeStops} from "../src/departure-time-logic.mjs";
import * as WORDS from "../src/departure-texts.mjs";
import {WEATHERS} from "../src/environment-logic.mjs";
import {engineRunning} from "../src/engine-logic.mjs";
import {totalFuel} from "../src/fuel-logic.mjs";
import {irNavigates} from "../src/inertial-logic.mjs";
import {arrivedAt,beginTakeoff,driveTo,initialMotion,onStand,routeGoal} from "../src/motion-logic.mjs";
import {startBlockedBy} from "../src/ground-logic.mjs";
import {departureView} from "../src/departure-view-logic.mjs";
import {openStartCheck} from "../src/start-checks-logic.mjs";
import {adjustFcu,initialState,operate,operateDoor,requestService,selectPosition} from "../src/sim.mjs";
import {tugPlan} from "../src/tug-logic.mjs";
import {alignedUnits,atStage,follower,lineUp,moving,readyToGo,readyToLeave,readyWithApu,stepsOf,until,untilPush,wait} from "./motion-kit.mjs";

const between=(value,low,high,what)=>assert.ok(value>=low&&value<=high,what+" "+value+" is not within "+low+" to "+high);

test("the whole way: push-back, engines, taxi, line-up, take-off by itself, again, and back to the stand",()=>{
  const flight=readyWithApu(),{s}=flight,seen=[],times={};let braked=null;
  assert.deepEqual(openNeeds(s),[]);assert.equal(startDeparture(s),"地勤撤離車輛、關閉艙門、拔除電源線");
  const total=until(flight,atStage("over"),1800,()=>{
    const id=s.departure.stage;
    if(seen.at(-1)!==id){
      if(id==="uncoupling")assert.equal(s.parkingBrake,true,"the tractor lets go only of a braked aircraft");
      if(id==="taxi")assert.equal(s.parkingBrake,false,"released before the first metre");
      seen.push(id);
    }
    times[id]=(times[id]||0)+.02;
    if(s.motion.groundSpeed>0)assert.equal(s.parkingBrake,false,id);
    // The order of the real push-back: permission, all clear, beacon, chocks, brake, and only then it moves.
    if(["parked","clearing","cabinReady","coupling","askPushback"].includes(id))assert.equal(s.beacon,false,"no beacon in "+id);
    if(id==="chocks")assert.equal(s.beacon,true);
    if(s.departure.chocks)assert.ok(s.parkingBrake,"the brake stays set while the chocks are there: "+id);
    if(id==="pushback")assert.deepEqual([s.departure.chocks,s.departure.tug],[false,"attached"]);
    if(id==="holding"||id==="askLineUp")braked=[s.motion.brakes,s.parkingBrake,s.motion.groundSpeed];
  });
  assert.deepEqual(seen,["clearing","cabinReady","coupling","askPushback","confirmPush","chocks","brakesOff","pushback","pushed","uncoupling","afterStart","askTaxi","taxi","holding","askLineUp","liningUp","askTakeoff","lineUp","takeoff"]);
  assert.deepEqual(braked,[1,false,0],"held by the brakes before the marking");
  for(const [id,low,high] of [["clearing",50,51],["cabinReady",10,10.3],["coupling",134,134.3],["askPushback",10,10.3],["confirmPush",16,20.5],["chocks",32,32.3],["brakesOff",3,7.5],["pushback",123,127],["pushed",5,5.3],["uncoupling",83,83.3],
    ["taxi",285,296],["liningUp",118,126],["askTakeoff",10,10.3],["lineUp",18,26],["takeoff",131,134]])between(times[id],low-1e-6,high,id);
  between(total,1030,1120,"whole way");
  assert.deepEqual(flight.user.did,["BeaconLtSwtch","ParkBrk","eng_mode","Rcutoff","Lcutoff","ParkBrk","eng_mode","APUBleedBtn","APUMasterBtn","FlapsLever",
    "NoseLtSwtch","TurnoffLtSwtch","StrobeLtSwtch","LandingLtSwtch","LandingLtRSwtch","NoseLtSwtch"]);
  assert.deepEqual([s.exteriorLights.strobe,s.exteriorLights.landing,s.exteriorLights.nose],[2,[2,2],2]);
  assert.equal(s.motion.phase,"ended");assert.ok(s.motion.height>900);assert.equal(endText(s),"到達 3,000 呎，示範結束");assert.equal(stageText(s),endText(s));
  between(6000-totalFuel(s),240,340,"fuel burned");
  const atEnd=JSON.stringify(s);wait(flight,600);assert.equal(JSON.stringify(s),atEnd,"picture, engines and fuel stand still");
  takeoffAgain(s);flight.clock.paused=false;
  assert.deepEqual([s.departure.stage,s.departure.held,s.motion.height,s.flapLever,s.flaps,s.motion.gear,openNeeds(s).length],["lineUp",true,0,1,10,1,0]);
  wait(flight,60);assert.equal(s.departure.stage,"lineUp","a second one never begins by itself");
  assert.equal(startTakeoff(s),"起飛中");until(flight,s2=>s2.motion.height>100,200);
  returnToStand(s);
  assert.ok(onStand(s));assert.deepEqual(s.motion,initialMotion());assert.deepEqual(s.departure,initialDeparture());
  assert.equal(s.parkingBrake,true);assert.ok(Math.abs(s.engines[0].n1-20.1)<1e-9);assert.equal(s.groundSpoilers,0);
});
test("the aircraft moves only when its own thrust overcomes the ground",()=>{
  const flight=readyToLeave(),{s}=flight,m=s.motion;startDeparture(s);let first=0,peak=0,at=0,hardest=0;
  until(flight,atStage("holding"),1500,()=>{
    if(s.departure.stage!=="taxi")return;
    at+=.02;peak=Math.max(peak,s.engines[0].n1);hardest=Math.max(hardest,Math.abs(m.accel));
    if(m.groundSpeed>0&&!first)first=at;
    if(!m.groundSpeed&&!first)assert.ok(m.thrust[0]+m.thrust[1]<26500,"stands with "+m.thrust);
  });
  between(first,4,12,"the engines have to speed up");between(peak,33,37,"N1");assert.ok(hardest<=.4+1e-6,"accelerates "+hardest);
  assert.equal(s.engines[0].n1<20.2,true,"idle again");
  // The heaviest one gets away as well, and so does one that stopped right before its goal.
  s.fuel.kg=[6200,6500,6200];
  m.goal=m.way+.05;wait(flight,1);until(flight,()=>m.way===m.goal,60);
});
test("what is missing is named with the control that helps",()=>{
  const flight=moving(initialState()),{s}=flight;
  assert.match(startDeparture(s),/^還不能後推：.*電力/);assert.equal(s.departure.stage,"parked");
  const ids=openNeeds(s).map(n=>n.control);
  assert.deepEqual(ids,["BatteryBtn1","NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","SeatBeltSwtch","NoSmokingSwtch","EmerExtLtSwtch","alt-sel"]);
  const now=value=>typeof value==="function"?value(s):value;
  for(const {needs=[]} of STAGES)for(const {text,control:of,position:at} of needs){
    const control=now(of),position=now(at);
    assert.ok(now(text).length>5);
    if(control)assert.ok(controlById(control),control);
    if(position!==undefined)assert.ok(controlById(control).positions[position],control+" "+position);
  }
  const attitude=readyToLeave().s;selectPosition(attitude,"IR2ModeKnb",2);
  assert.deepEqual(openNeeds(attitude).map(n=>n.control),["IR2ModeKnb"],"attitude alone does not lead to the runway");
  const ready=readyToLeave().s;operate(ready,"ExtPwrBtn");
  assert.ok(ready.externalConnected?openNeeds(ready).some(n=>n.control==="ExtPwrBtn"):!openNeeds(ready).length);
  const empty=readyToLeave().s;empty.fuel.kg=[749,0,750];assert.deepEqual(openNeeds(empty).map(n=>n.control),[undefined]);assert.match(openNeeds(empty)[0].text,/燃油少於 1,500/);assert.match(startDeparture(empty),/^還不能後推/);
});
test("whoever follows what is asked for gets own power, step by step, and from whatever is switched off",()=>{
  const power=s=>openNeeds(s).find(n=>/電/.test(n.text)&&!/慣性|外部/.test(n.text));
  const lead=flight=>{
    const {s}=flight,done=[];
    for(let i=0;i<400&&power(s);i++){const {control}=power(s);if(control){done.push(control);operate(s,control);}wait(flight,.5);}
    assert.equal(power(s),undefined,done.join());return done;
  };
  const cold=moving(initialState());assert.deepEqual(lead(cold),["BatteryBtn1","APUMasterBtn","APUStartBtn"]);
  const {s}=cold;operate(s,"APUGenBtn");assert.deepEqual(lead(cold),["APUGenBtn"]);
  operate(s,"BusTieBtn");assert.deepEqual(lead(cold),["BusTieBtn"]);
  operate(s,"APUMasterBtn");for(let i=0;i<400&&s.apuAvailable;i++)wait(cold,1);operate(s,"APUMasterBtn");wait(cold,1);
  if(!s.apuAvailable){assert.match(power(s).text,/停轉/);assert.equal(power(s).control,undefined,"nothing to press while it runs down");}
  assert.ok(lead(cold).every(id=>id==="APUStartBtn"));
  // On ground power with an APU that gives none, the cable may not go yet.
  operate(s,"APUGenBtn");if(s.externalConnected){operate(s,"ExtPwrBtn");assert.equal(power(s).control,"APUGenBtn");}
  const running=readyToLeave();for(const id of ["Gen1Btn","Gen2Btn"])operate(running.s,id);
  assert.match(power(running.s).text,/1 號引擎運轉中/);assert.deepEqual(lead(running),["Gen1Btn"]);
  // On the runway as well: nobody takes off with dark displays.
  const dark=lineUp();for(const id of ["Gen1Btn","Gen2Btn","BatteryBtn1","BatteryBtn2"])if(id.startsWith("Gen")||dark.s.batteries[+id.at(-1)-1])operate(dark.s,id);
  assert.match(startTakeoff(dark.s),/^還不能起飛：1 號引擎運轉中，但沒有供電/);wait(dark,1);assert.ok(openNeeds(dark.s).some(n=>n.text==="1 號慣性系統沒有電源"));
});
test("the altitude is selected above the end of the climb before the tractor pushes",()=>{
  const flight=readyToLeave(),{s}=flight;
  for(const feet of [1000,3000]){adjustFcu(s,"altitude",feet-s.altitude);assert.match(startDeparture(s),/^還不能後推：FCU 高度/);assert.equal(openNeeds(s)[0].control,"alt-sel");}
  adjustFcu(s,"altitude",3100-s.altitude);assert.deepEqual(openNeeds(s),[]);startDeparture(s);
  until(flight,atStage("coupling"),200);flight.user=null;adjustFcu(s,"altitude",-2000);wait(flight,200);
  assert.equal(s.departure.stage,"coupling");assert.equal(s.motion.way,0);assert.equal(openNeeds(s)[0].control,"alt-sel");assert.equal(heldText(s,"alt-sel"),"");
  while(openNeeds(s).length)operate(s,"alt-sel");
  untilPush(flight,70);assert.ok(s.altitude>3000);assert.match(heldText(s,"alt-sel"),/後推前/);
});
test("the fuel asked for at the stand is enough for the way to the runway",()=>{
  for(const ready of [readyToLeave,readyWithApu]){
    const flight=ready(),{s}=flight;s.fuel.kg=[750,0,750];assert.deepEqual(openNeeds(s),[]);
    startDeparture(s);until(flight,readyToGo,1800);between(totalFuel(s),1340,1400,"left for the take-off");
    assert.equal(plannedTakeoff(s).refusal,"");
  }
});
test("nobody leaves before the inertial units are really aligned, and the minutes left are named",()=>{
  const flight=readyToLeave(),{s}=flight;selectPosition(s,"IR2ModeKnb",0);wait(flight,10);selectPosition(s,"IR2ModeKnb",1);wait(flight,1);
  assert.match(startDeparture(s),/^還不能後推：2 號慣性系統校準中，還要 5:30$/);assert.equal(openNeeds(s)[0].control,undefined);
  wait(flight,329.75);assert.match(startDeparture(s),/還要 0:01$/);assert.equal(openNeeds(s).length,1);
  wait(flight,.25);assert.deepEqual(openNeeds(s),[]);startDeparture(s);assert.equal(s.departure.stage,"clearing");
});
test("a unit that is switched off after the button keeps the tractor waiting at the stand, not the aircraft at the runway",()=>{
  for(const stage of ["clearing","coupling"]){
    const flight=readyWithApu(),{s}=flight;startDeparture(s);until(flight,atStage(stage),300);flight.user=null;
    selectPosition(s,"IR3ModeKnb",0);wait(flight,8);assert.equal(openNeeds(s).find(n=>n.control==="IR3ModeKnb").position,1);
    selectPosition(s,"IR3ModeKnb",1);wait(flight,200);
    assert.equal(s.departure.stage,stage);assert.equal(s.motion.way,0);assert.match(openNeeds(s)[0].text,/3 號慣性系統校準中，還要 2:1\d/);
    untilPush(flight,390);assert.ok(alignedUnits(s),"it moves only when all are aligned");
  }
});
test("a unit switched off on the way: the aircraft goes to the holding position and waits there for the alignment",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,atStage("taxi"),900);wait(flight,60);
  flight.user=null;selectPosition(s,"IR1ModeKnb",0);wait(flight,20);assert.equal(stopReason(s),"");assert.ok(s.motion.groundSpeed>1);
  selectPosition(s,"IR1ModeKnb",1);wait(flight,30);assert.ok(s.inertial[0].elapsed<=.25,"no alignment while it moves");
  until(flight,atStage("holding"),600);wait(flight,60);
  assert.ok(arrivedAt(s,"hold"));assert.match(openNeeds(s)[0].text,/1 號慣性系統校準中/);
  const waited=until(flight,atStage("askLineUp"),400);between(waited,260,335,"alignment");assert.ok(alignedUnits(s));
  assert.ok(irNavigates(s,1));
});
test("vehicles, open doors and the power cable are away before the tractor comes; nobody taxies without engines",()=>{
  const flight=readyWithApu(),{s}=flight;flight.user=follower({starts:false});
  requestService(s,"stairs");wait(flight,120);
  assert.ok(s.doors.L1>0||s.ground.services.stairs);
  assert.deepEqual(openNeeds(s),[]);startDeparture(s);wait(flight,3);
  assert.equal(s.departure.stage,"clearing");
  until(flight,atStage("coupling"),400);
  assert.ok(!s.ground.services.stairs&&!s.ground.services.power&&!s.externalConnected&&Object.values(s.doors).every(d=>d===0));
  assert.equal(s.ground.startClearance,true);
  // Without running engines the tractor keeps holding it and it says why.
  untilPush(flight);flight.user=null;until(flight,atStage("pushed"),500);wait(flight,20);
  assert.equal(stageText(s),"後推完成：請設定停留煞車");operate(s,"ParkBrk");
  assert.match(openNeeds(s)[0].text,/2 號引擎/);wait(flight,60);assert.equal(stageText(s),"後推完成：請啟動引擎","nobody is starting one");
  assert.deepEqual([s.departure.stage,s.departure.tug],["pushed","attached"]);assert.ok(arrivedAt(s,"pushEnd"));
});
test("the tractor comes only to an aircraft with its parking brake set, and waits before it if it is released on the way",()=>{
  const flight=readyToLeave(),{s}=flight,asksForBrake=()=>assert.deepEqual(openNeeds(s).map(n=>n.control),["ParkBrk"]);flight.user=null;
  operate(s,"ParkBrk");assert.equal(s.parkingBrake,false);startDeparture(s);
  wait(flight,120);assert.deepEqual([s.departure.stage,s.departure.tug],["clearing","away"]);asksForBrake();
  operate(s,"ParkBrk");until(flight,atStage("cabinReady"),1);operate(s,"ParkBrk");
  wait(flight,60);assert.deepEqual([s.departure.stage,s.departure.tug],["cabinReady","away"]);asksForBrake();
  // The page holds the lever from now on; an older save may still come with a released brake.
  operate(s,"ParkBrk");until(flight,atStage("coupling"),1);operate(s,"ParkBrk");
  wait(flight,200);assert.deepEqual([s.departure.stage,s.departure.seconds,s.motion.way],["coupling",tugPlan(OUR_STAND).brakeUntil,0]);asksForBrake();
  assert.deepEqual(departureProcedures(s),[],"nothing goes on by itself, so there is nothing to speed up");
  operate(s,"ParkBrk");between(until(flight,atStage("askPushback"),100),89,90,"the rest of the work");assert.equal(s.parkingBrake,true,"it stays set");
});
test("until it pushes, the tractor waits for the brake and for everything else that was right at the button",()=>{
  const flight=readyToLeave(),{s}=flight;flight.user=null;startDeparture(s);until(flight,atStage("coupling"),400);
  const {brakeUntil,seconds:{coupling}}=tugPlan(OUR_STAND),asked=()=>openNeeds(s).map(n=>n.control);
  operate(s,"ParkBrk");adjustFcu(s,"altitude",-3000);wait(flight,60);
  assert.deepEqual(asked(),["ParkBrk","alt-sel"]);assert.equal(s.departure.seconds,brakeUntil);
  operate(s,"ParkBrk");wait(flight,5);operate(s,"ParkBrk");assert.deepEqual(asked(),["ParkBrk","alt-sel"],"connected, but the chocks are not away");
  operate(s,"ParkBrk");wait(flight,200);assert.equal(s.departure.stage,"coupling");assert.ok(s.departure.seconds>coupling);
  adjustFcu(s,"altitude",3000);wait(flight,.5);assert.equal(s.departure.stage,"askPushback");
});
test("the parking brake cannot be released before the chocks are away, and nothing moves before it is released",()=>{
  const flight=readyToLeave(),{s}=flight;assert.equal(heldText(s,"ParkBrk"),"");flight.user=null;startDeparture(s);
  for(const id of ["coupling","askPushback","confirmPush"]){until(flight,atStage(id),300);assert.match(heldText(s,"ParkBrk"),/輪擋還沒拿走/,id);}
  wait(flight,20);assert.equal(s.departure.stage,"confirmPush","only the beacon is missing");assert.deepEqual(openNeeds(s).map(n=>n.control),["BeaconLtSwtch"]);
  assert.equal(s.departure.chocks,true);selectPosition(s,"BeaconLtSwtch",1);until(flight,atStage("chocks"),1);
  assert.match(heldText(s,"ParkBrk"),/輪擋還沒拿走/);assert.equal(startBlockedBy(s,0)!==""&&startBlockedBy(s,1)!=="",true,"somebody is beside the main wheels");
  s.parkingBrake=false;assert.equal(heldText(s,"ParkBrk"),"","setting it is always possible");s.parkingBrake=true;
  until(flight,()=>!s.departure.chocks,30);assert.equal(s.departure.stage,"chocks","they walk away with them");
  for(const t of [20,31]){until(flight,()=>s.departure.seconds>=t,20);assert.equal(s.departure.stage,"chocks");assert.match(heldText(s,"ParkBrk"),/等耳機員回報/,"at "+t);assert.deepEqual(openNeeds(s),[]);}
  until(flight,atStage("brakesOff"),30);assert.equal(heldText(s,"ParkBrk"),"");assert.equal(startBlockedBy(s,0),"");
  wait(flight,60);assert.deepEqual([s.departure.stage,s.motion.way],["brakesOff",0]);assert.deepEqual(openNeeds(s).map(({control,position})=>[control,position]),[["ParkBrk",0]]);
  assert.match(openNeeds(s)[0].text,/輪擋已拿走/);operate(s,"ParkBrk");between(until(flight,atStage("pushback"),10),2.5,3.6,"said, then pushed");
  wait(flight,60);assert.ok(s.motion.way>50,"moves");
});
test("what the crew says fits what is so: by stage, in order, and nothing is reported that is not done",()=>{
  for(const [id,lines] of Object.entries(WORDS.CREW)){
    assert.ok(STAGES.some(stage=>stage.id===id),id);assert.ok(lines[0][0]<=9,id);
    lines.forEach(([from,who,text],i)=>{assert.ok(!i||from>lines[i-1][0]);assert.match(who+text,/^[\u4e00-\u9fff，]+？?$/);});
  }
  const flight=readyWithApu(),{s}=flight,heard=[];startDeparture(s);
  until(flight,atStage("pushed"),900,()=>{
    const {detail:said}=departureView(s),detail=said.replace(/^.*檢查單[^副]*/,"");if(!detail.includes("：「")||heard.at(-1)===detail)return;
    heard.push(detail);
    if(/機長.*已設定/.test(detail))assert.equal(s.parkingBrake,true);
    if(/輪擋已拿走/.test(detail))assert.equal(s.departure.chocks,false);
    if(/機長.*已放開/.test(detail))assert.equal(s.parkingBrake,false);
    if(/已預位/.test(detail))assert.ok(Object.values(s.doors).every(d=>d===0));
  });
  assert.deepEqual(heard.map(text=>text.split("：")[0]),["座艙長","機長","耳機員","機長","副機長","機長","耳機員","耳機員","機長","機長","機長","耳機員","機長","耳機員"],"at the end those before each engine start");
});
test("a door, the stairs or the cable that comes back only delays the departure, and it says what it waits for",()=>{
  const disturb={
    door:flight=>{operateDoor(flight.s,"L1");wait(flight,20);operateDoor(flight.s,"L1");},
    openDoor:({s})=>operateDoor(s,"R1"),
    stairs:({s})=>requestService(s,"stairs"),
    stairsCancelled:flight=>{requestService(flight.s,"stairs");wait(flight,2);requestService(flight.s,"stairs");},
    cable:({s})=>requestService(s,"power"),
    fuelling:({s})=>requestService(s,"fuelling")
  };
  const ready=readyWithApu(),plain=JSON.stringify(ready.s);
  for(const [name,act] of Object.entries(disturb))for(const at of ["clearing","cabinReady","coupling","askPushback","confirmPush","chocks","brakesOff"]){
    const flight=moving(JSON.parse(plain)),{s}=flight,what=name+" while "+at;s.inertial=ready.s.inertial;
    flight.user=follower({starts:false});startDeparture(s);until(flight,atStage(at),300);wait(flight,1);
    assert.equal(s.departure.stage,at);
    act(flight);
    let silent=0;
    until(flight,atStage("pushback"),500,()=>{if(s.departure.stage==="clearing"&&!openNeeds(s).length)silent+=.02;});
    assert.ok(silent<=.5,what+": waits without a word for "+silent+" s");
    // Never a move with the cable, a vehicle or an open door.
    until(flight,atStage("pushed"),200,()=>{
      if(s.motion.groundSpeed>0)assert.ok(!s.externalConnected&&!s.ground.services.power&&!s.ground.services.stairs&&!s.ground.services.fuelling&&Object.values(s.doors).every(d=>d===0),what);
    });
  }
});
test("whoever is called although the aircraft leaves makes the tractor stop at once",()=>{
  for(const [id,text] of [["stairs",/登機梯還在飛機旁/],["power",/外部電源線還接著/]]){
    const flight=readyWithApu(),{s}=flight;assert.equal(standRefusal(s),"");flight.user=null;
    startDeparture(s);assert.match(standRefusal(s),/不能再呼叫/);
    untilPush(flight);wait(flight,30);assert.ok(s.motion.groundSpeed>1);
    const at=s.motion.way;requestService(s,id);wait(flight,8);
    assert.match(stopReason(s),text);assert.match(stopReason(s),/航機拖車停下$/);assert.equal(s.motion.groundSpeed,0);assert.ok(s.motion.way-at<4,id+" rolls on for "+(s.motion.way-at)+" m");
    requestService(s,id);until(flight,atStage("pushed"),400);assert.notEqual(standRefusal(s),"");
  }
});
test("the engines are started during the push-back while the tractor holds the aircraft",()=>{
  const flight=readyWithApu(),{s}=flight;flight.user=null;startDeparture(s);
  assert.equal(heldByTractor(s),false);untilPush(flight);wait(flight,3);
  assert.equal(heldByTractor(s),true);assert.equal(s.parkingBrake,false);
  assert.equal(openStartCheck(s),undefined,"the tractor takes the place of the parking brake");
  selectPosition(s,"eng_mode",2);wait(flight,5);assert.doesNotMatch(operate(s,"Rcutoff"),/注意/); // after the answer, see start-talk.test.mjs
  until(flight,s2=>engineRunning(s2,1),70);operate(s,"Lcutoff");
  until(flight,s2=>engineRunning(s2,0)&&engineRunning(s2,1),70,()=>{assert.equal(stopReason(s),"");});
  assert.ok(["pushback","pushed"].includes(s.departure.stage));
  until(flight,atStage("pushed"),60);
  if(engineRunning(s,0)){operate(s,"ParkBrk");assert.equal(stageText(s),"後推完成，航機拖車準備脫離");operate(s,"ParkBrk");}
  wait(flight,30);assert.equal(s.departure.stage,"pushed");
  operate(s,"ParkBrk");until(flight,atStage("uncoupling"),1);assert.equal(heldByTractor(s),false);
  // The steps after the start in their order; released meanwhile, the brake is asked for first.
  until(flight,atStage("afterStart"),90);assert.equal(stageText(s),"準備滑行：還有 4 項");
  assert.deepEqual(openNeeds(s).map(n=>n.control),["eng_mode","APUBleedBtn","APUMasterBtn","FlapsLever"]);
  operate(s,"ParkBrk");assert.equal(openNeeds(s)[0].control,"ParkBrk");assert.equal(s.motion.groundSpeed,0);
  wait(flight,100);assert.equal(s.departure.stage,"afterStart");
});
test("a brake that is released too early keeps the tractor's crew at the aircraft",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,atStage("uncoupling"),500);flight.user=null;
  operate(s,"ParkBrk");wait(flight,120);assert.equal(s.departure.stage,"uncoupling");assert.match(openNeeds(s)[0].text,/停留煞車/);
  operate(s,"ParkBrk");wait(flight,.5);assert.equal(s.departure.stage,"afterStart");wait(flight,10);assert.equal(s.departure.stage,"askTaxi","the lights are asked for only once the tower has answered");
});
test("in the push-back and while taxiing it stops for an open door, the brake and the user, and goes on from there",()=>{
  const flight=readyToLeave(),{s}=flight,m=s.motion;startDeparture(s);
  for(const [stage,words,brake] of [["pushback",/航機拖車/,.3],["taxi",/飛機/,.4]]){
    until(flight,atStage(stage),600);wait(flight,40);assert.ok(m.groundSpeed>1);
    let hardest=0;
    const stopped=()=>{wait(flight,30,()=>{hardest=Math.max(hardest,Math.abs(m.accel));});assert.equal(m.groundSpeed,0);assert.equal(needsFrames(s),false,"nothing to be drawn");return m.way;};
    const goesOn=at=>{wait(flight,25);assert.ok(m.way>at+5&&stopReason(s)==="");};
    assert.match(haltTaxi(s),words);let at=stopped();assert.match(stopReason(s),/已停下/);assert.equal(stageText(s),stopReason(s));assert.equal(startDeparture(s),stopReason(s),"never says that it moves");wait(flight,20);assert.equal(m.way,at);
    assert.match(resumeTaxi(s),/繼續/);assert.equal(needsFrames(s),true);goesOn(at);
    operate(s,"ParkBrk");at=stopped();assert.match(stageText(s),/^停留煞車已設定，.*停下$/);assert.match(resumeTaxi(s),/停留煞車/,"and says why it does not go on");
    operate(s,"ParkBrk");goesOn(at);
    s.doors.L1=1;s.doorTargets.L1=1;at=stopped();assert.match(stopReason(s),/左前登機門打開了/);
    s.doors.L1=0;s.doorTargets.L1=0;goesOn(at);
    assert.ok(hardest<=brake+1e-6,"brakes "+hardest);
  }
  until(flight,atStage("lineUp"),1500);
  assert.ok(haltTaxi(s).includes("沒有在移動"));assert.equal(s.departure.stoppedByUser,false);
});
test("an engine that stops while taxiing: a smooth stop until both run again",()=>{
  for(const engines of [["Lcutoff"],["Rcutoff"],["Lcutoff","Rcutoff"]]){
    const flight=readyWithApu(),{s}=flight,m=s.motion;startDeparture(s);until(flight,atStage("taxi"),900);wait(flight,60);flight.user=null;
    const speed=m.groundSpeed;assert.ok(speed>3);for(const id of engines)operate(s,id);
    let seconds=0;wait(flight,25,()=>{if(m.groundSpeed>0)seconds+=.02;});
    assert.equal(m.groundSpeed,0);between(seconds,speed/.4-1.5,speed/.4+.5,"braking");assert.match(stopReason(s),new RegExp((engines[0]==="Lcutoff"?1:2)+" 號引擎停了，飛機停下"));
    // Air from the APU, or from the other engine through the cross-bleed valve.
    if(!s.apuAvailable){operate(s,"APUMasterBtn");operate(s,"APUStartBtn");until(flight,()=>s.apuAvailable,120);}
    operate(s,"APUBleedBtn");selectPosition(s,"XbleedKnb",2);selectPosition(s,"eng_mode",2);
    until(flight,()=>engines.every(id=>s.engines[id==="Lcutoff"?0:1].n2<10),60);
    const at=m.way;for(const id of engines){operate(s,id);until(flight,()=>engineRunning(s,id==="Lcutoff"?0:1),80,()=>{assert.equal(m.way,at);});}
    wait(flight,30);assert.ok(m.way>at+10,engines+"");
  }
});
test("a stopped engine keeps the tractor at the aircraft",()=>{
  const flight=readyToLeave(),{s}=flight;flight.user=null;startDeparture(s);untilPush(flight);wait(flight,30);operate(s,"Lcutoff");
  wait(flight,5);assert.ok(s.motion.groundSpeed>1,"it is pushed, not driven");
  until(flight,atStage("pushed"),200);operate(s,"ParkBrk");wait(flight,60);assert.equal(s.departure.stage,"pushed");assert.match(openNeeds(s)[0].text,/1 號引擎/);
});
test("a taxi that is saved, loaded and run at another speed ends in the same place at the same moment",()=>{
  const a=readyToLeave();startDeparture(a.s);until(a,atStage("taxi"),900);wait(a,40);
  const b={...JSON.parse(JSON.stringify({s:a.s,clock:a.clock})),told:[],user:null};setGoal(b.clock,4,true);
  b.s.inertial=a.s.inertial;wait(a,60);
  const steps=stepsOf(b);while(b.clock.ticks<a.clock.ticks)passFrame(b.clock,1/50,steps);
  assert.equal(b.clock.ticks,a.clock.ticks);assert.equal(a.s.departure.stage,"taxi");
  assert.deepEqual(JSON.parse(JSON.stringify(b.s)),JSON.parse(JSON.stringify(a.s)));
});
test("nobody passes the holding position without being told to",()=>{
  const flight=moving(),{s}=flight;let farthest=0;
  driveTo(s,"hold");wait(flight,900,()=>{farthest=Math.max(farthest,s.motion.way);});
  assert.equal(farthest,routeGoal("hold"));assert.equal(s.motion.phase,"standing");
});
test("the take-off begins by itself after ten seconds in which everything was ready, or it waits",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,readyToGo,1800);
  assert.equal(stageText(s),"已對正跑道 10，10 秒後自動起飛");wait(flight,8);assert.equal(s.departure.stage,"lineUp");assert.match(stageText(s),/，2 秒後/);flight.user=null;
  operate(s,"BeaconLtSwtch");wait(flight,60);assert.equal(s.departure.stage,"lineUp");assert.match(openNeeds(s)[0].text,/防撞燈/);
  operate(s,"BeaconLtSwtch");wait(flight,9);assert.equal(s.departure.stage,"lineUp","the seconds begin again");
  assert.match(holdTakeoff(s),/不會自動起飛/);wait(flight,300);assert.equal(s.departure.stage,"lineUp");assert.match(stageText(s),/準備好就按/);
  assert.match(rejectTakeoff(s),/現在不能/);
  operate(s,"Lcutoff");assert.match(startTakeoff(s),/^還不能起飛：1 號引擎/);assert.equal(s.motion.groundSpeed,0);
  const second=readyToLeave();startDeparture(second.s);until(second,readyToGo,1800);
  assert.equal(until(second,atStage("takeoff"),20),10);
  assert.equal(holdTakeoff(second.s),stageText(second.s));assert.equal(second.s.departure.held,false,"too late to hold it");
});
test("the parking brake on the runway holds the take-off until the user presses, also when it is released again",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,readyToGo,1800);wait(flight,7);
  selectPosition(s,"ParkBrk",1);wait(flight,.5);assert.equal(s.departure.held,true);assert.match(flight.told.at(-1),/不會自動起飛/);assert.match(stageText(s),/準備好就按/);
  wait(flight,60);assert.deepEqual([s.departure.stage,s.parkingBrake,s.motion.groundSpeed],["lineUp",true,0],"nobody releases it");
  selectPosition(s,"ParkBrk",0);wait(flight,60);assert.equal(s.departure.stage,"lineUp");
  selectPosition(s,"ParkBrk",1);assert.equal(startTakeoff(s),"起飛中");wait(flight,20);assert.ok(!s.parkingBrake&&s.motion.groundSpeed>5);
});
test("an open door keeps the aircraft from the runway and from the take-off, and only a waiting aircraft begins one",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,atStage("holding"),1500);s.doors.R4=1;s.doorTargets.R4=1;
  wait(flight,60);assert.deepEqual([s.departure.stage,openNeeds(s).map(n=>n.text)],["holding",["艙門還沒有全部關閉"]]);
  s.doors.R4=0;s.doorTargets.R4=0;until(flight,atStage("lineUp"),300);s.doors.R4=1;s.doorTargets.R4=1;
  assert.match(startTakeoff(s),/^還不能起飛：艙門/);wait(flight,60);assert.equal(s.departure.stage,"lineUp");
  const {plan}=plannedTakeoff(s),way=s.motion.way;assert.ok(plan);
  s.motion.way=way-1;assert.equal(beginTakeoff(s,plan),false,"not at the line-up yet");s.motion.way=way;
  s.motion.groundSpeed=1;assert.equal(beginTakeoff(s,plan),false,"still moving");s.motion.groundSpeed=0;
  assert.equal(beginTakeoff(s,plan),true);assert.equal(beginTakeoff(s,plan),false,"it rolls already");
});
test("surfaces that are stuck without pressure say so and lead to the pump",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,atStage("holding"),1500);const {user}=flight;flight.user=null;
  const now=()=>openNeeds(s).map(n=>[n.text.match(/縫翼或襟翼沒有液壓|擾流板沒有液壓|縫翼與襟翼還沒有到位|擾流板收回中|手柄還沒有收好/)?.[0],n.control]);
  selectPosition(s,"SpdBrk",2);wait(flight,3);assert.deepEqual(now(),[["手柄還沒有收好","SpdBrk"]]);
  for(const id of ["YellowEngPump","PTU2"])operate(s,id);wait(flight,30);selectPosition(s,"SpdBrk",0);wait(flight,10);
  assert.ok(s.spoilers[1]>0&&s.spoilers[2]===0);assert.deepEqual(now(),[["擾流板沒有液壓","YellowEngPump"]]);
  operate(s,"YellowEngPump");assert.deepEqual(now(),[["擾流板沒有液壓",undefined]],"pressure builds up");
  wait(flight,6);assert.deepEqual(now().filter(([text])=>/液壓/.test(text)),[]);
  // The third pair hangs on the blue system, whose pump is electric: without AC BUS 1 nothing comes back by waiting.
  selectPosition(s,"SpdBrk",2);wait(flight,5);for(const id of ["BusTieBtn","Gen1Btn"])operate(s,id);wait(flight,30);selectPosition(s,"SpdBrk",0);wait(flight,10);
  const stuck=()=>openNeeds(s).find(({text})=>/擾流板沒有液壓/.test(text));assert.deepEqual([stuck()?.control,/GEN 1/.test(stuck()?.text)],["Gen1Btn",true]);
  operate(s,"Gen1Btn");wait(flight,20);assert.equal(stuck(),undefined);operate(s,"BusTieBtn");
  flight.user=user;until(flight,readyToGo,300);holdTakeoff(s);flight.user=null;
  for(const id of ["GreenEngPump2","YellowEngPump"])operate(s,id);wait(flight,30);selectPosition(s,"FlapsLever",2);wait(flight,60);
  // The blue system moves the slats alone, so only the flaps are stuck.
  assert.deepEqual(now(),[["縫翼或襟翼沒有液壓","GreenEngPump2"]]);
  operate(s,"GreenEngPump2");wait(flight,5);assert.deepEqual(now(),[["縫翼與襟翼還沒有到位",undefined]]);
  until(flight,s2=>!openNeeds(s2).length,60);
  // Without green and blue the slats are stuck: either system would do, green is asked for first.
  for(const id of ["GreenEngPump2","BlueElecPump"])operate(s,id);wait(flight,30);selectPosition(s,"FlapsLever",1);wait(flight,30);
  assert.equal(s.slats,22);assert.deepEqual(now(),[["縫翼或襟翼沒有液壓","GreenEngPump2"]]);operate(s,"GreenEngPump2");until(flight,s2=>!openNeeds(s2).length,60);
});
test("the plan of the take-off is there before the roll, says why there is none, and is frozen then",()=>{
  const flight=lineUp(),{s}=flight,{plan,refusal}=plannedTakeoff(s);assert.equal(refusal,"");assert.deepEqual([plan.v1,plan.flaps,plan.wet],[135,1,false]);
  selectPosition(s,"FlapsLever",2);assert.equal(plannedTakeoff(s).plan.flaps,2);
  for(const lever of [0,4]){selectPosition(s,"FlapsLever",lever);assert.deepEqual([plannedTakeoff(s).plan,/襟翼/.test(plannedTakeoff(s).refusal)],[null,true]);assert.match(startTakeoff(s),/襟翼/);}
  selectPosition(s,"FlapsLever",1);const kg=s.fuel.kg;s.fuel.kg=[400,0,400];assert.match(plannedTakeoff(s).refusal,/燃油/);assert.match(startTakeoff(s),/燃油/);
  s.fuel.kg=kg;wait(flight,40);setWeather(s.departure,"rain");startTakeoff(s);assert.equal(s.motion.plan.wet,true);
  const flown=JSON.stringify(s.motion.plan);setWeather(s.departure,"clear");wait(flight,20);
  assert.equal(JSON.stringify(plannedTakeoff(s).plan),flown);assert.equal(JSON.stringify(s.motion.plan),flown);
});
test("the weather decides the plan and where the climb ends",()=>{
  assert.deepEqual(Object.keys(WEATHER).sort(),Object.keys(WEATHERS).sort());
  const departure=initialDeparture();assert.equal(setWeather(departure,"toString"),false);assert.equal(setWeather(departure,"snow"),false);assert.deepEqual(departure,initialDeparture());
  for(const [id,feet,end] of [["clear",3000,/3,000 呎/],["few",3000,/3,000 呎/],["scattered",3000,/3,000 呎/],["broken",3000,/3,000 呎/],["cloudy",2500,/雲中/],["rain",1800,/雲中/],["fog",197,/雲中/]]){
    const flight=lineUp(),{s}=flight;assert.equal(setWeather(s.departure,id),true);startTakeoff(s);until(flight,atStage("over"),300);
    between(s.motion.height/.3048,feet-1,feet+4,id);assert.match(endText(s),end);assert.equal(s.motion.plan.wet,WEATHERS[id].rain>0||id==="fog");
    returnToStand(s);assert.deepEqual(s.departure.conditions,WEATHER[id],"the weather stays");
  }
});
test("giving up on the runway ends the demonstration there, and the systems go on",()=>{
  const flight=lineUp(),{s}=flight;selectPosition(s,"FlapsLever",2);wait(flight,30);setWeather(s.departure,"rain");startTakeoff(s);
  assert.equal(s.motion.plan.flaps,2);wait(flight,25);assert.match(rejectTakeoff(s),/放棄起飛/);until(flight,atStage("over"),90);
  assert.equal(s.motion.phase,"stopped");assert.match(endText(s),/前方還有 1\d{3} 公尺/);assert.deepEqual([timeStops(s),needsFrames(s)],[false,false]);
  const motion=JSON.stringify({...s.motion,thrust:0}),fuel=totalFuel(s);operate(s,"APUMasterBtn");operate(s,"APUStartBtn");operate(s,"ParkBrk");wait(flight,130);
  assert.equal(JSON.stringify({...s.motion,thrust:0}),motion,"only the movement stopped");assert.ok(s.apuAvailable&&s.parkingBrake&&totalFuel(s)<fuel);
  assert.deepEqual(s.spoilers,[50,50,50,50,50],"they stay out");
  takeoffAgain(s);assert.deepEqual([s.departure.stage,s.flapLever,s.flaps,s.spoilers,openNeeds(s).length],["lineUp",2,15,[0,0,0,0,0],0]);
});
test("an engine master in the roll: before V1 it gives up by itself, after V1 it flies on, without any it ends",()=>{
  for(const [knots,engines,end] of [[80,["Lcutoff"],/跑道上停下/],[139,["Rcutoff"],/3,000 呎/],[60,["Lcutoff","Rcutoff"],/跑道上停下/]]){
    const flight=lineUp(),{s}=flight;let cut=false;startTakeoff(s);
    until(flight,atStage("over"),400,()=>{if(!cut&&s.motion.airspeed/.5144>=knots){cut=true;for(const id of engines)operate(s,id);}});
    assert.match(endText(s),end,knots+" kt");
  }
  const flight=lineUp(),{s}=flight;startTakeoff(s);until(flight,()=>s.motion.height>200,120);operate(s,"Lcutoff");operate(s,"Rcutoff");until(flight,atStage("over"),2);
  assert.equal(endText(s),"示範結束：沒有推力");assert.equal(timeStops(s),true);
});
test("the way back to the stand is open from everywhere, and the next departure is a whole one",()=>{
  const flight=readyToLeave(),{s}=flight;
  for(const stage of ["coupling","pushback","uncoupling","taxi","liningUp","lineUp"]){
    startDeparture(s);until(flight,atStage(stage),1500);wait(flight,3);returnToStand(s);
    assert.deepEqual([s.motion,s.departure],[initialMotion(),initialDeparture()],stage);assert.equal(standRefusal(s),"");assert.equal(s.parkingBrake,true);
    wait(flight,5);assert.ok(onStand(s)&&s.motion.groundSpeed===0);assert.deepEqual(openNeeds(s),[],stage);
  }
});
test("controls that may not move say why, and after the end only light and display pages answer",()=>{
  const flight=readyToLeave(),{s}=flight,ids=CONTROLS.map(c=>c.id),held=()=>ids.filter(id=>heldText(s,id));
  assert.deepEqual(held(),[]);startDeparture(s);until(flight,atStage("coupling"),200);assert.deepEqual(held(),["ParkBrk"]);
  assert.match(heldText(s,"ParkBrk"),/輪擋/);untilPush(flight);assert.deepEqual(held(),["alt-sel"]);until(flight,atStage("taxi"),400);assert.deepEqual(held(),["alt-sel"]);
  until(flight,atStage("takeoff"),900);assert.deepEqual(held().sort(),["FlapsLever","ParkBrk","SpdBrk","alt-sel","spd-sel"].sort());
  until(flight,()=>s.motion.height>100,120);assert.match(heldText(s,"ap1"),/不能解除/);
  until(flight,atStage("over"),300);
  assert.deepEqual(ids.filter(id=>!heldText(s,id)).sort(),CONTROLS.filter(c=>["light","ecam"].includes(c.group)).map(c=>c.id).sort());
});
test("the aircraft stands exactly on the stand until it is called",()=>{
  const flight=moving(),{s}=flight,before=JSON.stringify(s.motion);wait(flight,30);
  const {thrust,...rest}=s.motion,{thrust:_,...first}=JSON.parse(before);
  assert.deepEqual(rest,first);assert.ok(thrust[0]>8200&&thrust[0]<8300,"idle thrust "+thrust[0]);
  assert.equal(s.motion.heading,parkedAt(OUR_STAND).heading);
  assert.equal(advanceDeparture(s,1),"");assert.equal(stageOf(s).id,"parked");
});
test("every stage has its words, and the notes say what is simplified",()=>{
  assert.equal(new Set(STAGES.map(x=>x.id)).size,STAGES.length);
  for(const {id} of STAGES)assert.match(WORDS.STAGE_TEXT[id],/[\u4e00-\u9fff]/,id);
  const sentences=value=>typeof value==="function"?[value("1","2:00")]:typeof value==="string"?[value]:Object.values(value).flatMap(sentences);
  for(const [name,value] of Object.entries(WORDS))for(const text of sentences(value))assert.match(text,/[\u4e00-\u9fff]/,name);
  for(const key of ["push","taxi","takeoff","path"])assert.match(WORDS.NOTES[key],/示意/);
  assert.match(WORDS.NOTES.takeoff,/不是認證的自動飛行系統/);
  assert.match(WORDS.stoppedText(620),/還有 620/);assert.match(WORDS.stoppedText(-30),/超出跑道盡頭 30/);
});
