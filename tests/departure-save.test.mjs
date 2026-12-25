// SPDX-License-Identifier: GPL-2.0-only
// A flight that is taken up again: standing, in the place where it was, and nothing begins by itself.
import test from "node:test";
import assert from "node:assert/strict";
import {setWeather,initialDeparture,openNeeds,plannedTakeoff,rejectTakeoff,resumeTaxi,STAGES,stageOf,stageText,startDeparture,startTakeoff,stopReason,underWay} from "../src/departure-logic.mjs";
import {restoreDeparture} from "../src/departure-save-logic.mjs";
import {needsFrames} from "../src/departure-time-logic.mjs";
import {initialMotion,routeGoal} from "../src/motion-logic.mjs";
import {selectPosition} from "../src/sim.mjs";
import {atStage,follower,moving,readyToGo,readyToLeave,until,wait} from "./motion-kit.mjs";

/** What keep does: the text of the save, the parts it knows, then the movement. `change` is somebody's hand in the storage. */
function loaded(s,change=()=>{}){
  const raw=JSON.parse(JSON.stringify(s));change(raw);
  const {motion,departure,groundSpoilers,...rest}=structuredClone(raw),dropped=[];
  const flight=moving(rest);flight.s.groundSpoilers=1; // whatever was there before
  restoreDeparture(flight.s,raw,dropped);return {flight,s:flight.s,dropped};
}
// The seconds count only in a stage that has a length of its own.
test("every stage is taken up standing, in its place, and leads into the climb from there",()=>{
  for(const {id,goal,seconds} of STAGES){
    const first=readyToLeave();if(id!=="parked")startDeparture(first.s);until(first,atStage(id),2000);if(!["afterStart","holding"].includes(id))wait(first,id==="takeoff"?20:id==="brakesOff"?1:3); // "brakesOff" lasts 3 s
    if(id!=="over")assert.equal(first.s.departure.stage,id);
    const {flight,s,dropped}=loaded(first.s),{motion:m,departure:d}=s,flown=["askTakeoff","lineUp","takeoff","over"].includes(id);
    assert.deepEqual(dropped,[],id);assert.equal(d.stage,flown?"lineUp":id);assert.equal(m.groundSpeed,0);
    assert.ok(["parked","standing"].includes(m.phase));assert.deepEqual([m.height,m.liftOff,m.plan,s.groundSpoilers],[0,null,null,0]);
    if(!flown){
      assert.ok(Math.abs(m.way-first.s.motion.way)<1e-9&&Math.hypot(m.u-first.s.motion.u,m.v-first.s.motion.v)<1e-6&&Math.abs(m.heading-first.s.motion.heading)<1e-6,id);
      assert.deepEqual([d.tug,d.chocks,d.seconds],[first.s.departure.tug,first.s.departure.chocks,seconds?first.s.departure.seconds:0],id);
    }else assert.deepEqual([m.way,s.parkingBrake,d.held,s.spoilers],[routeGoal("lineUp"),true,true,[0,0,0,0,0]]);
    assert.equal(d.held,id!=="parked","no take-off by itself after a visit");
    // Nothing begins by itself while nobody looks.
    const place=m.way;wait(flight,240);
    assert.equal(s.motion.way,place,id);
    if(stageOf(s).goal){assert.match(stopReason(s),/已停下/);assert.equal(needsFrames(s),false);}
    assert.equal(!!stageOf(s).goal,!!goal||id==="brakesOff",id+" ends at a stop: "+s.departure.stage);
    // Before the push-back it waits for what only the user can do; in "brakesOff" the brake was released before the visit ended.
    if(["clearing","cabinReady","coupling","askPushback","confirmPush","chocks"].includes(id))assert.ok(["confirmPush","brakesOff"].includes(s.departure.stage)&&s.parkingBrake&&openNeeds(s).length,id+" "+s.departure.stage);
    if(flown)assert.equal(s.departure.stage,"lineUp");
    if(id==="parked"){assert.deepEqual([s.motion.way,d.stage],[0,"parked"]);startDeparture(s);}
    const act=follower();let goes=0;
    flight.user=(x,seconds)=>{act(x,seconds);if(underWay(x)&&x.departure.stoppedByUser){goes++;resumeTaxi(x);}};
    until(flight,x=>x.departure.stage==="takeoff"||x.departure.stage==="lineUp"&&x.departure.held,2000);
    if(s.departure.stage==="lineUp"){until(flight,readyToGo,60);startTakeoff(s);}
    assert.equal(goes,flown||id==="parked"?0:1,id+": let go on once");
    until(flight,atStage("over"),400);assert.ok(s.motion.height>900,id);
  }
});
test("a save from the time when the tower was asked before the tractor came goes on with the tractor, and no save puts the chocks back",()=>{
  const first=readyToLeave();startDeparture(first.s);until(first,atStage("clearing"),60);wait(first,3);
  const {flight,s,dropped}=loaded(first.s,raw=>Object.assign(raw.departure,{stage:"askPushback",seconds:4,tug:"away"}));
  assert.deepEqual([dropped,s.departure.stage,s.departure.seconds,s.departure.tug,s.departure.chocks],[[],"coupling",0,"coming",true]);
  flight.user=follower();resumeTaxi(s);until(flight,x=>x.departure.stage==="pushback",400);if(underWay(s)&&s.departure.stoppedByUser)resumeTaxi(s);until(flight,atStage("taxi"),900);
  const later=readyToLeave();startDeparture(later.s);until(later,atStage("chocks"),400);
  for(const t of [2,17,19,30]){until(later,x=>x.departure.seconds>=t,40);const again=loaded(later.s).s;assert.deepEqual([again.departure.stage,again.departure.chocks],["chocks",t<18],"at "+t);}
});
test("a take-off comes back with its flaps, and the weather is that of the page",()=>{
  const flight=readyToLeave();startDeparture(flight.s);until(flight,readyToGo,1800);selectPosition(flight.s,"FlapsLever",3);wait(flight,30);
  startTakeoff(flight.s);until(flight,x=>x.motion.height>700,200);assert.ok(flight.s.flapLever<3,"retracting by now");
  const {s}=loaded(flight.s);assert.deepEqual([s.flapLever,s.flaps,s.motion.gear],[3,20,1]);
  setWeather(s.departure,"rain");assert.equal(plannedTakeoff(s).plan.wet,true);
  const odd=loaded(flight.s,raw=>{raw.motion.plan.flaps=4;}).s;assert.equal(odd.flapLever,flight.s.flapLever);
  assert.equal(loaded(flight.s,raw=>{delete raw.motion;}).s.departure.stage,"lineUp");
});
test("a flight that waited for the runway goes there when told to, but does not take off while nobody touches anything",()=>{
  const first=readyToLeave();startDeparture(first.s);until(first,atStage("askLineUp"),1500);const {flight,s}=loaded(first.s);
  flight.user=follower();until(flight,atStage("liningUp"),60);wait(flight,60);assert.equal(s.motion.way,routeGoal("hold"));resumeTaxi(s);
  until(flight,atStage("lineUp"),200);wait(flight,300);assert.deepEqual([s.departure.stage,s.motion.groundSpeed],["lineUp",0]);assert.match(stageText(s),/準備好就按/);
  startTakeoff(s);wait(flight,20);assert.ok(s.motion.groundSpeed>10);
});
test("the panels that were out on the runway are not asked for any more",()=>{
  const first=readyToLeave();startDeparture(first.s);until(first,readyToGo,1800);startTakeoff(first.s);wait(first,20);rejectTakeoff(first.s);
  until(first,atStage("over"),60);assert.equal(first.s.groundSpoilers,1);
  for(const stage of ["over","askTaxi","parked"])assert.equal(loaded(first.s,raw=>{raw.departure.stage=stage;}).s.groundSpoilers,0,stage);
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
