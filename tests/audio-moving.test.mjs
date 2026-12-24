// SPDX-License-Identifier: GPL-2.0-only
import assert from "node:assert/strict";
import test from "node:test";
import {ITEMS,engineLayers} from "../src/audio-items.mjs";
import {thrustRoar,tyreNoise,windNoise} from "../src/audio-moving-logic.mjs";
import {IDLE_N1,IDLE_N2} from "../src/engine-logic.mjs";
import {TAKEOFF_N1} from "../src/engine-power-logic.mjs";
import {initialState} from "../src/sim.mjs";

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
