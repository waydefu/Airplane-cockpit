// SPDX-License-Identifier: GPL-2.0-only
// From stand 88 into the climb, with everything that has to be ready before the aircraft may move.
import test from "node:test";
import assert from "node:assert/strict";
import {OUR_STAND} from "../src/airport-logic.mjs";
import {parkedAt} from "../src/aircraft-size-logic.mjs";
import {controlById} from "../src/controls.mjs";
import {passFrame,setGoal,skip} from "../src/clock-logic.mjs";
import {NOTES,STAGES,advanceDeparture,fastestTime,heldByTractor,initialDeparture,openNeeds,rejectTakeoff,returnToStand,standRefusal,startDeparture,startTakeoff,stageOf,takeoffAgain,timeStops,toggleTow,towStop} from "../src/departure-logic.mjs";
import {arrivedAt,initialMotion,onStand,towGoal,towTo} from "../src/motion-logic.mjs";
import {engineRunning} from "../src/engine-logic.mjs";
import {openStartCheck} from "../src/start-checks-logic.mjs";
import {initialState,operate,operateDoor,requestService,selectPosition} from "../src/sim.mjs";
import {lineUp,atStage,moving,readyToLeave,stepsOf,until} from "./motion-kit.mjs";

const wait=(flight,seconds,each)=>skip(flight.clock,seconds,stepsOf(flight,each));

test("the whole way: push-back, tow, line-up, take-off, again, and back to the stand",()=>{
  const flight=readyToLeave(),{s}=flight,seen=[],times={};
  assert.deepEqual(openNeeds(s),[]);assert.equal(startDeparture(s),"地勤撤離車輛、關閉艙門、拔除電源線");
  const note=()=>{const id=s.departure.stage;if(seen.at(-1)!==id)seen.push(id);times[id]=(times[id]||0)+.02;};
  const total=until(flight,atStage("lineUp"),1800,note);
  assert.deepEqual(seen,["clearing","askPushback","coupling","pushback","reversing","towing","holding","askLineUp","liningUp","uncoupling","lineUp"]);
  assert.ok(times.pushback>90&&times.pushback<130,"push-back "+times.pushback);
  assert.ok(times.towing>280&&times.towing<480,"tow "+times.towing);
  assert.ok(total>600&&total<1200,"whole way "+total);
  assert.deepEqual([s.parkingBrake,s.departure.tug,s.departure.chocks,s.motion.groundSpeed],[true,"away",false,0]);
  assert.ok(arrivedAt(s,"lineUp")&&Math.abs(s.motion.v)<.5&&Math.abs(s.motion.heading-2*Math.PI)<.5*Math.PI/180);
  assert.equal(startTakeoff(s),"等待塔台許可起飛");
  until(flight,atStage("over"),300);
  assert.equal(s.motion.phase,"ended");assert.ok(s.motion.height>900);
  const atEnd=JSON.stringify(s);wait(flight,600);assert.equal(JSON.stringify(s),atEnd,"picture, engines and fuel stand still");
  takeoffAgain(s);flight.clock.paused=false;
  assert.deepEqual([s.departure.stage,s.motion.height,s.flapLever,s.flaps,s.motion.gear,openNeeds(s).length],["lineUp",0,1,10,1,0]);
  startTakeoff(s);until(flight,s2=>s2.motion.height>100,200);
  returnToStand(s);
  assert.ok(onStand(s));assert.deepEqual(s.motion,initialMotion());assert.deepEqual(s.departure,initialDeparture());
  assert.equal(s.parkingBrake,true);assert.ok(Math.abs(s.engines[0].n1-20.1)<1e-9);
});
test("what is missing is named with the control that helps",()=>{
  const flight=moving(initialState()),{s}=flight;
  assert.match(startDeparture(s),/^還不能.*電力/);assert.equal(s.departure.stage,"parked");
  const ids=openNeeds(s).map(n=>n.control);
  assert.deepEqual(ids,["APUMasterBtn","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","BeaconLtSwtch"]);
  for(const {needs=[]} of STAGES)for(const {text,control,position} of needs){
    const words=typeof text==="function"?text(s):text;assert.equal(typeof words,"string");assert.ok(words.length>5);
    if(control)assert.ok(controlById(control),control);
    if(position!==undefined)assert.ok(controlById(control).positions[position],control+" "+position);
  }
  const attitude=readyToLeave().s;selectPosition(attitude,"IR2ModeKnb",2);
  assert.deepEqual(openNeeds(attitude).map(n=>n.control),["IR2ModeKnb"],"attitude alone does not lead to the runway");
  // NAV alone is not enough either: it says how long the alignment still takes, and that nothing has to be pressed.
  selectPosition(attitude,"IR2ModeKnb",1);wait({...flight,s:attitude},60);
  assert.deepEqual(openNeeds(attitude),[{text:"2 號慣性系統校準中，還要 4:31",control:undefined,position:undefined}]);
  assert.equal(startDeparture(attitude),"還不能後推與牽引：2 號慣性系統校準中，還要 4:31");
  wait({...flight,s:attitude},270.75);assert.equal(openNeeds(attitude).length,1);wait({...flight,s:attitude},.25);assert.deepEqual(openNeeds(attitude),[]);
  const ready=readyToLeave().s;operate(ready,"ExtPwrBtn");
  assert.ok(ready.externalConnected?openNeeds(ready).some(n=>n.control==="ExtPwrBtn"):!openNeeds(ready).length);
});
test("vehicles, open doors and the power cable are away before the tractor comes",()=>{
  const flight=readyToLeave(),{s}=flight;
  operate(s,"Lcutoff");operate(s,"Rcutoff");operate(s,"APUMasterBtn");operate(s,"APUStartBtn");wait(flight,130);
  requestService(s,"stairs");wait(flight,120);
  assert.ok(s.doors.L1>0||s.ground.services.stairs);
  assert.deepEqual(openNeeds(s),[]);startDeparture(s);wait(flight,3);
  assert.equal(s.departure.stage,"clearing");
  until(flight,atStage("coupling"),400);
  assert.ok(!s.ground.services.stairs&&!s.ground.services.power&&!s.externalConnected&&Object.values(s.doors).every(d=>d===0));
  assert.equal(s.ground.startClearance,true);
  // Without running engines the aircraft waits before the runway and says why.
  until(flight,atStage("holding"),1500);
  assert.match(openNeeds(s)[0].text,/2 號引擎/);
  wait(flight,60);
  assert.equal(s.departure.stage,"holding");assert.ok(arrivedAt(s,"hold")&&!arrivedAt(s,"lineUp"));
});
/** Ready to leave with the engines off and the APU running. */
function readyWithoutEngines(){
  const flight=readyToLeave(),{s}=flight;
  operate(s,"Lcutoff");operate(s,"Rcutoff");operate(s,"APUMasterBtn");operate(s,"APUStartBtn");wait(flight,130);
  assert.deepEqual(openNeeds(s),[]);
  return flight;
}
test("a door, the stairs or the cable that comes back only delays the departure, and it says what it waits for",()=>{
  const disturb={
    door:flight=>{operateDoor(flight.s,"L1");wait(flight,20);operateDoor(flight.s,"L1");},
    openDoor:({s})=>operateDoor(s,"R1"),
    stairs:({s})=>requestService(s,"stairs"),
    stairsCancelled:flight=>{requestService(flight.s,"stairs");wait(flight,2);requestService(flight.s,"stairs");},
    cable:({s})=>requestService(s,"power"),
    fuelling:({s})=>requestService(s,"fuelling")
  };
  for(const [name,act] of Object.entries(disturb))for(const at of ["clearing","askPushback","coupling"]){
    const flight=readyWithoutEngines(),{s}=flight,what=name+" while "+at;
    startDeparture(s);until(flight,atStage(at),200);wait(flight,3);
    assert.equal(s.departure.stage,at);
    act(flight);
    let silent=0;
    until(flight,atStage("pushback"),500,()=>{if(s.departure.stage==="clearing"&&!openNeeds(s).length)silent+=.02;});
    assert.ok(silent<=.5,what+": waits without a word for "+silent+" s");
    // Never a move with the cable, a vehicle or an open door.
    until(flight,atStage("reversing"),200,()=>{
      if(s.motion.groundSpeed>0)assert.ok(!s.externalConnected&&!s.ground.services.power&&!s.ground.services.stairs&&!s.ground.services.fuelling&&Object.values(s.doors).every(d=>d===0),what);
    });
  }
});
test("whoever is called although the aircraft leaves makes the tractor stop at once",()=>{
  for(const [id,text] of [["stairs",/登機梯還在飛機旁/],["power",/外部電源線還接著/]]){
    const flight=readyWithoutEngines(),{s}=flight;assert.equal(standRefusal(s),"");
    startDeparture(s);assert.match(standRefusal(s),/不能再呼叫/);
    until(flight,atStage("pushback"),400);wait(flight,30);assert.ok(s.motion.groundSpeed>1);
    const at=s.motion.way;requestService(s,id);wait(flight,8);
    assert.match(towStop(s),text);assert.equal(s.motion.groundSpeed,0);assert.ok(s.motion.way-at<4,id+" rolls on for "+(s.motion.way-at)+" m");
    requestService(s,id);until(flight,atStage("reversing"),400);assert.notEqual(standRefusal(s),"");
  }
});
test("the engines are started during the push-back while the tractor holds the aircraft",()=>{
  const flight=readyWithoutEngines(),{s}=flight;operate(s,"APUBleedBtn");startDeparture(s);
  assert.equal(heldByTractor(s),false);until(flight,atStage("pushback"),400);wait(flight,3);
  assert.equal(heldByTractor(s),true);
  // The start check of the parked aircraft asks for the parking brake; that is the one point that the tractor replaces.
  assert.equal(openStartCheck(s).fix.id,"ParkBrk");
  s.parkingBrake=true;assert.equal(openStartCheck(s),undefined);s.parkingBrake=false;
  selectPosition(s,"eng_mode",2);operate(s,"Rcutoff");
  wait(flight,65);operate(s,"Lcutoff");
  until(flight,s2=>engineRunning(s2,0)&&engineRunning(s2,1),200,()=>{assert.equal(towStop(s),"");});
  until(flight,atStage("uncoupling"),1500);assert.equal(heldByTractor(s),false);
});
test("the tractor stops for an open door, the parking brake and the user, and goes on from there",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,atStage("towing"),600);wait(flight,40);
  const m=s.motion;assert.ok(m.groundSpeed>1);
  const stopped=()=>{let hardest=0;wait(flight,25,()=>{hardest=Math.min(hardest,m.accel);});assert.equal(m.groundSpeed,0);assert.ok(hardest>-.35);return m.way;};
  toggleTow(s);let at=stopped();assert.match(towStop(s),/拖車已停下/);wait(flight,20);assert.equal(m.way,at);
  toggleTow(s);wait(flight,20);assert.ok(m.way>at+20&&towStop(s)==="");
  operate(s,"ParkBrk");at=stopped();assert.match(towStop(s),/停留煞車/);
  operate(s,"ParkBrk");wait(flight,20);assert.ok(m.way>at+20);
  s.doors.L1=1;s.doorTargets.L1=1;stopped();assert.match(towStop(s),/左前登機門打開了/);
  s.doors.L1=0;s.doorTargets.L1=0;until(flight,atStage("lineUp"),1500);
  assert.ok(toggleTow(s).includes("沒有在移動"));
});
test("a tow that is saved, loaded and run at another speed ends in the same place at the same moment",()=>{
  const a=readyToLeave();startDeparture(a.s);wait(a,400);
  const b={...JSON.parse(JSON.stringify({s:a.s,clock:a.clock})),told:[]};setGoal(b.clock,4,true);
  wait(a,60);
  const steps=stepsOf(b);while(b.clock.ticks<a.clock.ticks)passFrame(b.clock,1/50,steps);
  assert.equal(b.clock.ticks,a.clock.ticks);assert.equal(a.s.departure.stage,"towing");
  assert.deepEqual(b.s,JSON.parse(JSON.stringify(a.s)));
});
test("nobody passes the holding position without being told to",()=>{
  const flight=moving(),{s}=flight;let farthest=0,hardest=0;
  towTo(s,"hold");wait(flight,900,()=>{farthest=Math.max(farthest,s.motion.way);hardest=Math.max(hardest,Math.abs(s.motion.accel));});
  assert.ok(hardest<.36,"smooth all the way, at most "+hardest+" m/s²");
  assert.equal(farthest,towGoal("hold"));assert.equal(s.motion.phase,"standing");
});
test("the aircraft stops when an engine is missing at the moment of the clearance",()=>{
  const flight=lineUp(),{s}=flight;startTakeoff(s);operate(s,"Lcutoff");wait(flight,40);
  assert.equal(s.departure.stage,"askTakeoff");assert.match(openNeeds(s)[0].text,/1 號引擎/);assert.equal(s.motion.groundSpeed,0);
  assert.match(rejectTakeoff(s),/現在不能/);
});
test("giving up on the runway ends the demonstration there",()=>{
  const flight=lineUp(),{s}=flight;selectPosition(s,"FlapsLever",2);wait(flight,30);startTakeoff(s,{wet:true});
  until(flight,atStage("takeoff"),60);assert.equal(s.motion.plan.flaps,2);assert.equal(s.motion.plan.wet,true);
  wait(flight,25);assert.match(rejectTakeoff(s),/放棄起飛/);until(flight,atStage("over"),90);
  assert.equal(s.motion.phase,"stopped");takeoffAgain(s);assert.equal(s.departure.stage,"lineUp");assert.equal(s.flapLever,2);
});
test("time runs faster only behind the tractor with running engines, and less in turns",()=>{
  const flight=readyToLeave(),{s}=flight,used=new Set();
  assert.equal(fastestTime(s),1);startDeparture(s);
  until(flight,atStage("lineUp"),1800,()=>{
    const factor=fastestTime(s);used.add(factor);
    if(factor>1)assert.equal(s.departure.stage,"towing");
    if(factor===4)assert.ok(Math.abs(s.motion.noseWheel)<.08);
  });
  assert.deepEqual([...used].sort(),[1,2,4]);
  operate(s,"Lcutoff");assert.equal(fastestTime(s),1);
});
test("the aircraft stands exactly on the stand until it is called, and the notes say what is simplified",()=>{
  const flight=moving(),{s}=flight,before=JSON.stringify(s.motion);wait(flight,30);
  const {thrust,...rest}=s.motion,{thrust:_,...first}=JSON.parse(before);
  assert.deepEqual(rest,first);assert.ok(thrust[0]>7000&&thrust[0]<8000,"idle thrust "+thrust[0]);
  assert.equal(s.motion.heading,parkedAt(OUR_STAND).heading);
  assert.match(NOTES.tow,/示意/);assert.match(NOTES.takeoff,/不是自動駕駛/);assert.match(NOTES.path,/示意/);
  assert.equal(advanceDeparture(s,1),"");assert.equal(stageOf(s).id,"parked");
  assert.equal(new Set(STAGES.map(x=>x.id)).size,STAGES.length);
});
