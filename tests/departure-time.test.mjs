// SPDX-License-Identifier: GPL-2.0-only
// The whole departure on the runner, at every speed of time, and how fast it may run in each part.
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {alertsOf} from "../src/alerts-logic.mjs";
import {haltTaxi,holdTakeoff,resumeTaxi,startDeparture,startTakeoff} from "../src/departure-logic.mjs";
import {LIMIT_TEXT} from "../src/departure-texts.mjs";
import {departureProcedures,isMoving,movingLimits,needsFrames,routeAhead,taxiShare,timeLimits,timeStops} from "../src/departure-time-logic.mjs";
import {engineRunning} from "../src/engine-logic.mjs";
import {advanceMotion,routeGoal} from "../src/motion-logic.mjs";
import {createRunner} from "../src/runner.mjs";
import {operate,selectPosition} from "../src/sim.mjs";
import {chooseFactor,smallest,waitFor} from "../src/time-logic.mjs";
import {atStage,follower,lineUp,moving,readyToLeave,readyWithApu,systemStep,until,untilPush,wait,readyToGo} from "./motion-kit.mjs";

const ready=readyWithApu(),plain=JSON.stringify(ready.s);
const fresh=()=>{const flight=moving(JSON.parse(plain));flight.s.inertial=ready.s.inertial;flight.user=follower();return flight;};

/** From the button on the stand to the end of the climb, with pictures and the timer like the page. */
function leave({factor=1,gaps=[1000/60],waits=false}={}){
  const flight=fresh(),{s}=flight,real={},seen={fastest:0,turn:0,notes:[],alerts:[],pictures:0};let over=false,before=null;
  const runner=createRunner({
    getState:()=>s,needsFrames,isMoving,running:departureProcedures,limits:(x,running)=>timeLimits(x,{running}),
    onSteps:({notes,alerts})=>{seen.notes.push(...notes);seen.alerts.push(...alerts);},
    // Noted in the step itself, so the order is that of the simulation and not that of the pictures.
    steps:{motion(x,seconds){const calls=advanceMotion(x,seconds);flight.told.push(...calls);return calls;},pose:({motion:{u,v,heading}},out)=>Object.assign(out,{u,v,heading}),
      system(x,seconds){systemStep(flight,seconds);if(timeStops(x)){over=true;runner.pause("ended");}return "";}}
  });
  startDeparture(s);runner.tick(0);runner.frame(0);
  let now=0,timer=0;
  for(let i=0;!over;i++){
    if(i>4e5)throw Error("never over: "+s.departure.stage);
    const gap=gaps[i%gaps.length];now+=gap;
    chooseFactor(runner.time,Array.isArray(factor)?factor[(i>>6)%factor.length]:factor);
    const [now1]=departureProcedures(s);if(waits&&now1)waitFor(runner.time,now1.id);
    if(now-timer>=250)runner.tick(timer=now);
    runner.frame(now);
    const stage=s.departure.stage;real[stage]=(real[stage]||0)+gap/1000;
    if(stage==="taxi"&&s.motion.goal-s.motion.way<60&&isMoving(s))seen.fastest=Math.max(seen.fastest,runner.time.factor);
    if(before&&isMoving(s))seen.turn=Math.max(seen.turn,Math.abs(s.motion.heading-before)/gap*1000*180/Math.PI);
    before=s.motion.heading;
  }
  return {s,real,seen,total:now/1000,simulated:runner.seconds,hash:createHash("sha256").update(JSON.stringify(s)+flight.told.join()).digest("hex")};
}
test("the whole departure ends in the same state at every speed of time, mixed speeds and ragged pictures",()=>{
  const runs=[];
  for(const options of [{factor:1},{factor:4},{factor:16},{factor:[1,16,2,4]},{factor:16,gaps:[1000/120,50,240,10]},{waits:true}])runs.push({options,...leave(options)});
  for(const run of runs){
    const name=JSON.stringify(run.options);
    assert.equal(run.hash,runs[0].hash,name);assert.equal(run.simulated.toFixed(2),runs[0].simulated.toFixed(2),name);
    assert.deepEqual(run.seen.alerts,[],name);assert.ok(run.seen.fastest<=1,name+": real time in front of the marking");
    assert.ok(run.seen.turn<20,name+": turns "+run.seen.turn+" degrees per second on the screen");
    if(process.env.SHOW)console.log(name,"real",run.total.toFixed(0),"simulated",run.simulated.toFixed(0),"turn",run.seen.turn.toFixed(1),JSON.stringify(Object.fromEntries(Object.entries(run.real).map(([k,v])=>[k,+v.toFixed(0)]))));
  }
  const [real,four,sixteen]=runs.map(run=>run.total);
  assert.ok(Math.abs(real-runs[0].simulated)<1);assert.ok(four<real*.72&&sixteen<four&&sixteen>real*.4,[real,four,sixteen].join());
});
test("each part of the way has its own fastest time",()=>{
  const flight=fresh(),{s}=flight,seen={};
  const note=()=>{
    const {stage}=s.departure,m=s.motion,{most,why}=smallest(timeLimits(s,{running:departureProcedures(s)}));
    (seen[stage]||=new Set()).add(most+" "+why);
    assert.ok(why in LIMIT_TEXT,why);
    if(stage==="pushback")assert.equal(most,engineRunning(s,0)&&engineRunning(s,1)?2:1);
    if(stage==="taxi"&&Math.abs(m.noseWheel)>.07)assert.ok(most<=2,"a turn at way "+m.way);
    if(stage==="taxi"&&m.goal-m.way<110)assert.equal(most,1);
    if(stage==="takeoff")assert.equal(most,m.phase==="accelerate"?4:1);
  };
  startDeparture(s);
  for(let i=0;s.departure.stage!=="over";i++){if(i>6000)throw Error(s.departure.stage);wait(flight,.25);if(s.departure.stage!=="over")note();}
  const list=Object.fromEntries(Object.entries(seen).map(([id,set])=>[id,[...set].sort()]));
  assert.deepEqual(list,{
    clearing:["16 "],cabinReady:["16 "],coupling:["16 "],askPushback:["1 radio"],confirmPush:["1 "],chocks:["16 "],brakesOff:["1 "],pushback:["1 starting","2 turning"],pushed:["16 "],
    uncoupling:["16 "],afterStart:list.afterStart,askTaxi:["1 radio","16 "],taxi:["1 runway","2 turning","4 taxiing"],askLineUp:["1 ","1 radio"],
    liningUp:["1 runway"],askTakeoff:["1 radio"],lineUp:list.lineUp,takeoff:["1 climbing","1 runway","4 climbing"],...(list.holding?{holding:list.holding}:{})
  });
  assert.deepEqual(timeLimits(lineUp().s,{running:[]}),[{most:1,why:""}]);
});
test("the speed of time falls before a turn and stays low behind it",()=>{
  const flight=readyToLeave(),{s}=flight,log=[];startDeparture(s);until(flight,atStage("taxi"),900);
  while(s.departure.stage==="taxi"){wait(flight,.25);if(s.departure.stage==="taxi")log.push([Math.abs(s.motion.noseWheel)>.07,movingLimits(s)[0].most]);}
  let fast=0;
  log.forEach(([,most],i)=>{
    if(most!==4)return;
    fast++;for(let k=Math.max(0,i-6);k<=Math.min(log.length-1,i+14);k++)assert.equal(log[k][0],false,"a turn "+(k-i)/4+" s from x4");
  });
  assert.ok(fast/log.length>.4&&fast/log.length<.8,"share of x4 "+fast/log.length);
  const ahead=routeAhead(s,4);assert.equal(ahead.metres,0);
});
test("whoever stops the aircraft, or has something to do, does not find time running on",()=>{
  const flight=readyToLeave(),{s}=flight,most=()=>smallest(timeLimits(s,{running:departureProcedures(s)})).most;
  startDeparture(s);until(flight,atStage("taxi"),900);wait(flight,70);assert.ok(isMoving(s)&&departureProcedures(s).length===1);
  haltTaxi(s);assert.equal(departureProcedures(s).length,0);wait(flight,30);assert.deepEqual([most(),needsFrames(s),isMoving(s)],[1,false,false]);
  assert.ok(alertsOf(s).includes("halted"),"which also takes the user's wish back to 1");
  resumeTaxi(s);assert.equal(needsFrames(s),true);until(flight,readyToGo,900);holdTakeoff(s);wait(flight,20);
  assert.deepEqual([needsFrames(s),departureProcedures(s),most()],[false,[],1]);
  startTakeoff(s);assert.deepEqual([needsFrames(s),isMoving(s)],[true,false]);wait(flight,20);assert.equal(isMoving(s),true);
  until(flight,atStage("over"),200);assert.deepEqual([needsFrames(s),isMoving(s),timeStops(s)],[false,false,true]);
  const other=fresh();other.user=null;startDeparture(other.s);untilPush(other);until(other,atStage("pushed"),400);wait(other,10);
  assert.deepEqual(departureProcedures(other.s),[]);assert.deepEqual(timeLimits(other.s,{running:[]}),[{most:1,why:""}]);
  assert.equal(timeLimits(other.s,{running:[{id:"x"}],voice:true})[0].why,"radio");
});
test("a voice keeps real time, also while the aircraft moves",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,atStage("taxi"),900);wait(flight,20);
  assert.equal(smallest(timeLimits(s,{running:[]})).most,4);assert.deepEqual(smallest(timeLimits(s,{running:[],voice:true})),{most:1,why:"radio"});
});
test("whoever can only wait may do it fast: halted on the way and on the runway",()=>{
  const flight=readyToLeave(),{s}=flight,limit=(...ids)=>smallest(timeLimits(s,{running:ids.map(id=>({id}))}));
  startDeparture(s);until(flight,atStage("taxi"),900);wait(flight,60);flight.user=null;
  operate(s,"Lcutoff");wait(flight,2);assert.equal(limit("apu").most<=4&&isMoving(s),true,"braking: still the limits of the taxi");wait(flight,30);
  assert.deepEqual([limit(),limit("apu")],[{most:1,why:""},{most:16,why:""}]);
  const second=readyToLeave(),{s:r}=second,most=(...ids)=>smallest(timeLimits(r,{running:ids.map(id=>({id}))}));
  startDeparture(r);until(second,readyToGo,1800);assert.deepEqual(most("x"),{most:1,why:"runway"},"the countdown runs in real time");
  second.user=null;selectPosition(r,"IR1ModeKnb",0);wait(second,5);selectPosition(r,"IR1ModeKnb",1);wait(second,1);
  assert.deepEqual([most("align"),most()],[{most:16,why:""},{most:1,why:""}]);
  until(second,()=>r.departure.seconds>0,340);assert.deepEqual(most("align"),{most:1,why:"runway"});
});
test("a unit that aligns at the holding position may be waited for",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,atStage("taxi"),900);selectPosition(s,"IR3ModeKnb",0);wait(flight,30);selectPosition(s,"IR3ModeKnb",1);
  until(flight,atStage("holding"),500);wait(flight,30);
  assert.equal(smallest(timeLimits(s,{running:[{id:"align3"}]})).most,16);
  const early=readyToLeave();startDeparture(early.s);until(early,atStage("coupling"),300);wait(early,100);selectPosition(early.s,"IR3ModeKnb",0);wait(early,8);
  assert.deepEqual(departureProcedures(early.s),[],"the user has to turn it on again");selectPosition(early.s,"IR3ModeKnb",1);wait(early,60);
  assert.deepEqual(departureProcedures(early.s).map(x=>[x.id,x.left]),[["coupling",null]],"nobody knows it from the time of the tractor alone");
});
test("what goes on is named with the time or the share that is left",()=>{
  const flight=fresh(),{s}=flight,parts=new Map();startDeparture(s);
  until(flight,atStage("over"),1500,()=>{
    const [now]=departureProcedures(s);if(!now)return;
    const list=parts.get(now.id)||[];parts.set(now.id,list);list.push(now);
  });
  assert.deepEqual([...parts.keys()],["clearing","cabinReady","coupling","chocks","pushback","uncoupling","taxi","liningUp","takeoff"]);
  for(const [id,list] of parts){
    const numbers=list.map(x=>x.share);assert.match(list[0].text,/[\u4e00-\u9fff]/);
    if(numbers[0]===null)continue;
    const step=list[0].left?.25/list[0].left:0; // the clock counts in quarters of a second, a large share of a short stage
    assert.ok(numbers[0]<Math.max(.01,step+1e-9)&&numbers.at(-1)>=Math.min(.98,1-step-1e-9),id+" "+numbers.at(-1));for(let i=1;i<numbers.length;i++)assert.ok(numbers[i]>=numbers[i-1],id);
  }
  assert.ok(Math.abs(parts.get("coupling")[0].left-134)<.3&&parts.get("coupling").at(-1).left<.3);assert.equal(parts.get("taxi")[0].left,null);
  assert.equal(taxiShare(s),0);
});
test("the rules of the way stay cheap: no step of the taxi leaves much behind",()=>{
  const flight=readyToLeave(),{s}=flight;startDeparture(s);until(flight,atStage("taxi"),900);wait(flight,60);
  const at=s.motion.way,step=()=>{advanceMotion(s,.02);if(routeGoal("hold")-s.motion.way<200)s.motion.way=at;};
  for(let i=0;i<20000;i++)step();
  const {heapUsed}=process.memoryUsage();let least=Infinity,last=heapUsed;
  for(let round=0;round<30;round++){for(let i=0;i<500;i++)step();const now=process.memoryUsage().heapUsed;if(now>last)least=Math.min(least,(now-last)/500);last=now;}
  assert.ok(least<700,least+" bytes for each step");if(process.env.SHOW)console.log("bytes per step",least);
  operate(s,"ParkBrk");
});
