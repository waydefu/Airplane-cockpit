// SPDX-License-Identifier: GPL-2.0-only
// The time of the page with the smallest possible page around it: what the buttons do, what is told, and what the runner hears
// of voices and places. What it looks like is seen in tests/browser-time.mjs.
import test,{mock} from "node:test";
import assert from "node:assert/strict";
import {advanceDeparture,startDeparture} from "../src/departure-logic.mjs";
import {isMoving,needsFrames} from "../src/departure-time-logic.mjs";
import {advanceMotion} from "../src/motion-logic.mjs";
import {readyAircraft} from "../src/depart-script-logic.mjs";
import {advance,initialState,operate,operateDoor,requestService} from "../src/sim.mjs";
import {waitOnRunway} from "../src/departure-logic.mjs";

const elements=new Map(),observers=[];
function element(id,factor){
  const classes=new Set(),heard={};
  return {id,hidden:false,append(){},remove(){},getBoundingClientRect:()=>({}),textContent:"",inert:false,offsetHeight:54,dataset:{factor},classes,style:{setProperty(){}},setAttribute(){},focus(){},contains:()=>false,
    classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name),add:name=>classes.add(name),remove:(...names)=>names.forEach(name=>classes.delete(name)),contains:name=>classes.has(name)},addEventListener(type,run){heard[type]=run;},tap:(detail=1)=>heard.click({detail}),
    querySelectorAll:()=>CHIPS,querySelector:()=>CHIPS[0]};
}
const WAITS=[]; // the buttons of the list, oldest first
const CHIPS=[1,2,4,8,16].map(factor=>element("chip",String(factor)));
const at=id=>elements.get(id)||elements.set(id,element(id)).get(id);
let now=0;
mock.timers.enable({apis:["setTimeout"]});mock.method(performance,"now",()=>now);
Object.assign(globalThis,{document:{getElementById:at,activeElement:null,createElement(tag){const e=element(tag);if(tag==="button")WAITS.push(e);return e;}},ResizeObserver:class{constructor(run){observers.push(run);}observe(){}}});
const {createTimeControl}=await import("../src/time-control.mjs");

/** The page: a state, and how the time control reports. */
function page(s=initialState()){
  const told=[],rung=[],where={speaks:false,outside:false};let state=s;
  const control=createTimeControl({getState:()=>state,isSpeaking:()=>where.speaks,isOutside:()=>where.outside,
    onPassed({said}){if(said)told.push(said);control.update();},onChange(){control.update();},onSize(){},onNext(){told.push("next");},onReady(){rung.push(at("waitName").textContent);}});
  control.jumped();control.update();
  return {control,told,rung,where,become(next){state=next;control.jumped();control.update();},
    pass(seconds){for(let i=0;i<seconds*4;i++){now+=250;mock.timers.tick(250);control.tick(now);}},
    /** Opens the list, by the keyboard, and presses the button of its first line, or a speed. */
    wait(){const seen=WAITS.length;at("waitChip").tap(0);WAITS[seen].tap();},
    choose(factor){at("waitChip").tap(0);CHIPS[[1,2,4,8,16].indexOf(factor)].tap();}};
}
function aligning(){const s=initialState();for(const id of ["BatteryBtn1","BatteryBtn2","IR1ModeKnb"])operate(s,id);return s;}
const leftOf=s=>Math.round(s.inertial[0].duration-s.inertial[0].elapsed);

test("a resumed aircraft stands still and says so; a speed or the wait lets it go on, like a press in the cockpit",()=>{
  for(const go of [{by:p=>p.wait(),factor:16},{by:p=>p.choose(4),factor:4}]){
    const s=aligning(),p=page(s),all=leftOf(s);p.control.hold(true);p.control.update();p.pass(5);
    assert.equal(leftOf(s),all);at("waitChip").tap(0);assert.match(at("timeHint").textContent,/準備好後才繼續/);p.control.close();
    go.by(p);p.pass(5);assert.equal(p.control.factor,go.factor);assert.equal(all-leftOf(s),5*go.factor);at("waitChip").tap(0);assert.doesNotMatch(at("timeHint").textContent,/準備好/);p.control.close();
  }
});
test("whoever waits for a vehicle that needs the user hears what is missing, not that it is done",()=>{
  const s=initialState();operate(s,"BatteryBtn1");const p=page(s);requestService(s,"loadForward");p.control.update();
  p.wait();p.pass(10);
  assert.equal(s.ground.services.loadForward.phase,"waiting");
  assert.match(p.told.at(-1),/貨艙門沒有電力，請先接通交流電。時間回到 ×1$/);assert.ok(!p.told.some(text=>/完成了/.test(text)),p.told.join("\n"));
});
test("the end of a wait does not wipe away what was said a moment before",()=>{
  for(let begun=0;begun<4;begun+=.25){ // so the two fall into the same report of the runner, or into two
    const s=initialState(),p=page(s);requestService(s,"clearance");p.control.update();p.pass(begun);p.wait();p.pass(10);
    assert.equal(s.ground.startClearance,true);assert.match(p.told.at(-1),/引擎周圍淨空，可以啟動引擎.*。時間回到 ×1$/);
  }
});
test("a chosen speed does not make the line flash for a door, but it comes for what takes longer",()=>{
  const s=aligning(),p=page(s);p.choose(16);p.pass(40);assert.equal(at("timeBox").hidden,true);
  let seen=0,fast=0;operateDoor(s,"L1");
  for(let i=0;i<20;i++){p.pass(.25);if(!at("timeBox").hidden)seen++;if(p.control.factor>1)fast++;}
  assert.equal(s.doors.L1,1);assert.ok(fast>0);assert.equal(seen,0);
  requestService(s,"fuelling");p.pass(1);assert.equal(at("timeBox").hidden,true);p.pass(1);assert.equal(at("timeBox").hidden,false);
});
test("the second of two quick taps presses nothing in the list that has just come; the keyboard need not wait",()=>{
  const p=page(aligning()),chip=at("waitChip"),list=at("waitList");
  chip.tap();assert.deepEqual([list.hidden,list.inert],[false,true]);mock.timers.tick(400);assert.equal(list.inert,false);p.control.close();
  chip.tap(0);assert.equal(list.inert,false);p.control.close();
  chip.tap();p.control.close();chip.tap(0);assert.equal(list.inert,false);p.control.close();
});
test("a list that something covers is not open, so nothing invisible has to be closed first",()=>{
  const p=page(aligning());at("waitChip").tap();assert.equal(p.control.isOpen,true);
  at("timeBox").offsetHeight=0;for(const run of observers)run();assert.equal(p.control.isOpen,false);at("timeBox").offsetHeight=54;
});
test("what the guide has waited for calls softly, once more after half a minute, and opens nothing by itself",()=>{
  const p=page(aligning()),box=at("timeBox"),ready={ready:"APU 好了"};
  p.control.update(ready);assert.deepEqual([at("waitName").textContent,at("waitTime").textContent,box.classes.has("is-ready"),box.classes.has("is-calling")],["APU 好了","跳到下一個",true,true]);
  assert.equal(at("waitSaid").textContent,"APU 好了");box.classes.delete("is-calling");
  p.control.update(ready);assert.equal(box.classes.has("is-calling"),false,"it does not go on");
  mock.timers.tick(30000);assert.equal(box.classes.has("is-calling"),true);box.classes.delete("is-calling");
  mock.timers.tick(120000);assert.equal(box.classes.has("is-calling"),false,"then it is quiet");
  assert.equal(p.control.isOpen,false);assert.deepEqual(p.told,[]);
  at("waitChip").tap();assert.deepEqual(p.told,["next"]);assert.equal(p.control.isOpen,false);p.control.update();
});
test("an open list makes way for the next step, but not for other news; only the next step leads on",()=>{
  const s=aligning(),p=page(s),box=at("timeBox");p.control.update({wanted:"inertial"});at("waitChip").tap(0);assert.equal(p.control.isOpen,true);
  p.control.update({ready:"APU 好了"});assert.equal(p.control.isOpen,false);assert.equal(at("waitChip").hidden,false);assert.equal(box.classes.has("leads-on"),true);
  at("waitChip").tap();assert.deepEqual(p.told,["next"]);
  // Something that nobody waits for is over while the guide still waits: green for a moment, but there is no next step yet.
  requestService(s,"clearance");p.control.update({wanted:"inertial"});at("waitChip").tap(0);
  for(let i=0;i<60&&!s.ground.startClearance;i++){now+=250;p.control.tick(now);}
  assert.equal(p.control.isOpen,true);assert.equal(box.classes.has("leads-on"),false);p.control.close();
});
test("whatever else is done is news for a moment only; a stop is not called done",()=>{
  const s=aligning(),p=page(s);p.pass(1);p.wait();p.pass(25);
  assert.equal(at("waitName").textContent,"慣導好了");now+=6100;mock.timers.tick(6100);assert.equal(at("timeBox").hidden,true,"also when nothing goes on that would bring the page up to date");
  const other=aligning(),q=page(other);q.pass(1);operate(other,"IR1ModeKnb",-1);q.control.update();assert.equal(at("timeBox").classes.has("is-ready"),false);
});
test("it chimes once for each thing that is done, when the countdown turns green, and not again with the second call",()=>{
  const p=page(aligning()),ready={ready:"APU 好了"};p.pass(1);assert.deepEqual(p.rung,[],"what still goes on is quiet");
  for(let i=0;i<3;i++)p.control.update(ready);mock.timers.tick(30000);assert.deepEqual(p.rung,["APU 好了"]);
  p.control.update();p.control.update({ready:"加油好了"});assert.deepEqual(p.rung,["APU 好了","加油好了"]);p.control.update();
  const q=page(aligning());q.pass(1);q.wait();q.pass(30);assert.deepEqual(q.rung,["慣導好了"],"also for what the guide does not wait for");
});
test("voices take real time, vehicles do not race while they are looked at, and the wish is kept",()=>{
  const s=initialState(),p=page(s);requestService(s,"fuelling");p.control.update();p.choose(16);
  p.where.outside=true;p.pass(.5);assert.equal(p.control.factor,4);p.where.outside=false;p.pass(.5);assert.equal(p.control.factor,16);
  p.where.speaks=true;p.pass(.5);assert.equal(p.control.factor,1);p.where.speaks=false;p.pass(.5);assert.equal(p.control.factor,16);
});
test("another aircraft begins in real time, and one that was saved under way comes back to the stand",()=>{
  const p=page(aligning());p.choose(8);p.pass(1);assert.equal(p.control.factor,8);
  const next=aligning();waitOnRunway(next,1);assert.notEqual(next.departure.stage,"parked");p.become(next);
  assert.deepEqual([next.departure.stage,next.motion.phase],["parked","parked"]);p.pass(1);assert.equal(p.control.factor,1);
  p.choose(8);p.pass(1);p.become(aligning());p.pass(1);assert.equal(p.control.factor,1,"nothing is left of the speed that was chosen");
});
test("an aircraft that leaves has the same clock: pictures carry it, and the page hears of it four times a second",()=>{
  const s=readyAircraft(),p=page(s);let reports=0;const {runner:moving}=p.control;
  moving.frame(now);moving.frame(now+=1000);assert.equal(moving.seconds,0,"pictures carry nothing on the stand");
  const clock=p.control.carry({needsFrames,isMoving,motion:advanceMotion,pose:(state,out)=>{out.u=state.motion.u;},system:(state,seconds)=>{advance(state,seconds);return advanceDeparture(state,seconds);}});
  startDeparture(s);
  for(let i=0;i<4*300&&!isMoving(s);i++){if(s.departure.stage==="confirmPush"&&!s.beacon)operate(s,"BeaconLtSwtch");if(s.departure.stage==="brakesOff"&&s.parkingBrake)operate(s,"ParkBrk");p.pass(.25);moving.frame(now);}
  assert.ok(isMoving(s));assert.equal(s.departure.stage,"pushback");
  const update=p.control.update,way=s.motion.way,begun=moving.seconds;p.control.update=text=>{reports++;update(text);};
  for(let i=0;i<300;i++){now+=1000/60;moving.frame(now);if(i%15===0)p.control.tick(now);}
  assert.ok(Math.abs(moving.seconds-begun-5)<.1,"five seconds, not ten");assert.ok(s.motion.way>way);assert.ok(reports>=15&&reports<=30,reports+" reports for 300 pictures");
  clock.pause("held");const held=moving.seconds;p.pass(3);moving.frame(now);assert.equal(moving.seconds,held);
  clock.resume("held");for(let i=0;i<60;i++){now+=1000/60;moving.frame(now);}assert.ok(moving.seconds>held+.8);
  p.become(s);assert.equal(s.departure.stage,"pushback","it is not brought back to the stand");
});
