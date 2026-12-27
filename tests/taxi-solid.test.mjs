// SPDX-License-Identifier: GPL-2.0-only
// Whatever the user does, nothing solid is touched, and there is always a way on.
import test from "node:test";
import assert from "node:assert/strict";
import {departureView} from "../src/departure-view-logic.mjs";
import {askByHand,chooseProgram,towBack} from "../src/taxi-control-logic.mjs";
import {beyondHolding,clearance,solidsNow} from "../src/taxi-ground-logic.mjs";
import {TAXI_ANSWERS} from "../src/taxi-texts.mjs";
import {atStage,until,wait} from "./motion-kit.mjs";
import {HOLD,byHand,place,route} from "./taxi-kit.mjs";

test("nothing solid is ever touched, whatever the hands do, and there is always a way on",()=>{
  let seed=7;const random=()=>(seed=seed*16807%2147483647)/2147483647;const met=new Set();
  for(let run=0;run<24;run++){
    const flight=byHand([route.pushEnd,200,330,480][run%4],{speed:run%3*3}),{s}=flight,bias=random()*2-1;let closest=99;
    for(let i=0;i<40;i++){
      askByHand(s,{steer:Math.max(-1,Math.min(1,bias+random()-.5)),power:random(),brake:random()<.1?1:0});
      wait(flight,2,x=>{closest=Math.min(closest,clearance(x.motion,solidsNow(x.motion.furthest),20).metres);});
    }
    assert.ok(closest>=.49,"run "+run+": "+closest);if(s.motion.trouble)met.add(s.motion.trouble);
    askByHand(s,{steer:0,power:0,brake:1});wait(flight,8);
    if(s.departure.stage==="taxi"){if(chooseProgram(s).startsWith("自動接不回")){towBack(s);assert.equal(chooseProgram(s),TAXI_ANSWERS.givenJoin);}until(flight,atStage("holding"),900);}
  }
  assert.ok(met.size>=2,[...met].join());
});
test("on the grass nothing solid is touched either: here it came over the edge towards the way of the vehicles",()=>{
  const flight=byHand(600,{u:1533.03,v:421.72,heading:.952,speed:8.36}),{s}=flight;askByHand(s,{steer:-.526,power:.8});let least=99,grass=false;
  wait(flight,12,x=>{grass||=x.motion.trouble==="grass";least=Math.min(least,clearance(x.motion,solidsNow(x.motion.furthest),20).metres);});
  assert.ok(grass,"it was on the grass");assert.equal(s.motion.groundSpeed,0);assert.ok(least>=.49,least+" m");
});
test("straight at a parked aircraft: it stops in front of it, and gets away by steering or by a tow",()=>{
  const flight=byHand(300,{u:1306,v:200,heading:Math.PI/2}),{s}=flight;askByHand(s,{power:1});until(flight,x=>x.motion.trouble!=="",60);until(flight,x=>x.motion.groundSpeed===0,20);
  const {metres}=clearance(s.motion,solidsNow(s.motion.furthest));assert.equal(s.motion.trouble,"aircraft");assert.ok(metres>=.5&&metres<4,metres+"");
  const at=place(s.motion);wait(flight,10);assert.deepEqual(place(s.motion),at);assert.match(departureView(s).title,/停著的飛機/);
});
test("past the marking without a clearance: braked, told, and it waits there; the marking of CC leads nowhere",()=>{
  const flight=byHand(HOLD-60,{speed:7}),{s}=flight;askByHand(s,{power:.3});until(flight,x=>x.motion.groundSpeed===0,60);
  assert.equal(beyondHolding(s.motion),"W");assert.ok(Math.abs(s.motion.v)>60,"far from the runway");
  until(flight,atStage("holding"),2);assert.equal(s.motion.overran,true);assert.match(departureView(s).detail,/衝過了等待點的標線/);
  until(flight,atStage("liningUp"),60);assert.equal(chooseProgram(s),TAXI_ANSWERS.givenJoin);until(flight,atStage("lineUp"),400);assert.ok(Math.abs(s.motion.v)<.3);
  const other=byHand(300,{u:1232.5,v:150,heading:-Math.PI/2,speed:4});askByHand(other.s,{power:.5});until(other,x=>x.motion.groundSpeed===0,60);
  assert.equal(other.s.motion.trouble,"CC");assert.ok(other.s.motion.v>60);assert.equal(departureView(other.s).main.does,"towBack");assert.match(chooseProgram(other.s),/標線/);
});
