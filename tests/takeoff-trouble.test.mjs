// SPDX-License-Identifier: GPL-2.0-only
// The take-off when something goes wrong: an engine stops at any moment, the user gives up early or moves the controls.
import test from "node:test";
import assert from "node:assert/strict";
import {FOOT,KNOT,airAt,indicated,speedForLift} from "../src/air-logic.mjs";
import {DEPARTURE_OBSTACLES,RUNWAY} from "../src/airport-logic.mjs";
import {skip} from "../src/clock-logic.mjs";
import {greatestLift,WING_AREA,aircraftMass} from "../src/takeoff-speeds-logic.mjs";
import {heldText} from "../src/departure-logic.mjs";
import {stopTakeoff} from "../src/motion-logic.mjs";
import {CALLS,HELD_CONTROLS,nextPhase} from "../src/takeoff-program-logic.mjs";
import {operate,selectPosition} from "../src/sim.mjs";
import {rolling,stepsOf,until} from "./motion-kit.mjs";

const over=s=>s.motion.phase==="ended"||s.motion.phase==="stopped";
const knots=m=>indicated(m.airspeed,airAt(m.plan.weather,m.height))/KNOT;
const wait=(flight,seconds,each)=>skip(flight.clock,seconds,stepsOf(flight,each));

/** Loses an engine as soon as when(speed, motion) holds, and notes the way from there. */
function loseEngine(mass,flaps,when,{conditions={},engine="Lcutoff"}={}){
  const flight=rolling(mass,flaps,conditions),{s}=flight,m=s.motion;
  const seen={flight,touches:0,screen:0,wetScreen:0,slowest:Infinity,margin:Infinity,gradient:Infinity,atV2:Infinity,clear:Infinity,path:[]};let cut=false,was=0;
  seen.seconds=until(flight,over,700,()=>{
    const speed=knots(m);
    if(!cut&&when(speed,m)){cut=true;operate(s,engine);}
    if(was>0&&m.height===0)seen.touches++;
    was=m.height;
    if(m.height>0&&m.phase!=="ended"){
      seen.slowest=Math.min(seen.slowest,speed-m.plan.v2);
      seen.margin=Math.min(seen.margin,speed/(speedForLift(aircraftMass(s),WING_AREA,greatestLift(s))/KNOT));
      if(m.height>=35*FOOT){
        seen.screen||=m.u;
        const gradient=m.verticalSpeed/m.groundSpeed;
        if(cut)seen.gradient=Math.min(seen.gradient,gradient);
        if(cut&&m.phase==="climb"&&m.gear===0)seen.atV2=Math.min(seen.atV2,gradient);
      }
      if(m.height>=15*FOOT)seen.wetScreen||=m.u;
    }
    seen.path.push([m.u,m.height]);
  });
  for(const o of DEPARTURE_OBSTACLES){
    const at=seen.path.find(([u])=>u>=o.u);
    if(at)seen.clear=Math.min(seen.clear,at[1]+RUNWAY.elevation-o.top);
  }
  return seen;
}
const MASSES=[64000,70000,72000,72500,77000,79000];

test("an engine lost at or above V1: off the ground once, 35 ft before the end of the runway, never slower than safe",()=>{
  for(const mass of MASSES)for(const flaps of [1,2,3])for(const after of [.1,3,8]){
    const name=mass+" kg, flaps "+flaps+", V1+"+after,f=loseEngine(mass,flaps,(v,m)=>v>=m.plan.v1+after),m=f.flight.s.motion;
    assert.equal(f.touches,0,name+": back on the ground");
    assert.ok(f.screen>0&&f.screen<RUNWAY.length,name+": 35 ft at "+f.screen);
    assert.ok(f.slowest>-4,name+": "+f.slowest+" kt from V2");
    assert.ok(f.margin>1.1,name+": "+f.margin+" times the stall speed");
    assert.ok(f.atV2>.024&&f.gradient>.012,name+": climbs "+[f.atV2,f.gradient]); // CS-25.121(b) with the gear up, and (c)
    assert.ok(f.clear>10.7,name+": passes an obstacle at "+f.clear+" m");
    assert.equal(m.phase,"ended",name);assert.ok(m.height>=3000*FOOT-1&&f.flight.s.flapLever===0,name+": ends at "+m.height);
  }
});
test("on a wet runway, with the earlier V1, 15 ft are reached before the end",()=>{
  for(const mass of MASSES)for(const flaps of [1,2,3]){
    const name=mass+" kg, flaps "+flaps,f=loseEngine(mass,flaps,(v,m)=>v>=m.plan.v1,{conditions:{wet:true}});
    assert.equal(f.touches,0,name);assert.equal(f.flight.s.motion.phase,"ended",name);
    assert.ok(f.wetScreen<RUNWAY.length,name+": 15 ft at "+f.wetScreen); // CS-25.113(b)
    assert.ok(f.slowest>-4&&f.atV2>.024&&f.gradient>.012&&f.clear>4.5,name+": "+[f.slowest,f.atV2,f.gradient,f.clear]);
  }
});
test("an engine lost in the climb: the aircraft goes on climbing, keeps its speed and reaches 3000 ft",()=>{
  for(const mass of MASSES)for(const flaps of [1,3])for(const feet of [1,200,1600,2500]){
    const name=mass+" kg, flaps "+flaps+", "+feet+" ft",f=loseEngine(mass,flaps,(v,m)=>m.height>feet*FOOT,{engine:feet===200?"Rcutoff":"Lcutoff"}),m=f.flight.s.motion;
    assert.equal(m.phase,"ended",name);assert.ok(m.height>=3000*FOOT-1,name+": ends at "+m.height);
    assert.ok(f.gradient>.02,name+": climbs "+f.gradient);assert.ok(f.slowest>-4&&f.margin>1.1,name+": "+[f.slowest,f.margin]);
    assert.ok(f.seconds<420,name+": "+f.seconds+" s");
    assert.equal(f.flight.told.includes("climbThrust"),feet>1500,name+": the other engine keeps its full thrust");
  }
});
test("the demonstration ends after ten minutes, whatever happens",()=>{
  const flight=rolling(72000),{s}=flight,m=s.motion;wait(flight,60);
  assert.ok(Math.abs(m.seconds-60)<.05);assert.equal(m.phase,"climb");
  const air=airAt(m.plan.weather,m.height);
  assert.equal(nextPhase({...m,seconds:599},air),"climb");assert.equal(nextPhase({...m,seconds:600},air),"ended");
});
test("an engine never lifts more than the wing can, so nobody hangs in the air below the stall speed",()=>{
  // Pulled up far beyond what the program ever asks for, a wing that is too slow carries less than the aircraft weighs.
  const flight=rolling(72000),{s}=flight;until(flight,()=>s.motion.height>300,200);
  const stall=speedForLift(aircraftMass(s),WING_AREA,greatestLift(s));
  Object.assign(s.motion,{airspeed:stall*.9,verticalSpeed:0,pitch:25*Math.PI/180});wait(flight,.02);
  assert.ok(s.motion.load<.95,"load "+s.motion.load);
});
test("giving up at any speed brings both engines back to idle",()=>{
  for(const seconds of [1,2,5,8,12,20]){
    const flight=rolling(72000),{s}=flight;wait(flight,seconds);assert.ok(stopTakeoff(s));
    until(flight,over,90);wait(flight,30);
    assert.equal(s.motion.phase,"stopped");
    for(const e of s.engines)assert.ok(Math.abs(e.n1-20.1)<1e-9&&Math.abs(e.ff-290)<1e-9,seconds+" s: N1 "+e.n1+", "+e.ff+" kg/h");
    assert.ok(s.motion.thrust.every(t=>t<8000));
  }
});
test("the controls that the demonstration holds do not move, so the displays and the motion agree",()=>{
  const plain=x=>JSON.parse(JSON.stringify(x)),undisturbed=rolling(72000);until(undisturbed,over,300);
  const flight=rolling(72000),{s}=flight;let wrong=0,moved=0;
  const steps=stepsOf(flight),meddle=()=>{
    operate(s,"ParkBrk");selectPosition(s,"SpdBrk",2);selectPosition(s,"FlapsLever",s.motion.phase==="roll"?0:4);moved++;
  };
  for(let i=0;i<300*2&&!over(s);i++){
    meddle();skip(flight.clock,.5,steps);
    if(s.parkingBrake||s.speedBrakeLever||s.spoilers.some(Boolean)||s.flapLever!==s.motion.flapLever)wrong++;
    for(const id of HELD_CONTROLS)if(!over(s))assert.match(heldText(s,id),/示範程式操作中/);
    if(!over(s))assert.equal(heldText(s,"Lcutoff"),"","that is how an engine fails");
  }
  assert.ok(moved>100);assert.equal(wrong,0);
  assert.deepEqual(plain({m:s.motion,flaps:s.flaps}),plain({m:undisturbed.s.motion,flaps:undisturbed.s.flaps}));
  for(const id of [...HELD_CONTROLS,"Lcutoff"])assert.match(heldText(s,id),/示範已結束/);
  const stopped=rolling(72000);wait(stopped,10);stopTakeoff(stopped.s);until(stopped,over,90);
  assert.equal(heldText(stopped.s,"ParkBrk"),"","the aircraft stands: the parking brake is the user's again");
  operate(stopped.s,"ParkBrk");wait(stopped,1);assert.equal(stopped.s.parkingBrake,true);
});
test("no call says what did not happen",()=>{
  const f=loseEngine(72000,1,(v,m)=>v>=m.plan.v1+1),ids=f.flight.told.filter(id=>CALLS.some(c=>c.id===id));
  assert.deepEqual(ids,["thrustSet","hundred","v1","rotate","positiveClimb","ended"]);
});
