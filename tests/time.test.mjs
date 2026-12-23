// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {afterStep,chooseFactor,endWait,isLimited,newTime,parkedLimits,smallest,waitFor} from "../src/time-logic.mjs";
import {TIMES} from "../src/timing-logic.mjs";
import {initialState,operate} from "../src/sim.mjs";
import {press,run,withApuBleed,withBothEngines} from "./aircraft-kit.mjs";

const task=id=>({id,text:"進行中",left:null,share:null});
const most=(s,options)=>smallest(parkedLimits(s,options));

test("each row of the parked aircraft",()=>{
  const cold=initialState(),free={most:16,why:""},own={most:1,why:""};
  assert.deepEqual(most(cold),own,"the next step is up to the user");
  for(const id of ["align1","apu","fuelling","clearing","coupling","uncoupling"])assert.deepEqual(most(cold,{running:[task(id)]}),free,id);
  assert.deepEqual(most(cold,{voice:true,running:[task("align1")]}),{most:1,why:"radio"});
  const s=withApuBleed();press(s,"eng_mode","Rcutoff");run(s,5);
  assert.deepEqual(most(s,{running:[task("engine2"),task("align1")]}),{most:1,why:"starting"});
  assert.deepEqual(most(s,{voice:true,running:[task("engine2")]}).most,1);
  run(s,55);assert.equal(s.engines[1].phase,"idle");
  assert.deepEqual(most(s),free,"warming up");
  run(s,TIMES.engineWarmUp.value);assert.deepEqual(most(s),own,"warm");
  assert.equal(most(withBothEngines()).most,16);
});
test("the smallest limit wins and keeps its reason",()=>{
  assert.deepEqual(smallest([]),{most:16,why:""});
  assert.deepEqual(smallest([{most:4,why:""},{most:2,why:"turning"},{most:2,why:"radio"}]),{most:2,why:"turning"});
});
test("what the user chooses holds as far as the limits allow",()=>{
  const time=newTime(),step=(...limits)=>afterStep(time,[],limits,[]);
  assert.equal(time.factor,1);
  for(const odd of [0,3,32,-1,NaN,"4",undefined])assert.equal(chooseFactor(time,odd),false);
  assert.equal(time.chosen,1);assert.ok(chooseFactor(time,4));assert.equal(time.factor,4);
  assert.equal(step(),"");
  assert.equal(step({most:8,why:"x"}),"","a limit above the wish is none");assert.ok(!isLimited(time));
  assert.equal(step({most:2,why:"turning"}),"limited");assert.deepEqual([time.factor,time.why,time.chosen,isLimited(time)],[2,"turning",4,true]);
  assert.equal(step({most:2,why:"turning"}),"","said once");
  assert.equal(step({most:1,why:"runway"}),"limited");assert.equal(step({most:2,why:"turning"}),"released");
  assert.equal(step(),"released");assert.equal(time.factor,4);
  step({most:2,why:"turning"});chooseFactor(time,2);assert.ok(!isLimited(time));assert.equal(step(),"","nothing was held back any more");
  chooseFactor(time,16);chooseFactor(time,1);assert.equal(time.factor,1);
});
test("waiting ends when the procedure is gone, and the old choice is back",()=>{
  const time=newTime();chooseFactor(time,2);waitFor(time,"align1");assert.equal(time.factor,16);
  assert.equal(afterStep(time,[task("align1"),task("apu")],[],[]),"");assert.equal(time.factor,16);
  assert.equal(afterStep(time,[task("align1")],[{most:1,why:"radio"}],[]),"limited");assert.equal(time.factor,1);
  assert.equal(afterStep(time,[task("align1")],[],[]),"released");
  assert.equal(afterStep(time,[task("apu")],[],[]),"done");assert.deepEqual([time.waiting,time.factor],["",2]);
  waitFor(time,"apu");endWait(time);assert.deepEqual([time.waiting,time.factor],["",2],"a press in the cockpit");
  waitFor(time,"apu");chooseFactor(time,4);assert.deepEqual([time.waiting,time.factor],["",4]);
});
test("a new alert ends the fast time and the waiting, one that stays does not",()=>{
  const time=newTime(),step=alerts=>afterStep(time,[task("apu")],[],alerts);
  chooseFactor(time,8);assert.equal(step(["pumpsOff1"]),"","it was there before the first step");assert.equal(time.factor,8);
  waitFor(time,"apu");assert.equal(step(["pumpsOff1","acLost"]),"alert");
  assert.deepEqual([time.chosen,time.waiting,time.factor],[1,"",1]);
  chooseFactor(time,16);assert.equal(step(["pumpsOff1","acLost"]),"");assert.equal(time.factor,16);
  assert.equal(step([]),"");assert.equal(step(["acLost"]),"alert","it came back");
});
