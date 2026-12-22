// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {FACTORS,LONGEST_FRAME,MOTION_STEP,SYSTEM_STEP,clockSeconds,newClock,passFrame,skip} from "../src/clock-logic.mjs";

/** Writes down every step in order. */
function recorder(){const log=[];return {log,motion:t=>log.push("m"+t),system:t=>log.push("s"+t)};}

test("a second is fifty steps of movement and four of the systems, in a fixed order",()=>{
  const clock=newClock(),steps=recorder();skip(clock,1,steps);
  assert.equal(steps.log.filter(x=>x==="m"+MOTION_STEP).length,50);
  assert.equal(steps.log.filter(x=>x==="s"+SYSTEM_STEP).length,4);
  assert.ok(Math.abs(clockSeconds(clock)-1)<1e-9);
});
test("the steps are the same however the pictures come and however fast time runs",()=>{
  const wanted=recorder();skip(newClock(),30,wanted);
  for(const factor of FACTORS)for(const frame of [1/144,1/60,1/59.94,1/30,.07]){
    const clock=Object.assign(newClock(),{factor}),steps=recorder();
    while(steps.log.length<wanted.log.length)passFrame(clock,frame,steps);
    assert.deepEqual(steps.log.slice(0,wanted.log.length),wanted.log,factor+" times, "+frame);
  }
});
test("a hidden page or a stutter is not made up for",()=>{
  const clock=newClock(),steps=recorder();passFrame(clock,60,steps);
  assert.ok(Math.abs(clockSeconds(clock)-LONGEST_FRAME)<1e-9);
  for(const odd of [0,-1,NaN])passFrame(clock,odd,steps);
  assert.ok(Math.abs(clockSeconds(clock)-LONGEST_FRAME)<1e-9);
});
test("pause holds everything, also when a step asks for it",()=>{
  const clock=newClock(),steps=recorder();clock.paused=true;
  passFrame(clock,.1,steps);skip(clock,5,steps);assert.equal(steps.log.length,0);
  clock.paused=false;
  let n=0;skip(clock,5,{motion:()=>{if(++n===10)clock.paused=true;},system:()=>{}});
  assert.equal(n,10);
  clock.paused=false;passFrame(clock,.02,{motion:()=>n++,system:()=>{}});assert.equal(n,11,"no time was saved up");
});
test("a saved clock goes on where it was",()=>{
  const a=newClock(),one=recorder(),two=recorder();
  for(let i=0;i<37;i++)passFrame(a,1/60,recorder());
  const b=JSON.parse(JSON.stringify(a));
  for(let i=0;i<100;i++){passFrame(a,1/60,one);passFrame(b,1/60,two);}
  assert.deepEqual(one.log,two.log);assert.deepEqual(a,b);
});
