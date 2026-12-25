// SPDX-License-Identifier: GPL-2.0-only
// The take-off from the roll to 3000 ft, as the forces make it, compared with the runway and with how A320s really fly.
import test from "node:test";
import assert from "node:assert/strict";
import {KNOT,FOOT,airAt,indicated} from "../src/air-logic.mjs";
import {DEPARTURE_OBSTACLES,RUNWAY} from "../src/airport-logic.mjs";
import {newClock,passFrame,setGoal,skip} from "../src/clock-logic.mjs";
import {initialDeparture} from "../src/departure-logic.mjs";
import {beginTakeoff,initialMotion,placeOnRunway,stopTakeoff} from "../src/motion-logic.mjs";
import {advance,operate} from "../src/sim.mjs";
import {CALLS} from "../src/takeoff-program-logic.mjs";
import {takeoffPlan} from "../src/takeoff-speeds-logic.mjs";
import {withBothEngines} from "./aircraft-kit.mjs";
import {rolling,stepsOf,until} from "./motion-kit.mjs";

const DEGREE=Math.PI/180,TAIL_TOUCHES=11.7*DEGREE,over=s=>s.motion.phase==="ended"||s.motion.phase==="stopped";
const between=(value,low,high,what)=>assert.ok(value>=low&&value<=high,what+" "+value+" is not within "+low+" to "+high);

/** Flies one take-off and notes what matters. */
function fly(mass,flaps=1,conditions={}){
  const flight=rolling(mass,flaps,conditions),{s}=flight,start=s.motion.u,seen={flight,start,top:0,drop:0,load:0,groundPitch:0,pitch:0,gradient:9,path:[],raised:[]};
  seen.seconds=until(flight,over,240,({motion:m})=>{
    if(m.height===0)seen.groundPitch=Math.max(seen.groundPitch,m.pitch);
    else seen.liftOff??={u:m.u,speed:m.airspeed,steps:seen.path.length};
    if(m.height>=35*FOOT)seen.screen??=m.u;
    if(m.height>=200*FOOT)seen.gradient=Math.min(seen.gradient,m.verticalSpeed/m.groundSpeed);
    seen.load=Math.max(seen.load,m.load);seen.pitch=Math.max(seen.pitch,m.pitch);
    seen.top=Math.max(seen.top,m.airspeed);seen.drop=Math.max(seen.drop,seen.top-m.airspeed);
    seen.path.push([m.u,m.height]);
    if(m.phase!=="roll")seen.raised.push(m.pitch/DEGREE);
  });
  return seen;
}
const CASES=[[64000,1],[72000,1],[77000,1],[79000,1],[64000,2],[77000,3]],flights=CASES.map(([mass,flaps])=>({mass,flaps,...fly(mass,flaps)}));

test("every weight leaves the runway in time and climbs as the departure asks",()=>{
  for(const f of flights){
    const name=f.mass+" kg, flaps "+f.flaps,m=f.flight.s.motion;
    assert.equal(m.phase,"ended",name);
    assert.ok(f.screen<RUNWAY.length,name+": 35 ft at "+f.screen);
    assert.ok(f.screen-f.start<RUNWAY.takeoffRun/1.15,name+": 15 percent to spare, "+(f.screen-f.start));
    assert.ok(f.gradient>=RUNWAY.minimumClimb,name+": climbs "+f.gradient);
    assert.ok(f.groundPitch<TAIL_TOUCHES-DEGREE,name+": pitch on the ground "+f.groundPitch/DEGREE);
    assert.ok(f.pitch<=18.2*DEGREE&&f.load<1.26,name+": pitch "+f.pitch/DEGREE+", load "+f.load);
    assert.ok(f.drop<2*KNOT,name+": loses "+f.drop/KNOT+" kt");
    assert.ok(Math.abs(m.height-3000*FOOT)<1&&Math.abs(m.v)<.05&&m.gear===0,name+" "+m.height+" "+m.v);
    for(const o of DEPARTURE_OBSTACLES){
      const at=f.path.find(([u])=>u>=o.u);
      if(at)assert.ok(at[1]+RUNWAY.elevation>o.top+10,name+": "+o.id+" is "+o.top+" m high, aircraft "+at[1]);
    }
  }
});
test("the nose goes up in one movement and stays there, in five to six seconds at the weight of the demonstration",()=>{
  // Airbus: about 3 degrees a second to about 15 degrees, then the guidance. raised: degrees every .02 s from VR on.
  for(const f of flights){
    const name=f.mass+" kg, flaps "+f.flaps,settled=f.raised[12*50],up=f.raised.slice(0,20*50);
    between(settled,14,16.5,name+" pitch of the climb");
    between(up.findIndex(v=>v>=settled-.8)*.02,4.5,7.2,name+" seconds"); // 72 t with reduced thrust is the slowest: the margin to the stall holds the nose
    let top=0,least=0,fastest=0;up.forEach((v,i)=>{top=Math.max(top,v);least=Math.max(least,top-v);if(i)fastest=Math.max(fastest,(v-up[i-1])/.02);});
    assert.ok(Math.max(...up.slice(0,12*50))<settled+.1&&least<.1,name+": goes too far and comes back");
    assert.ok(fastest<3.05,name+": "+fastest+" degrees a second");
  }
  between(flights[0].raised.findIndex(v=>v>=15)*.02,5,6,"seconds to 15 degrees");
});
test("the numbers lie where A320s are seen to fly",()=>{
  // Ranges of WRAP (Sun, Ellerbroek and Hoekstra, TU Delft 2019) from ADS-B of the A320, as noted in REFERENCES.
  for(const f of flights){
    const name=f.mass+" kg, flaps "+f.flaps,after=u=>f.path.find(p=>p[0]>=u);
    if(f.mass>=70000)between(f.liftOff.speed,74.5,96,name+" lift-off speed");
    else between(f.liftOff.speed,68,96,name+" lift-off speed of a light aircraft");
    between(f.liftOff.u-f.start,1060,2240,name+" lift-off distance");
    between(f.liftOff.speed/(f.liftOff.steps*.02),1.5,2.37,name+" mean acceleration");
    const climb=(3000*FOOT-35*FOOT)/((f.path.length-f.path.indexOf(after(f.screen)))*.02);
    between(climb,9.15,16.04,name+" climb rate");
  }
});
test("the numbers are those of the plan",()=>{
  // [weight, V1, VR, V2, lift-off and 35 ft in metres after the start of the roll]
  for(const [mass,v1,vr,v2,lift,screen] of [[64000,135,138,144,1331,1602],[72000,144,147,153,1702,2073],[77000,149,152,158,1526,1821],[79000,151,154,161,1606,1905]]){
    const f=flights.find(x=>x.mass===mass&&x.flaps===1),{plan,liftOff}=f.flight.s.motion;
    assert.deepEqual([plan.v1,plan.vr,plan.v2],[v1,vr,v2]);
    between(f.liftOff.u-f.start,lift-3,lift+3,mass+" lift-off");between(f.screen-f.start,screen-3,screen+3,mass+" 35 ft");
    between(liftOff,f.liftOff.steps*.02,f.liftOff.steps*.02+.021,"the moment of the lift-off is noted");
  }
  assert.ok(Math.abs(flights[0].seconds-133)<=1&&Math.abs(flights[0].flight.s.motion.u-9179)<5);
});
test("a new roll forgets the last lift-off, and what is burned shows in the temperature",()=>{
  const {s}=flights[0].flight,e=s.engines[0];assert.ok(s.motion.liftOff>30);
  between(e.egt,780,830,"climb thrust, N1 "+e.n1);
  placeOnRunway(s);assert.equal(s.motion.liftOff,null);s.motion.liftOff=5;beginTakeoff(s,takeoffPlan(64000));assert.equal(s.motion.liftOff,null);
  const full=rolling(77000);let hottest=0;until(full,s2=>s2.motion.height>50,90,s2=>{hottest=Math.max(hottest,s2.engines[1].egt);});
  between(hottest,840,850,"full thrust");
});
test("flaps, gear and calls come in their order",()=>{
  const wanted=["thrustSet","hundred","v1","rotate","positiveClimb","climbThrust","ended"];
  for(const f of flights)assert.deepEqual(f.flight.told.filter(id=>CALLS.some(c=>c.id===id)),wanted,String(f.mass));
  assert.equal(flights[0].flight.s.flapLever,0);assert.equal(flights[0].flight.s.flaps,0);
  assert.ok(flights.every(f=>f.flight.s.flapLever<=1));
});
test("giving up just below V1 ends on the runway, dry with full weight and wet with the earlier V1",()=>{
  for(const [mass,conditions,at] of [[64000,{},1993],[72000,{},2427],[79000,{},2440],[64000,{wet:true},1847],[72000,{wet:true},2231],[79000,{wet:true},2586]]){
    const flight=rolling(mass,1,conditions),{s}=flight,start=s.motion.u;let asked=false,was=0;
    until(flight,over,240,()=>{
      // The panels come out once, all the way, and stay.
      const least=Math.min(...s.spoilers);assert.ok(least>=was);was=least;
      if(!asked)assert.equal(least+s.groundSpoilers,0);
      if(!asked&&indicated(s.motion.airspeed,airAt(s.motion.plan.weather,0))>=(s.motion.plan.v1-1)*KNOT){asked=stopTakeoff(s);assert.ok(asked);}
    });
    const m=s.motion,name=mass+(conditions.wet?" wet":" dry");
    assert.equal(m.phase,"stopped",name);assert.ok(flight.told.includes("stop")&&flight.told.at(-1)==="stopped");
    assert.ok(m.u-start<RUNWAY.accelerateStop&&m.u<RUNWAY.length+51,name+": stops at "+m.u);
    between(m.u,at-3,at+3,name);assert.ok(m.u<RUNWAY.length,name);
    assert.deepEqual([s.spoilers,s.groundSpoilers,s.speedBrakeLever],[[50,50,50,50,50],1,0]);
    assert.ok(s.engines[0].n1<21&&m.height===0&&m.pitch===0);
  }
});
test("above V1 the take-off goes on",()=>{
  const flight=rolling(64000),{s}=flight;let refused=0;
  until(flight,over,240,()=>{if(s.motion.airspeed*.996>=(s.motion.plan.v1+1)*KNOT&&!stopTakeoff(s))refused++;});
  assert.ok(refused>1000);assert.equal(s.motion.phase,"ended");
});
test("an engine that stops before V1 ends the roll, after V1 the other one carries on",()=>{
  for(const [knots,phase] of [[80,"stopped"],[137,"ended"]]){
    const flight=rolling(64000),{s}=flight;let cut=false;
    until(flight,over,400,()=>{if(!cut&&s.motion.airspeed>=knots*KNOT){cut=true;operate(s,"Lcutoff");}});
    assert.equal(s.motion.phase,phase,knots+" kt");
    assert.ok(phase==="stopped"||s.motion.height>900);
    assert.ok(Object.values(s.motion).every(x=>typeof x!=="number"||Number.isFinite(x)));
  }
});
test("the same take-off is the same, at any speed of time, in any picture rate and after loading",()=>{
  const plain=x=>JSON.parse(JSON.stringify(x)),whole=rolling(70000);skip(whole.clock,100,stepsOf(whole));
  for(const [factor,frame] of [[1,1/60],[4,1/30],[2,1/144],[16,1/60]]){
    const flight=rolling(70000),steps=stepsOf(flight);setGoal(flight.clock,factor,true);
    while(flight.clock.ticks<5000)passFrame(flight.clock,frame,steps);
    // Saved in the middle of the roll and loaded into a fresh page.
    const loaded={...plain({s:flight.s,clock:flight.clock}),told:flight.told},rest=stepsOf(loaded);
    setGoal(loaded.clock,1,true);loaded.clock.owed=0;
    skip(loaded.clock,(whole.clock.ticks-loaded.clock.ticks)/100,rest);
    assert.equal(loaded.clock.ticks,whole.clock.ticks);
    assert.deepEqual(loaded.s,plain(whole.s),factor+" times");assert.deepEqual(loaded.told,whole.told);
  }
});
test("targets of the FCU never move the aircraft",()=>{
  const a=rolling(70000),b=rolling(70000);
  Object.assign(b.s,{speed:399,heading:270,altitude:100});
  skip(a.clock,90,stepsOf(a));skip(b.clock,90,stepsOf(b));
  assert.deepEqual(a.s.motion,b.s.motion);
});
test("the systems alone never move the aircraft",()=>{
  const s=withBothEngines();advance(s,120);assert.deepEqual([s.motion,s.departure],[initialMotion(),initialDeparture()]);
  assert.equal(initialMotion().phase,"parked");assert.equal(newClock().ticks,0);
});
