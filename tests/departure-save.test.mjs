// SPDX-License-Identifier: GPL-2.0-only
// A flight that is taken up again: standing, in the place where it was, and nothing begins by itself.
import test from "node:test";
import assert from "node:assert/strict";
import {setWeather,initialDeparture,openNeeds,plannedTakeoff,resumeTaxi,STAGES,stageOf,startDeparture,startTakeoff,stopReason} from "../src/departure-logic.mjs";
import {restoreDeparture} from "../src/departure-save-logic.mjs";
import {needsFrames} from "../src/departure-time-logic.mjs";
import {initialMotion,routeGoal} from "../src/motion-logic.mjs";
import {selectPosition} from "../src/sim.mjs";
import {atStage,follower,moving,readyToLeave,until,wait} from "./motion-kit.mjs";

/** What keep does: the text of the save, the parts it knows, then the movement. `change` is somebody's hand in the storage. */
function loaded(s,change=()=>{}){
  const raw=JSON.parse(JSON.stringify(s));change(raw);
  const {motion,departure,groundSpoilers,...rest}=structuredClone(raw),dropped=[];
  const flight=moving(rest);restoreDeparture(flight.s,raw,dropped);return {flight,s:flight.s,dropped};
}
// The seconds count only in a stage that has a length of its own.
test("every stage is taken up standing, in its place, and leads into the climb from there",()=>{
  for(const {id,goal,seconds} of STAGES){
    const first=readyToLeave();if(id!=="parked")startDeparture(first.s);until(first,atStage(id),2000);if(!["afterStart","holding"].includes(id))wait(first,id==="takeoff"?20:3);
    if(id!=="over")assert.equal(first.s.departure.stage,id);
    const {flight,s,dropped}=loaded(first.s),{motion:m,departure:d}=s,flown=["lineUp","takeoff","over"].includes(id);
    assert.deepEqual(dropped,[],id);assert.equal(d.stage,flown?"lineUp":id);assert.equal(m.groundSpeed,0);
    assert.ok(["parked","standing"].includes(m.phase));assert.deepEqual([m.height,m.liftOff,m.plan,s.groundSpoilers],[0,null,null,0]);
    if(!flown){
      assert.ok(Math.abs(m.way-first.s.motion.way)<1e-9&&Math.hypot(m.u-first.s.motion.u,m.v-first.s.motion.v)<1e-6&&Math.abs(m.heading-first.s.motion.heading)<1e-6,id);
      assert.deepEqual([d.tug,d.chocks,d.seconds],[first.s.departure.tug,first.s.departure.chocks,seconds?first.s.departure.seconds:0],id);
    }else assert.deepEqual([m.way,s.parkingBrake,d.held,s.spoilers],[routeGoal("lineUp"),true,true,[0,0,0,0,0]]);
    // Nothing begins by itself while nobody looks.
    const place=m.way;wait(flight,120);
    if(goal){assert.equal(s.motion.way,place);assert.match(stopReason(s),/已停下/);assert.equal(needsFrames(s),false);}
    if(flown)assert.equal(s.departure.stage,"lineUp");
    if(id==="parked"){assert.deepEqual([s.motion.way,d.stage],[0,"parked"]);startDeparture(s);}
    flight.user=follower();
    for(let i=0;i<2&&s.departure.stage!=="over"&&s.departure.stage!=="takeoff";i++){
      if(stageOf(s).goal)resumeTaxi(s);
      until(flight,x=>x.departure.stage==="takeoff"||x.departure.stage==="lineUp"&&x.departure.held,2000);
      if(s.departure.stage==="lineUp"){assert.deepEqual(openNeeds(s),[]);startTakeoff(s);}
    }
    until(flight,atStage("over"),400);assert.ok(s.motion.height>900,id);
  }
});
test("a take-off comes back with its flaps, and the weather is that of the page",()=>{
  const flight=readyToLeave();startDeparture(flight.s);until(flight,atStage("lineUp"),1800);selectPosition(flight.s,"FlapsLever",3);wait(flight,30);
  startTakeoff(flight.s);until(flight,x=>x.motion.height>700,200);assert.ok(flight.s.flapLever<3,"retracting by now");
  const {s}=loaded(flight.s);assert.deepEqual([s.flapLever,s.flaps,s.motion.gear],[3,20,1]);
  setWeather(s.departure,"rain");assert.equal(plannedTakeoff(s).plan.wet,true);
  const odd=loaded(flight.s,raw=>{raw.motion.plan.flaps=4;}).s;assert.equal(odd.flapLever,flight.s.flapLever);
  assert.equal(loaded(flight.s,raw=>{delete raw.motion;}).s.departure.stage,"lineUp");
});
test("whatever stands in the storage, the aircraft is on its way or on the stand",()=>{
  const first=readyToLeave();startDeparture(first.s);until(first,atStage("taxi"),900);wait(first,60);
  const onStand=({s})=>assert.deepEqual([s.motion,s.departure],[initialMotion(),initialDeparture()]);
  for(const stage of ["flying","__proto__","",7,null,undefined]){
    const r=loaded(first.s,raw=>{raw.departure.stage=stage;});onStand(r);assert.deepEqual(r.dropped,[".departure"]);
  }
  const older=loaded(first.s,raw=>{delete raw.departure;delete raw.motion;delete raw.groundSpoilers;});onStand(older);assert.deepEqual(older.dropped,[]);
  for(const way of [NaN,null,"900",undefined,-5,1e9,routeGoal("hold")+50,{}])for(const id of ["pushback","taxi","liningUp"]){
    const {s,dropped}=loaded(first.s,raw=>{raw.departure.stage=id;raw.motion.way=way;}),[from,to]={pushback:["stand","pushEnd"],taxi:["pushEnd","hold"],liningUp:["hold","lineUp"]}[id].map(routeGoal);
    assert.ok(s.motion.way>=from&&s.motion.way<=to,id+" "+way);assert.equal(dropped.length,Number.isFinite(way)?0:1);assert.ok(Number.isFinite(s.motion.u+s.motion.v+s.motion.heading));
  }
  const {s}=loaded(first.s,raw=>{Object.assign(raw.motion,{u:9e9,v:"x",heading:null,groundSpeed:70,height:500,phase:"climb",thrust:null,halted:"no",goal:1e9});Object.assign(raw.departure,{tug:"attached",chocks:"yes",seconds:-3,stoppedByUser:false,held:7,conditions:{wet:"?"}});});
  assert.deepEqual([s.departure.tug,s.departure.chocks,s.departure.seconds,s.departure.stoppedByUser,s.departure.conditions],["away",false,0,true,initialDeparture().conditions]);
  assert.deepEqual([s.motion.groundSpeed,s.motion.height,s.motion.goal,s.motion.phase],[0,0,routeGoal("hold"),"standing"]);
  const early=loaded(first.s,raw=>{raw.departure={stage:"askTaxi",seconds:1e9};}).s;assert.equal(early.departure.seconds,10);
  for(const [stage,most] of [["coupling",134],["uncoupling",83]])assert.equal(loaded(first.s,raw=>{raw.departure={stage,seconds:1e9};}).s.departure.seconds,most);
  assert.equal(early.motion.way,routeGoal("pushEnd"));
});
