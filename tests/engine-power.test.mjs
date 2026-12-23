// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {MAX_TAKEOFF_MASS} from "../src/aircraft-size-logic.mjs";
import {KNOT,REPORTED,airAt,indicated,speedForLift,trueAirspeed} from "../src/air-logic.mjs";
import {SCENARIOS} from "../src/atc.mjs";
import {IDLE_N1,IDLE_N2} from "../src/engine-logic.mjs";
import {IDLE_THRUST,RATED_THRUST,TAKEOFF_N1,advancePower,engineThrust,n1For,thrustKept,thrustShare} from "../src/engine-power-logic.mjs";
import {takeoffPlan,takeoffSpeeds} from "../src/takeoff-speeds-logic.mjs";
import {advance,initialState,operate} from "../src/sim.mjs";
import {withBothEngines,withEngine2} from "./aircraft-kit.mjs";

const near=(actual,wanted,within,what="")=>assert.ok(Math.abs(actual-wanted)<=within,what+" "+actual+" instead of "+wanted);
const STANDARD={qnh:1013.25,celsius:15};
function secondsTo(s,i,share,reached){
  for(let t=0;t<60;t+=.02){
    if(reached(s.engines[i]))return t;
    advancePower(s,i,share,.02);
  }
  throw Error("never reached");
}

test("the standard atmosphere has its published values",()=>{
  const sea=airAt(STANDARD,0),high=airAt(STANDARD,1000);
  near(sea.density,1.225,1e-3);near(sea.sound,340.3,.1);near(high.density,1.1117,1e-3);near(high.pressureRatio,.8870,5e-4);
  near(indicated(trueAirspeed(80,high),high),80,1e-9);
  near(indicated(80,sea),80,1e-3);
  near(speedForLift(64000,122.6,2)**2*.5*1.225*122.6*2,64000*9.80665,1e-6);
});
test("the weather is the one that the ATIS demonstration reads out",()=>{
  for(const scenario of SCENARIOS.filter(x=>x.channel==="ATIS")){
    const text=scenario.lines.flatMap(l=>l.cues.map(c=>c.en)).join(" ");
    assert.match(text,new RegExp("QNH "+REPORTED.qnh));assert.match(text,new RegExp("Temperature "+REPORTED.celsius+","));
    assert.match(text,/Wind 090 degrees, 4 knots/);
  }
  near(REPORTED.headwind/KNOT,4,1e-9);
});
test("thrust runs from idle to the rated value",()=>{
  assert.equal(thrustShare(0),0);
  assert.equal(IDLE_THRUST,8250,"of the LEAP-1A");near(thrustShare(IDLE_N1)*RATED_THRUST,IDLE_THRUST,1e-6);near(thrustShare(TAKEOFF_N1),1,1e-12);
  for(const share of [.07,.3,.78,1])near(thrustShare(n1For(share)),share,1e-9);
  assert.equal(n1For(0),IDLE_N1);
  near(thrustKept(0,1),1,.001);
  const rolling=thrustKept(.23,1);assert.ok(rolling>.7&&rolling<.85,"at lift-off "+rolling);
  assert.ok(thrustKept(.25,.9)<thrustKept(.25,1));
});
test("an engine speeds up slowly at first, then quickly, and comes back to idle exactly",()=>{
  const s=withBothEngines(),e=s.engines[0];
  const half=secondsTo(s,0,1,x=>x.n1>=50),full=secondsTo(s,0,1,x=>x.n1>=TAKEOFF_N1-.5);
  assert.ok(half>6&&half<13&&full<6,"half "+half+", then full "+full);
  assert.ok(e.n2>106&&e.n2<107&&e.ff>3000&&e.ff<=3100);assert.ok(e.n1<101&&e.n2<116.5,"limits of the data sheet");
  secondsTo(s,0,1,x=>x.n1===TAKEOFF_N1);
  secondsTo(s,0,0,x=>x.n1===IDLE_N1);
  assert.equal(e.n2,IDLE_N2);near(e.ff,290,1e-6);
});
test("the rules of the systems leave the power alone, and only a burning engine pushes",()=>{
  const s=withEngine2(),air=airAt(REPORTED,0);
  secondsTo(s,1,.5,x=>x.n1===n1For(.5));
  const {n1,ff}=s.engines[1],fuel=s.fuel.used[1];
  for(let i=0;i<40;i++)advance(s,.25);
  assert.deepEqual([s.engines[1].n1,s.engines[1].ff],[n1,ff]);
  near(s.fuel.used[1]-fuel,ff/360,.01,"ten seconds of fuel");
  near(engineThrust(s,1,0,air),RATED_THRUST*.5,RATED_THRUST*.01);
  assert.equal(engineThrust(s,0,0,air),0);
  advancePower(s,0,1,30);assert.equal(s.engines[0].n1,initialState().engines[0].n1,"an engine that is off is not moved");
  operate(s,"Rcutoff");advance(s,1);assert.equal(engineThrust(s,1,0,air),0);
});
test("the exhaust gets hotter with the thrust, follows it and comes back to idle",()=>{
  const s=withBothEngines(),e=s.engines[0];for(let i=0;i<80;i++)advance(s,.25);assert.equal(e.egt,520);
  let was=e.egt;
  for(const share of [.1,.3,.6,.78,1]){
    secondsTo(s,0,share,x=>x.n1===n1For(share));for(let i=0;i<80;i++)advance(s,.25);
    near(e.egt,520+330*(e.n1-IDLE_N1)/(TAKEOFF_N1-IDLE_N1),1e-6,"N1 "+e.n1);assert.ok(e.egt>was);was=e.egt;
  }
  assert.equal(e.egt,850);assert.equal(s.engines[1].egt,520);
  secondsTo(s,0,0,x=>x.n1===IDLE_N1);advance(s,1);assert.ok(e.egt>600,"it takes a moment");for(let i=0;i<80;i++)advance(s,.25);assert.equal(e.egt,520);
});
test("speeds are in their order and margins for every weight and flap position",()=>{
  for(const flaps of [1,2,3]){
    let before=null;
    for(let mass=60000;mass<=MAX_TAKEOFF_MASS;mass+=500){
      const v=takeoffSpeeds(mass,flaps),wet=takeoffSpeeds(mass,flaps,true);
      assert.ok(100<v.v1&&v.v1<=v.vr&&v.vr<v.v2&&v.v2<v.retract[1]&&v.retract[1]<v.retract[0]&&v.retract[0]<215,JSON.stringify(v));
      assert.ok(wet.v1<v.v1&&wet.vr===v.vr&&wet.v1>100);
      assert.ok(Object.values(v).flat().every(Number.isInteger));
      if(before)assert.ok(v.vr>=before.vr&&v.v2>=before.v2);
      before=v;
    }
  }
  assert.ok(takeoffSpeeds(70000,3).vr<takeoffSpeeds(70000,1).vr);
  const plan=takeoffPlan(70000,1);
  assert.equal(plan.flapsText,"1+F");near(plan.endAt,914.4,1e-6);assert.ok(plan.thrust>=.75&&plan.thrust<1);
  assert.equal(takeoffPlan(70000,1,{wet:true}).thrust,1);assert.equal(takeoffPlan(77000,2).thrust,1);
  near(takeoffPlan(70000,1,{ceiling:600}).endAt,600,1e-9);
  // "No ceiling" is still none after saving, whether it was left out, null or Infinity.
  for(const ceiling of [undefined,null,Infinity]){
    const plan=takeoffPlan(70000,1,{ceiling});
    near(plan.endAt,914.4,1e-9);near(takeoffPlan(70000,1,JSON.parse(JSON.stringify({ceiling}))).endAt,914.4,1e-9);
    assert.deepEqual(JSON.parse(JSON.stringify(plan)),plan);
  }
  // Everything was checked with the reported weather only, so no other can be asked for.
  assert.deepEqual(takeoffPlan(70000,1,{weather:{qnh:1000,celsius:38,headwind:-5}}).weather,{...REPORTED});
});
