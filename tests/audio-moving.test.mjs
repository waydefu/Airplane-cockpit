// SPDX-License-Identifier: GPL-2.0-only
import assert from "node:assert/strict";
import test from "node:test";
import {ITEMS,engineLayers} from "../src/audio-items.mjs";
import {bladeNoise,buzzSaw,fanTipMach,fanWhine,tailPipe,thrustHum,thrustRoar,tyreNoise,windNoise} from "../src/audio-moving-logic.mjs";
import {LEAP,WHINE_HZ} from "../src/audio-beds.mjs";
import {IDLE_N1,IDLE_N2} from "../src/engine-logic.mjs";
import {TAKEOFF_N1} from "../src/engine-power-logic.mjs";
import {wayTo} from "../src/mix-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {writeOutsidePose} from "../src/views-outside.mjs";

const loops=Object.entries(ITEMS.moving.now.loops),db=v=>20*Math.log10(v),moving=motion=>{const s=initialState();Object.assign(s.motion,motion);return s;};
test("an aircraft on its stand sounds as before, with its engines at idle too",()=>{
  const s=initialState();for(const [name,{hear}] of loops)assert.equal(hear(s).level,0,name);
  for(const e of s.engines)Object.assign(e,{phase:"idle",n1:IDLE_N1,n2:IDLE_N2});
  for(const [name,{hear}] of loops)assert.equal(hear(s).level,0,name);
  const idle=engineLayers(s.engines[0]);for(const name of ["core","shaft","deep","fan"]){assert.ok(Math.abs(idle[name].level-1)<1e-9,name);assert.ok(Math.abs(idle[name].rate-1)<1e-9,name);}
});
test("thrust is heard of the engine that gives it, and only while it burns",()=>{
  let last=0;for(let n1=IDLE_N1+2;n1<=TAKEOFF_N1;n1+=2){const {level,rate}=thrustRoar(n1);assert.ok(level>=last&&rate>0);last=level;}
  assert.ok(Math.abs(last-1)<.05);
  const s=initialState();Object.assign(s.engines[0],{phase:"idle",n1:TAKEOFF_N1,n2:106.8});
  const {engine1Thrust,engine2Thrust}=ITEMS.moving.now.loops;
  assert.ok(engine1Thrust.hear(s).level>.95);assert.equal(engine2Thrust.hear(s).level,0);
  s.engines[0].phase="stopping";assert.equal(engine1Thrust.hear(s).level,0);
});
test("the tones go on upwards with their shafts, without a corner at idle",()=>{
  const at=n1=>engineLayers({phase:"idle",n1,n2:IDLE_N2+(n1-IDLE_N1)*.5723});
  for(const name of ["core","shaft","deep","fan"]){
    let last=at(IDLE_N1)[name].rate;assert.ok(Math.abs(last-1)<1e-9,name);
    for(let n1=IDLE_N1;n1<=TAKEOFF_N1;n1+=.5){const {rate}=at(n1)[name];assert.ok(rate>=last&&rate-last<.05,name+" at "+n1);last=rate;}
  }
  assert.ok(Math.abs(at(TAKEOFF_N1).fan.rate-TAKEOFF_N1/IDLE_N1)<1e-9,"the fan by N1");assert.ok(Math.abs(at(TAKEOFF_N1).shaft.rate-(IDLE_N2+(TAKEOFF_N1-IDLE_N1)*.5723)/IDLE_N2)<1e-9,"the shaft by N2");
});
test("tyres are heard by speed, 34 dB for ten times as much, and not in the air",()=>{
  const at=(groundSpeed,height=0)=>tyreNoise(moving({groundSpeed,height})).level;
  assert.equal(at(0),0);assert.ok(Math.abs(db(at(75)/at(15))-34*Math.log10(5))<.1);assert.equal(at(75,.5),0);assert.equal(at(75,900),0);
});
test("wind is heard by airspeed and not by what is selected",()=>{
  const at=airspeed=>windNoise(moving({airspeed})).level;
  assert.equal(at(0),0);assert.equal(at(5),0,"a breeze on the stand belongs to the weather");assert.ok(at(75)>at(50)&&at(50)>at(30));assert.ok(Math.abs(db(at(75)/at(37.5))-50*Math.log10(2))<.1);
  const s=initialState();if(s.fcu)s.fcu.speed=300;assert.equal(windNoise(s).level,0);
});
test("the buzz-saw comes with the speed of sound at the blade tips, follows N1 and goes with the thrust",()=>{
  assert.ok(fanTipMach(76)>1&&fanTipMach(TAKEOFF_N1)>1.1&&fanTipMach(TAKEOFF_N1)<1.25);
  for(let n1=0;n1<=65;n1+=5)assert.equal(buzzSaw(n1).level,0,"N1 "+n1);
  assert.ok(buzzSaw(76).level>.5,"heard at the usual reduced thrust");
  let last=0;for(let n1=65;n1<=TAKEOFF_N1;n1+=.5){const {level}=buzzSaw(n1);assert.ok(level>=last&&level-last<.12,"a jump at "+n1);last=level;}
  assert.ok(Math.abs(buzzSaw(80).rate/buzzSaw(75).rate-80/75)<1e-9);
  const s=initialState(),[one,two]=["engine1Buzz","engine2Buzz"].map(n=>ITEMS.moving.now.loops[n]);
  for(const e of s.engines)Object.assign(e,{phase:"idle",n1:76,n2:102.2});
  const beat=two.hear(s).rate/one.hear(s).rate;assert.ok(beat>1.002&&beat<1.02,"the two beat against each other");
  s.engines[0].phase="stopping";assert.equal(one.hear(s).level,0);
});
test("thrust swells evenly in dB with the real N1, and gets more to it on the way: first the hum, then the roar, then the saw",()=>{
  // At the full take-off thrust hum and roar have the same share of what is added.
  const loud=n1=>10*Math.log10(1+(10**.6-1)*(thrustRoar(n1).level**2+thrustHum(n1).level**2)/2);
  for(let n1=IDLE_N1+4;n1<TAKEOFF_N1;n1+=4)assert.ok(Math.abs(loud(n1+2)-loud(n1)-6*2/(TAKEOFF_N1-IDLE_N1))<.02,"N1 "+n1);
  assert.ok(thrustHum(35).level>3*thrustRoar(35).level,"the deep end grows first");
  const steps=[IDLE_N1,35,50,65,76,TAKEOFF_N1],made=f=>steps.map(n1=>f(n1).level);
  for(const f of [thrustHum,thrustRoar])made(f).forEach((v,i,all)=>assert.ok(!i||v>all[i-1],f.name+" does not grow up to N1 "+steps[i]));
  const step=(f,from,to)=>f(to).level-f(from).level;
  assert.ok(step(thrustRoar,50,65)>step(thrustRoar,20,35)&&step(thrustRoar,50,65)>step(thrustHum,50,65),"then the roar");
  assert.equal(buzzSaw(65).level,0);assert.ok(buzzSaw(70).level>.1&&buzzSaw(76).level>buzzSaw(70).level,"the saw last");
  assert.ok(thrustHum(80).rate>thrustHum(40).rate&&thrustHum(80).rate<1.5*thrustHum(40).rate,"it gets brighter with the thrust, but is no tone that turns with the fan");
});
test("the whistle of the fan climbs with the real N1 and is not there at idle",()=>{
  assert.equal(fanWhine(IDLE_N1).level,0);assert.equal(fanWhine(25).level,0);let last=fanWhine(25.5);
  for(let n1=26;n1<=TAKEOFF_N1;n1+=.5){const now=fanWhine(n1);assert.ok(now.level>last.level&&now.level-last.level<.03&&now.rate>last.rate,"at "+n1);last=now;}
  assert.ok(Math.abs(fanWhine(80).rate*WHINE_HZ-18*.8*LEAP.n1Hz)<1e-6,"18 blades pass with every turn");
  const s=initialState();Object.assign(s.engines[0],{phase:"idle",n1:TAKEOFF_N1,n2:106.8});const {engine1Whine,engine2Whine}=ITEMS.moving.now.loops;
  assert.ok(engine1Whine.hear(s).level>.95);assert.equal(engine2Whine.hear(s).level,0);s.engines[0].phase="stopping";assert.equal(engine1Whine.hear(s).level,0);
});
test("the blades of the fan and the tail pipe are heard from the start on and grow with the real N1, without a jump",()=>{
  assert.equal(bladeNoise(0).level,0);assert.ok(bladeNoise(6).level>.4,"early in a start");
  for(const f of [bladeNoise,tailPipe]){let last=f(IDLE_N1);assert.ok(Math.abs(last.level-1)<1e-9&&Math.abs(last.rate-1)<1e-9,f.name);
    for(let n1=IDLE_N1+1;n1<=TAKEOFF_N1;n1++){const now=f(n1);assert.ok(now.level>last.level&&now.level-last.level<.06&&now.rate>last.rate,f.name+" at "+n1);last=now;}}
  const wash=(phase,n2=40)=>engineLayers({phase,n1:n2*.286,n2,starterTurning:phase!=="stopping"}).wash.level;
  assert.equal(wash("motoring",25),0,"no hot air before light-off");assert.ok(wash("lit")>.3);assert.equal(wash("stopping"),0);
});
test("ahead of the nose the fan stands out, behind the tail the tail pipe",()=>{
  const from=id=>{const ear=[];writeOutsidePose(ear,id,2);return n=>wayTo(n,ear.slice(0,6)).gain;},nose=from("outFront"),tail=from("outTail");
  assert.ok(db(nose("inlet1")/tail("inlet1"))>8);assert.ok(db(tail("pipe1")/nose("pipe1"))>6);
});
