// SPDX-License-Identifier: GPL-2.0-only
// The time of the page with the smallest possible page around it: what the buttons do, what is told, and what the runner hears
// of voices and places. What it looks like is seen in tests/browser-time.mjs.
import test,{mock} from "node:test";
import assert from "node:assert/strict";
import {initialState,operate,operateDoor,requestService} from "../src/sim.mjs";
import {waitOnRunway} from "../src/departure-logic.mjs";

const elements=new Map(),observers=[];
function element(id,factor){
  const classes=new Set(),heard={};
  return {id,hidden:false,textContent:"",inert:false,offsetHeight:54,dataset:{factor},classes,style:{setProperty(){}},setAttribute(){},focus(){},contains:()=>false,
    classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name)},addEventListener(type,run){heard[type]=run;},tap:(detail=1)=>heard.click({detail}),
    querySelectorAll:()=>CHIPS,querySelector:()=>CHIPS[0]};
}
const CHIPS=[1,2,4,8,16].map(factor=>element("chip",String(factor)));
const at=id=>elements.get(id)||elements.set(id,element(id)).get(id);
let now=0;
mock.timers.enable({apis:["setTimeout"]});mock.method(performance,"now",()=>now);
Object.assign(globalThis,{document:{getElementById:at,activeElement:null},ResizeObserver:class{constructor(run){observers.push(run);}observe(){}}});
const {createTimeControl}=await import("../src/time-control.mjs");

/** The page: a state, and how the time control reports. */
function page(s=initialState()){
  const told=[],where={speaks:false,outside:false};let state=s;
  const control=createTimeControl({getState:()=>state,isSpeaking:()=>where.speaks,isOutside:()=>where.outside,
    onPassed({said}){if(said)told.push(said);control.update("");},onChange(){control.update("");},onSize(){}});
  control.jumped();control.update("");
  return {control,told,where,become(next){state=next;control.jumped();control.update("");},
    pass(seconds){for(let i=0;i<seconds*4;i++){now+=250;mock.timers.tick(250);control.tick(now);}},
    choose(factor){at("timeButton").tap(0);CHIPS[[1,2,4,8,16].indexOf(factor)].tap();}};
}
function aligning(){const s=initialState();for(const id of ["BatteryBtn1","BatteryBtn2","IR1ModeKnb"])operate(s,id);return s;}
const leftOf=s=>Math.round(s.inertial[0].duration-s.inertial[0].elapsed);

test("a resumed aircraft stands still and says so; a speed or the wait lets it go on, like a press in the cockpit",()=>{
  for(const go of [{by:()=>at("timeWait").tap(),factor:16},{by:p=>p.choose(4),factor:4}]){
    const s=aligning(),p=page(s),all=leftOf(s);p.control.hold(true);p.control.update("");p.pass(5);
    assert.equal(leftOf(s),all);assert.match(at("timeHint").textContent,/準備好後才繼續/);
    go.by(p);p.pass(5);assert.equal(p.control.factor,go.factor);assert.equal(all-leftOf(s),5*go.factor);assert.doesNotMatch(at("timeHint").textContent,/準備好/);
  }
});
test("whoever waits for a vehicle that needs the user hears what is missing, not that it is done",()=>{
  const s=initialState();operate(s,"BatteryBtn1");const p=page(s);requestService(s,"loadForward");p.control.update("");
  at("timeWait").tap();p.pass(10);
  assert.equal(s.ground.services.loadForward.phase,"waiting");
  assert.match(p.told.at(-1),/貨艙門沒有電力，請先接通交流電。時間回到 ×1$/);assert.ok(!p.told.some(text=>/完成了/.test(text)),p.told.join("\n"));
});
test("the end of a wait does not wipe away what was said a moment before",()=>{
  for(let begun=0;begun<4;begun+=.25){ // so the two fall into the same report of the runner, or into two
    const s=initialState(),p=page(s);requestService(s,"clearance");p.control.update("");p.pass(begun);at("timeWait").tap();p.pass(10);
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
test("the second of two quick taps does not choose the speed that lies where the button was; the keyboard need not wait",()=>{
  const p=page(aligning()),speeds=at("timeSpeeds");
  at("timeButton").tap();assert.deepEqual([speeds.hidden,speeds.inert],[false,true]);mock.timers.tick(400);assert.equal(speeds.inert,false);p.control.close();
  at("timeButton").tap(0);assert.equal(speeds.inert,false);p.control.close();
  at("timeButton").tap();p.control.close();at("timeButton").tap(0);assert.equal(speeds.inert,false);p.control.close();
});
test("a line that something covers has no open choice, so nothing invisible has to be closed first",()=>{
  const p=page(aligning());at("timeButton").tap();assert.equal(p.control.isOpen,true);
  at("timeBox").offsetHeight=0;for(const run of observers)run();assert.equal(p.control.isOpen,false);at("timeBox").offsetHeight=54;
});
test("voices take real time, vehicles do not race while they are looked at, and the wish is kept",()=>{
  const s=initialState(),p=page(s);requestService(s,"fuelling");p.control.update("");p.choose(16);
  p.where.outside=true;p.pass(.5);assert.equal(p.control.factor,4);p.where.outside=false;p.pass(.5);assert.equal(p.control.factor,16);
  p.where.speaks=true;p.pass(.5);assert.equal(p.control.factor,1);p.where.speaks=false;p.pass(.5);assert.equal(p.control.factor,16);
});
test("another aircraft begins in real time, and one that was saved under way comes back to the stand",()=>{
  const p=page(aligning());p.choose(8);p.pass(1);assert.equal(p.control.factor,8);
  const next=aligning();waitOnRunway(next,1);assert.notEqual(next.departure.stage,"parked");p.become(next);
  assert.deepEqual([next.departure.stage,next.motion.phase],["parked","parked"]);p.pass(1);assert.equal(p.control.factor,1);
  p.choose(8);p.pass(1);p.become(aligning());p.pass(1);assert.equal(p.control.factor,1,"nothing is left of the speed that was chosen");
});
