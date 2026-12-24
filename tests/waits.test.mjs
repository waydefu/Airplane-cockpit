// SPDX-License-Identifier: GPL-2.0-only
// What the small countdown in the corner says: which wait it shows, the list behind it, and when something counts as done.
import test from "node:test";
import assert from "node:assert/strict";
import {chipView,finishedText,going,stuck} from "../src/waits-logic.mjs";
import {newTime,waitFor} from "../src/time-logic.mjs";
import {paceOf} from "../src/time-view-logic.mjs";
import {runningProcedures} from "../src/procedures-logic.mjs";
import {initialState,operate,requestService,selectPosition} from "../src/sim.mjs";
import {align,clearToStart,onGroundPower,press,run,withApuBleed} from "./aircraft-kit.mjs";

const task=(id,left=null,text=id)=>({id,text,left,share:null});
const ids=(...args)=>going(...args).map(({id})=>id);
const chip=(list,more={})=>chipView({list,stuck:[],pace:paceOf(newTime()),...more});

test("first what the user waits for, then what the guide waits for, then what is ready soonest",()=>{
  const list=[task("inertial",300),task("fuelling"),task("apu",41)];
  assert.deepEqual(ids(list),["apu","inertial","fuelling"],"an unknown time comes last");
  assert.equal(ids(list,{wanted:"fuelling"})[0],"fuelling");assert.equal(ids(list,{wanted:"apu",waiting:"inertial"})[0],"inertial");
});
test("doors, flaps and the last seconds of something new are not worth a countdown; what is shown stays to its end",()=>{
  assert.deepEqual(ids([task("doors"),task("flaps"),task("apu",9)]),[]);
  assert.deepEqual(ids([task("apu",9)],{known:["apu"]}),["apu"]);assert.deepEqual(ids([task("apu",9)],{wanted:"apu"}),["apu"]);
});
test("the chip names one thing, its time and how many others there are, and never makes up a number",()=>{
  const {shown,name,time,more,tone}=chip(going([task("apu",58),task("inertial",300),task("loadForward")]));
  assert.deepEqual([shown,name,time,more,tone],[true,"APU","0:58","＋2",""]);
  assert.deepEqual([chip(going([task("engine2")])).name,chip(going([task("engine2")])).time],["2 號引擎","進行中"]);
  assert.equal(chip([]).shown,false);
});
test("an engine that starts is in the list, but nobody is offered to hurry it",()=>{
  const s=withApuBleed();press(s,"eng_mode","Rcutoff");run(s,5);
  const engine=going(runningProcedures(s)).find(({id})=>id==="engine2");assert.equal(engine.canWait,false);
  assert.equal(going([task("apu",50)])[0].canWait,true);
});
test("ready is green and stays the guide's; amber is only for what needs the user",()=>{
  assert.deepEqual(chip(going([task("inertial",90)]),{ready:"APU 好了"}),{shown:true,name:"APU 好了",time:"跳到下一個",more:"＋1",tone:"ready",share:1,speed:""});
  assert.deepEqual(chip([],{news:"慣導好了"}).time,"");
  const s=initialState();operate(s,"BatteryBtn1");requestService(s,"loadForward");run(s,130);
  const [held]=stuck(s);assert.deepEqual([held.id,held.name],["loadForward","前貨艙"]);assert.match(held.reason,/沒有電力/);
  assert.deepEqual([chip([],{stuck:[held]}).tone,chip([],{stuck:[held]}).time],["stuck","要你處理"]);
  assert.equal(chip(going([task("apu",50)]),{stuck:[held]}).tone,"","a wait that goes on by itself is not amber");
});
test("only what is really done counts as done",()=>{
  const s=onGroundPower();press(s,"APUMasterBtn","APUStartBtn");run(s,5);assert.equal(finishedText(s,"apu"),"");
  const off=structuredClone(s);operate(off,"APUMasterBtn");run(off,60);assert.equal(finishedText(off,"apu"),"APU 已停");
  run(s,70);assert.equal(finishedText(s,"apu"),"APU 好了");
  const units=onGroundPower();press(units,"IR1ModeKnb");run(units,5);assert.equal(finishedText(units,"inertial"),"");
  align(units);assert.equal(finishedText(units,"inertial"),"慣導好了");
  for(const i of [1,2,3])selectPosition(units,"IR"+i+"ModeKnb",0);assert.equal(finishedText(units,"inertial"),"","switched off is not ready");
  const crew=initialState();assert.equal(finishedText(crew,"clearance"),"");clearToStart(crew);assert.equal(finishedText(crew,"clearance"),"可以開車了");
  const engine=withApuBleed();press(engine,"eng_mode","Rcutoff");run(engine,5);assert.equal(finishedText(engine,"engine2"),"");run(engine,60);assert.equal(finishedText(engine,"engine2"),"2 號引擎好了");
});
test("a visit that was called off has left, it is not called done",()=>{
  const s=onGroundPower();requestService(s,"fuelling");run(s,4);requestService(s,"fuelling");run(s,60);
  assert.equal(s.ground.services.fuelling,undefined);assert.equal(finishedText(s,"fuelling"),"加油車已離開");
});
test("fast time shows on the chip, and so does that something holds it back",()=>{
  const time=newTime();waitFor(time,"inertial");assert.equal(chip(going([task("inertial",90)]),{pace:paceOf(time)}).speed,"×16");
  time.most=1;time.why="radio";time.factor=1;assert.equal(chip(going([task("inertial",90)]),{pace:paceOf(time)}).speed,"×1");
});
