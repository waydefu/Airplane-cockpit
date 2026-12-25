// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createRunner} from "../src/runner.mjs";
import {chooseFactor,parkedLimits,waitFor} from "../src/time-logic.mjs";
import {advance,initialState} from "../src/sim.mjs";
import {startDeparture} from "../src/departure-logic.mjs";
import {isMoving,needsFrames,timeStops} from "../src/departure-time-logic.mjs";
import {advanceMotion} from "../src/motion-logic.mjs";
import {onGroundPower,press} from "./aircraft-kit.mjs";
import {readyToLeave,rolling,systemStep} from "./motion-kit.mjs";
import {PUMP_BUTTONS} from "../src/controls-fuel.mjs";

const TICK_MS=250;
/** A stand-in for the simulation: counts, and does what a test asks for after so many quarter seconds. */
function counter({events={},...options}={}){
  const s={...initialState(),moved:0,turns:0,moves:false,waits:false},reports=[];let now=1000;
  const runner=createRunner({
    getState:()=>s,needsFrames:x=>x.moves||x.waits,isMoving:x=>x.moves,onSteps:report=>reports.push(report),
    steps:{motion(x,seconds){x.moved+=seconds;},system(x){x.turns++;return events[x.turns]?.(x)||"";},pose(x,out){out.x=x.moved;}},...options});
  return {s,runner,reports,
    frame(ms=1000/60){runner.frame(now+=ms);},tick(ms=TICK_MS){runner.tick(now+=ms);},later(ms){now+=ms;},at:()=>now};
}
const near=(a,b,slack=.011)=>assert.ok(Math.abs(a-b)<=slack,a+" instead of "+b);

/** The real rules on the runner, the clock of the page beside it: pictures and the timer in any rhythm. */
function fly(flight,{factor=1,gaps=[1000/60],each=()=>{}}={}){
  const {s}=flight;let over=false;
  const runner=createRunner({
    getState:()=>s,needsFrames,isMoving,
    onSteps:({calls})=>flight.told.push(...calls),
    steps:{
      motion:advanceMotion,pose:({motion:{u,v}},out)=>Object.assign(out,{u,v}),
      system(x,seconds){systemStep(flight,seconds);if(timeStops(x)){over=true;runner.pause("ended");}return "";}
    }});
  runner.frame(0);
  for(let i=0,now=0,timer=0;i<2e6;i++){
    now+=gaps[i%gaps.length];
    chooseFactor(runner.time,Array.isArray(factor)?factor[(i>>6)%factor.length]:factor);
    if(now-timer>=TICK_MS)runner.tick(timer=now);
    runner.frame(now);
    if(each(s,runner)===false||over)return {runner,hash:createHash("sha256").update(JSON.stringify(s)).digest("hex")};
  }
  throw Error("not reached: "+s.motion.phase);
}
test("the same take-off ends in the same state at every speed, mixed speeds and ragged pictures",()=>{
  const ends=new Map();
  for(const factor of [1,2,4,8,16,[1,16,2,4]])for(const gaps of [[1000/60],[1000/120,50,240,10]]){
    const flight=rolling(64000),{hash,runner}=fly(flight,{factor,gaps});
    ends.set(factor+"/"+gaps.length,hash+" "+runner.seconds.toFixed(2)+" "+flight.told.join());
  }
  assert.equal(new Set(ends.values()).size,1,[...ends].join("\n"));
});
test("the way from the stand to the end of the push-back is the same at real and at fast time, from the timer to the pictures",()=>{
  const ends=[1,16].map(factor=>{
    const flight=readyToLeave();press(flight.s,...PUMP_BUTTONS);startDeparture(flight.s);let pictures=0;
    fly(flight,{factor,each:s=>{pictures++;return s.departure.stage!=="pushed";}});
    return [JSON.stringify(flight.s.motion),flight.told.join(),pictures];
  });
  assert.equal(ends[0][0],ends[1][0]);assert.equal(ends[0][1],ends[1][1]);
  assert.ok(ends[1][2]<ends[0][2]/4,"the fast one took "+ends[1][2]+" of "+ends[0][2]+" pictures");
});
test("only one of the two callers lets time pass, in any order",()=>{
  const t=counter();t.tick();
  for(let i=0;i<40;i++){t.frame(100);t.frame(100);t.tick(50);}
  near(t.runner.seconds,10);assert.equal(t.s.turns,40);
  t.s.moves=true;
  for(let i=0;i<40;i++){t.frame(100);t.tick(3);t.tick(47);t.frame(100);}
  near(t.runner.seconds,20,.02);
  t.s.moves=false;for(let i=0;i<40;i++){t.frame(20);t.frame(-15);t.tick(245);}
  near(t.runner.seconds,30,.02);
});
test("the time stamp of a picture may lie before the last tick",()=>{
  const t=counter();t.tick();t.tick();t.s.moves=true;
  t.runner.frame(t.at()-8);near(t.runner.seconds,.25);
  t.runner.frame(t.at()+100);near(t.runner.seconds,.35);
});
test("a parked aircraft makes up to 120 s after a hidden page, never faster than real",()=>{
  const busy=[{id:"apu"}],t=counter({running:()=>busy});t.tick();chooseFactor(t.runner.time,16);
  t.tick();near(t.runner.seconds,4);
  for(const [away,made] of [[1000,1],[60000,60],[600000,120]]){const before=t.runner.seconds;t.frame(1);t.tick(away-1);near(t.runner.seconds-before,made);}
  const start=t.runner.seconds;t.later(60000);t.runner.resume("never held");t.tick(0);near(t.runner.seconds-start,60);
  const before=t.runner.seconds;t.tick();near(t.runner.seconds-before,4,.02);
});
test("a moving aircraft without pictures stands still, and that is not made up",()=>{
  const t=counter();t.tick();t.s.moves=true;t.frame();const before=t.runner.seconds;
  for(let i=0;i<100;i++)t.tick(1000);
  assert.equal(t.runner.seconds,before);
  t.frame();assert.ok(t.runner.seconds-before<=.27);
  for(let i=0;i<100;i++)t.tick(1000);
  t.s.moves=false;const stood=t.runner.seconds;t.tick();assert.ok(t.runner.seconds-stood<=.51);
});
test("what is made up ends where the aircraft begins to move",()=>{
  const t=counter({events:{20:s=>{s.moves=true;}}});t.tick();t.tick(60000);
  assert.equal(t.s.turns,20);near(t.runner.seconds,5);
  t.tick(1000);assert.equal(t.s.turns,20);t.frame(20);near(t.runner.seconds,5.27,.03);
});
test("waiting ends exactly at the step in which the procedure is gone",()=>{
  let list=[{id:"align1",text:"慣性校準",left:9,share:0}];
  const t=counter({running:()=>list,limits:(s,running)=>parkedLimits(s,{running}),events:{37:()=>{list=[];}}});
  t.tick();waitFor(t.runner.time,"align1");
  while(t.runner.time.waiting)t.tick();
  // 37 steps are 9.25 s; the rest of that quarter of a second passes in real time.
  assert.ok(t.runner.seconds>=9.25&&t.runner.seconds<9.5+.011,t.runner.seconds);
  assert.deepEqual(t.reports.flatMap(r=>r.notes),["done"]);assert.equal(t.runner.time.factor,1);
});
test("an alert inside a picture leaves at most one picture of real time, one that stays does not hold it",()=>{
  for(const [ms,most] of [[1000/60,.02],[250,.25]]){
    const flaw=s=>{s.engines[0].fault="NO_AIR";},t=counter({events:{40:flaw}});t.tick();t.s.moves=true;chooseFactor(t.runner.time,16);
    while(t.s.turns<40)t.frame(ms);
    assert.ok(t.runner.seconds-10<=most+1e-9,"picture of "+ms+" ms: "+(t.runner.seconds-10));
    const report=t.reports.at(-1);assert.deepEqual([report.notes,report.alerts],[["alert"],["engine1Fault"]]);
    assert.deepEqual([t.runner.time.chosen,t.runner.time.factor],[1,1]);
    const before=t.runner.seconds;for(let i=0;i<100;i++)t.frame(10);near(t.runner.seconds-before,1);
    chooseFactor(t.runner.time,16);for(let i=0;i<1000;i++)t.frame(10);
    assert.equal(t.runner.time.factor,16);assert.ok(t.runner.seconds-before>100);
  }
});
test("while moving a faster time comes smoothly, real time at once; standing both at once",()=>{
  const t=counter();t.tick();chooseFactor(t.runner.time,4);let before=t.runner.seconds;t.tick();near(t.runner.seconds-before,1);
  chooseFactor(t.runner.time,1);t.tick();t.s.moves=true;t.frame(10);
  const passed=(ms,n)=>{const from=t.runner.seconds;for(let i=0;i<n;i++)t.frame(ms);return t.runner.seconds-from;};
  chooseFactor(t.runner.time,4);assert.ok(passed(10,10)<.12);passed(10,140);near(passed(10,100),4,.04);
  chooseFactor(t.runner.time,1);near(passed(10,100),1,.02);
});
test("an aircraft that waits with pictures changes its speed of time at once, not only when the timer carries it",()=>{
  for(const most of [1,2,4]){
    let limit=16;const t=counter({limits:()=>[{most:limit,why:"starting"}]});t.tick();t.s.waits=true;chooseFactor(t.runner.time,16);
    const passed=()=>{const from=t.runner.seconds;for(let i=0;i<60;i++)t.frame(1000/60);return t.runner.seconds-from;};
    near(passed(),16,.3);
    limit=most;t.s.waits=false;t.s.moves=true;assert.ok(passed()>most*1.5,"it moves already, so the speed runs down slowly");
    t.s.moves=false;t.s.waits=true;limit=16;near(passed(),16,.3);
    limit=most;near(passed(),most,.05);                          // a limit while it stands
    t.s.moves=true;near(passed(),most,.05);
  }
});
test("the push-back begins at its own limit, however fast the time was before",()=>{
  const flight=readyToLeave(),{s}=flight,fast=["clearing","cabinReady","coupling","chocks","pushed"];press(s,...PUMP_BUTTONS);startDeparture(s);
  const stage=()=>s.departure.stage,runner=createRunner({
    getState:()=>s,running:()=>fast.includes(stage())?[{id:stage()}]:[],limits:()=>[{most:fast.includes(stage())?16:1,why:"starting"}],
    needsFrames:()=>["coupling","pushback"].includes(stage()),isMoving,
    steps:{motion:advanceMotion,system:(x,seconds)=>systemStep(flight,seconds)}});
  runner.tick(0);chooseFactor(runner.time,16);let now=0;
  for(let i=0;stage()!=="pushback"&&i<20000;i++){now+=1000/60;if(stage()==="brakesOff"&&s.parkingBrake)operate(s,"ParkBrk");if(i%15===0)runner.tick(now);runner.frame(now);}
  assert.equal(stage(),"pushback");assert.ok(now<60000,"it was fast before");
  const from=runner.seconds;for(let i=0;i<180;i++)runner.frame(now+=1000/60);
  near(runner.seconds-from,3,.05);assert.ok(s.motion.way<2,"moved "+s.motion.way);
});
test("a pause holds everything, needs every reason back and is not made up",()=>{
  const t=counter();t.tick();t.tick();const before=t.runner.seconds;
  t.runner.pause("start screen");t.runner.pause("picture lost");
  for(let i=0;i<50;i++){t.tick();t.frame();}
  t.runner.resume("start screen");for(let i=0;i<50;i++)t.tick();
  assert.equal(t.runner.seconds,before);
  assert.equal(t.runner.resume("never held"),false,"nothing was lifted, so nobody starts the clock again");assert.equal(t.runner.resume("picture lost"),true);t.tick();assert.equal(t.runner.seconds,before,"this call only says what time it is");
  t.tick();near(t.runner.seconds-before,.25);
  const inside=counter({events:{2:()=>{inside.runner.pause("ended");}}});inside.tick();inside.tick(60000);
  assert.equal(inside.s.turns,2);assert.equal(inside.runner.seconds,.5);
  t.runner.dispose();t.tick();near(t.runner.seconds-before,.25);
});
test("time is not made up after a pause or a jump during which nobody called, and what is waited for is forgotten",()=>{
  for(const away of [t=>{t.runner.pause("locked");t.later(60000);t.runner.resume("locked");},t=>{t.later(60000);t.runner.jumped();}]){
    const t=counter({running:()=>[{id:"apu"}]});t.tick();chooseFactor(t.runner.time,2);waitFor(t.runner.time,"apu");
    const before=t.runner.seconds;away(t);assert.deepEqual([t.runner.time.waiting,t.runner.time.factor],["",2]);
    t.tick(0);assert.equal(t.runner.seconds,before);t.tick();near(t.runner.seconds-before,.5);
  }
});
test("after a jump nothing is owed to the aircraft that was put somewhere else",()=>{
  const t=counter();t.tick();t.s.moves=true;t.frame(0);t.frame(19);assert.ok(t.runner.share>.9);
  t.runner.jumped();assert.equal(t.runner.share,.5);  // one whole tick of two, and nothing of the next
});
test("the pose before the last step, and no mixture after a jump",()=>{
  const t=counter();assert.deepEqual(t.runner.before,{x:0});t.tick();t.s.moves=true;
  let last=null;
  for(let i=0;i<300;i++){
    t.frame(7);const {before,share}=t.runner,shown=before.x+(t.s.moved-before.x)*share;
    assert.ok(share>=0&&share<=1);if(i>3)near(shown-last,.007,1e-6);last=shown;
  }
  const same=t.runner.before;t.s.moved=500;t.s.engines[1].fault="NO_FUEL";t.runner.jumped();
  assert.equal(t.runner.before,same);assert.equal(same.x,500);
  const heard=t.reports.length;t.frame(20);t.frame(20);
  assert.equal(t.reports.length,heard+1);assert.deepEqual(t.reports.at(-1).notes,[],"an old alert of a loaded flight is no news");
});
test("the page hears once per picture, with everything of its steps",()=>{
  const t=counter({events:{1:()=>"一",3:()=>"三",4:s=>{s.engines[0].fault="NO_AIR";}}});t.tick();t.tick(1000);
  assert.equal(t.reports.length,1);assert.deepEqual(t.reports[0],{steps:54,calls:[],texts:["一","三"],alerts:["engine1Fault"],notes:["alert"]});
});
test("the systems alone, as the page has them now: an APU start at 16 times",()=>{
  const s=onGroundPower();press(s,"APUMasterBtn","APUStartBtn");
  const running=x=>x.apuStarting?[{id:"apu",text:"APU 啟動中",left:null,share:null}]:[];
  const runner=createRunner({getState:()=>s,running,limits:(x,list)=>parkedLimits(x,{running:list}),steps:{system:(x,seconds)=>advance(x,seconds)?x.last:""}});
  runner.tick(0);waitFor(runner.time,"apu");let now=0;while(runner.time.waiting)runner.tick(now+=TICK_MS);
  assert.ok(s.apuAvailable);assert.equal(now,4250,"66 s at 16 times");assert.ok(runner.seconds>=66&&runner.seconds<=66.27);
});
