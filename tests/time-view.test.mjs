// SPDX-License-Identifier: GPL-2.0-only
// The speed of time: what is said about it, and what the page may do faster meanwhile. Which wait is shown: waits.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import {limitText,newsText,paceOf} from "../src/time-view-logic.mjs";
import {going} from "../src/waits-logic.mjs";
import {chooseFactor,newTime,waitFor} from "../src/time-logic.mjs";
import {LIMIT_TEXT} from "../src/departure-texts.mjs";
import {timeLimits} from "../src/departure-time-logic.mjs";
import {createRunner} from "../src/runner.mjs";
import {runningProcedures} from "../src/procedures-logic.mjs";
import {nextStep} from "../src/guide.mjs";
import {advance,initialState,operate,requestService} from "../src/sim.mjs";
import {follow,withApuBleed} from "./aircraft-kit.mjs";

/** A page without a page: the runner as the page uses it, called every quarter of a second. */
function bench(s,{voice=()=>false,outside=()=>false}={}){
  let now=0;const reports=[];
  const runner=createRunner({getState:()=>s,running:runningProcedures,limits:(state,running)=>timeLimits(state,{running,voice:voice(),outside:outside()}),
    steps:{system:(state,seconds)=>advance(state,seconds)?state.last:""},onSteps:report=>reports.push(report)});
  runner.tick(0);
  const {time}=runner,list=options=>going(runningProcedures(s),{waiting:time.waiting,...options});
  return {runner,time,reports,list,view:options=>paceOf(time,options),first:()=>{const [thing]=list();return thing?thing.name+" "+thing.time:"";},
    pass(seconds){for(let i=0;i<seconds*4;i++)runner.tick(now+=250);}};
}
function aligning(){const s=initialState();for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb"])operate(s,id);return s;}

test("the alignment counts down, and stays in real time until somebody asks",()=>{
  const s=aligning(),{view,first,pass,time}=bench(s);pass(1);
  assert.deepEqual([first(),view().speed,view().tone],["慣導 5:30","×1",""]);
  pass(30);assert.equal(first(),"慣導 5:00");assert.equal(time.factor,1);
});
test("waiting for the alignment takes 21 seconds, ends by itself in real time, and is said",()=>{
  const s=aligning(),{view,list,pass,time,reports}=bench(s);pass(1);waitFor(time,"inertial");
  assert.deepEqual([view().speed,view().tone,list()[0].waits],["×16","fast",true]);
  pass(20);assert.equal(list()[0].waits,true);const before={factor:16,waiting:"inertial"};pass(1);
  assert.deepEqual([time.waiting,time.factor,list().length],["",1,0]);
  const last=reports.find(({notes})=>notes.includes("done"));assert.match(newsText(last,before,time),/。時間回到 ×1$/);
  assert.deepEqual(s.inertial.map(unit=>unit.elapsed>=unit.duration),[true,true,true]);
});
test("a limit is said in words, for each reason there is, and the wish is kept",()=>{
  const s=aligning();let voice=false;const {view,pass,time}=bench(s,{voice:()=>voice});pass(1);
  waitFor(time,"inertial");voice=true;pass(1);
  assert.deepEqual([view().tone,view().speed,view().hint],["limited","×1","無線電通話中，暫時 ×1"]);
  assert.deepEqual(view().speeds.map(({free})=>free),[true,false,false,false,false]);
  voice=false;pass(1);assert.equal(view().speed,"×16");
  for(const why of Object.keys(LIMIT_TEXT))assert.ok(limitText({why,most:1}).length>5&&!/undefined/.test(limitText({why,most:1})),why);
});
test("an engine start stays in real time although the alignment is waited for",()=>{
  const s=withApuBleed();operate(s,"eng_mode");operate(s,"Rcutoff");s.inertial=aligning().inertial;s.ir=[1,1,1];
  const {view,pass,time}=bench(s);waitFor(time,"inertial");pass(2);
  assert.deepEqual([view().speed,view().hint],["×1","引擎啟動中，暫時 ×1"]);
});
test("vehicles do not race while somebody looks at them",()=>{
  const s=initialState();let outside=true;requestService(s,"fuelling");const {view,pass,time}=bench(s,{outside:()=>outside});pass(1);
  chooseFactor(time,16);pass(1);assert.deepEqual([view().speed,view().hint],["×4","車輛行進中，暫時 ×4"]);
  outside=false;pass(1);assert.equal(view().speed,"×16");
});
test("a new alert brings real time back and says why; in real time the aircraft speaks alone",()=>{
  const time=newTime();
  assert.equal(newsText({alerts:["pumpsOff1"],notes:["alert"]},{factor:8,waiting:""},time),"1 號引擎運轉中，但左翼的燃油泵都關著。時間回到 ×1");
  assert.equal(newsText({texts:["甲","乙"],alerts:["pumpsOff1"],notes:["alert"]},{factor:8,waiting:""},time),"1 號引擎運轉中，但左翼的燃油泵都關著 · 乙。時間回到 ×1","the reason comes first");
  assert.equal(newsText({texts:["甲"],alerts:["pumpsOff1"],notes:["alert"]},{factor:1,waiting:""},time),"甲");
  assert.equal(newsText({},{factor:1,waiting:""},time),"");
});
test("the end of a wait claims nothing that is not so",()=>{
  const end=(texts,more)=>newsText({texts,notes:["done"]},{factor:16,waiting:"x"},newTime(),more);
  assert.equal(end([]),"等待結束。時間回到 ×1");assert.equal(end(["甲"],{recent:"乙"}),"甲。時間回到 ×1");assert.equal(end([],{recent:"乙"}),"乙。時間回到 ×1");
  assert.equal(end(["甲"],{missing:"缺丙",recent:"乙"}),"甲 · 缺丙。時間回到 ×1");assert.equal(end(["甲：缺丙"],{missing:"缺丙"}),"甲：缺丙。時間回到 ×1");
});
test("a chosen speed holds only while something runs, and the page says the speed that holds",()=>{
  const s=aligning(),{list,pass,time,reports}=bench(s);pass(1);chooseFactor(time,8);waitFor(time,"inertial");pass(22);
  assert.deepEqual([time.chosen,time.factor,list().length],[8,1,0]);
  assert.match(newsText(reports.find(({notes})=>notes.includes("done")),{factor:16,waiting:"inertial"},time),/×1$/);
});
test("whenever the guide waits, the countdown is about just that, engines included",()=>{
  const s=initialState(),seen=new Set();let step;
  for(let i=0;i<900&&(step=nextStep(s));i++){
    if(!step.waiting){assert.equal(step.waits,"");follow(s,step);continue;}
    const [first]=going(runningProcedures(s),{wanted:step.waits});
    assert.equal(first?.id,step.waits,step.text);seen.add(step.waits);advance(s,1);
  }
  assert.equal(step,null);assert.deepEqual([...seen].sort(),["apu","clearance","engine1","engine2"]);
});
