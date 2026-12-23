// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {SELF_TESTS,newSelfTest,stepSelfTest,selfTestReady,selfTestProgress,newWarmUp,stepWarmUp,warmedUp,warmUpProgress} from "../src/system-timer-logic.mjs";
import {random,uneven,run,close} from "./timing-kit.mjs";

const DURATIONS={displayTest:15,warningComputerTest:50,mcduTest:45,guidanceComputerTest:120,fcuTest:10,standbyTest:90};
const power=key=>(t,s)=>stepSelfTest(t,s,true,key);
const passed=key=>stepSelfTest(newSelfTest(),DURATIONS[key],true,key);

test("each self test takes its time",()=>{
  assert.deepEqual(SELF_TESTS,Object.keys(DURATIONS));
  for(const [key,seconds] of Object.entries(DURATIONS)){
    const near=stepSelfTest(newSelfTest(),seconds-.01,true,key);
    assert.equal(selfTestReady(near),false,key);
    close(selfTestProgress(near,key),{id:key,share:(seconds-.01)/seconds,remaining:.01});
    assert.equal(selfTestReady(passed(key)),true,key);assert.equal(selfTestProgress(passed(key),key),null);
    assert.equal(selfTestReady(stepSelfTest(newSelfTest(),1e12,true,key)),true);
    assert.equal(selfTestProgress(newSelfTest(),key),null,"nothing runs without power");
  }
});
test("a display that lost power for less than 10 s does not test again, the others do",()=>{
  for(const key of SELF_TESTS){
    const after=off=>stepSelfTest(stepSelfTest(passed(key),off,false,key),0,true,key);
    for(const off of [0,9.99,10,1e9])assert.equal(selfTestReady(after(off)),key==="displayTest"&&off<10,key+" "+off);
  }
  let off=passed("displayTest");
  for(let i=0;i<100;i++)off=stepSelfTest(off,.1,false,"displayTest");
  assert.equal(selfTestReady(stepSelfTest(off,0,true,"displayTest")),false,"100 small steps are 10 s");
});
test("a loss of power at any moment of a test starts it again",()=>{
  for(const [key,seconds] of Object.entries(DURATIONS))for(let moment=0;moment<seconds;moment+=.5){
    const lost=stepSelfTest(stepSelfTest(newSelfTest(),moment,true,key),.1,false,key);
    assert.equal(selfTestReady(lost),false);
    close(selfTestProgress(stepSelfTest(lost,0,true,key),key).remaining,seconds);
  }
});
test("the warm-up takes 300 s of running and starts again after a stop",()=>{
  const on=(w,s)=>stepWarmUp(w,s,true);
  assert.equal(warmUpProgress(newWarmUp()),null);
  close(warmUpProgress(on(newWarmUp(),75)),{id:"warmUp",share:.25,remaining:225});
  assert.equal(warmedUp(on(newWarmUp(),299.99)),false);assert.equal(warmedUp(on(newWarmUp(),300)),true);
  assert.equal(warmUpProgress(on(newWarmUp(),1e12)),null);
  for(let moment=0;moment<=300;moment+=5){
    const again=on(stepWarmUp(on(newWarmUp(),moment),.1,false),0);
    assert.equal(warmedUp(again),false);close(warmUpProgress(again).remaining,300);
  }
  for(const bad of [-1,NaN,Infinity])close(on(newWarmUp(),bad),on(newWarmUp(),0));
});
test("one long step equals many small ones",()=>{
  const next=random(2);
  for(let round=0;round<300;round++){
    const key=SELF_TESTS[round%SELF_TESTS.length],total=next()*200;
    close(run(newSelfTest(),uneven(total,next),power(key)),power(key)(newSelfTest(),total));
    const on=(w,s)=>stepWarmUp(w,s,true);
    close(run(newWarmUp(),uneven(total*3,next),on),on(newWarmUp(),total*3));
  }
});
