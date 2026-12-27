// SPDX-License-Identifier: GPL-2.0-only
// What the user reads and may press on the way, and where the outside camera may be while the aircraft moves.
import test from "node:test";
import assert from "node:assert/strict";
import {CONTROLS} from "../src/controls.mjs";
import {haltTaxi,holdTakeoff,openNeeds,startDeparture} from "../src/departure-logic.mjs";
import {BUTTONS} from "../src/departure-texts.mjs";
import {departureView,movementText} from "../src/departure-view-logic.mjs";
import {canReject} from "../src/motion-logic.mjs";
import {clampFollowing,HULL} from "../src/outside-logic.mjs";
import {poseMatrix,poseOf} from "../src/pose-logic.mjs";
import {aircraftAt} from "../src/depart-script-logic.mjs";
import {engineStarting} from "../src/engine-logic.mjs";
import {answerCheck,checkNow} from "../src/checklist-read-logic.mjs";
import {initialState,operate,readouts,selectPosition} from "../src/sim.mjs";
import {atStage,readyWithApu,until,untilPush,wait} from "./motion-kit.mjs";

test("the bar: every stage has a title, at most two buttons with words, and leads to controls that exist",()=>{
  const flight=readyWithApu(),{s}=flight,shown=new Map(),folded=new Map();startDeparture(s);
  until(flight,atStage("over"),1800,()=>{
    const v=departureView(s),id=s.departure.stage;shown.set(id,[...(shown.get(id)||[]),[v.main?.does,v.second?.does].join()]);if(v.more.length)folded.set(id,v.more.map(b=>b.does).join());
    assert.ok(v.title.length>1,id);
    for(const b of [v.main,v.second,...v.more])if(b)assert.ok(b.label===BUTTONS[b.does]||b.does==="go"&&v.need||b.does==="answerCheck"&&v.detail.includes("檢查單"),id+" "+b.does);
    if(v.need)assert.ok(CONTROLS.some(c=>c.id===v.need.control),v.need.control);
  });
  const of=id=>[...new Set(shown.get(id))];
  assert.deepEqual(of("taxi"),["halt,"]);assert.deepEqual(of("lineUp"),["go,","hold,lineUp"],"first the last lights");
  assert.deepEqual(of("takeoff"),["reject,",","],"given up before V1 only");
  // The way back to the stand is a jump: it is folded away wherever the aircraft stands on its way, and never a key of its own there.
  for(const id of shown.keys())if(id!=="over")assert.ok(!of(id).some(keys=>keys.includes("stand")),id+": "+of(id));
  assert.ok(folded.size>=5);for(const id of ["clearing","cabinReady","coupling","askPushback","confirmPush","chocks","brakesOff","afterStart","askTaxi"])assert.equal(folded.get(id),"stand",id);
  assert.deepEqual([departureView(s).main.does,departureView(s).second.does],["again","stand"]);
});
test("the bar: a cold aircraft is told what is missing first, and whoever stops can go on",()=>{
  // What somebody says or what is missing is one thing, the note about the demonstration another: a phone shows only the first in the bar.
  const cold=departureView(initialState());assert.match(cold.note,/為示意/);assert.doesNotMatch(cold.detail,/示意/);
assert.equal(cold.main.does,"go");assert.ok(cold.need.control&&cold.detail);
  const taxi=aircraftAt("700");assert.match(movementText(taxi),/^地速 \d+ 節$/);haltTaxi(taxi);assert.equal(departureView(taxi).main.does,"resumeTaxi");
  const line=aircraftAt("lineUp");holdTakeoff(line);const held=departureView(line);assert.deepEqual([held.main.does,held.second,held.more.map(b=>b.does)],["lineUp",null,["stand"]]);
});
/** Somebody who knows nothing: presses only what the bar leads to, as often as it does, and answers what it asks. Notes each control and its position. */
function onlyTheBar(did,pause=4){
  let rest=pause;
  return (s,seconds)=>{
    if((rest-=seconds)>0)return;
    const {main,need}=departureView(s);if(main?.does==="answerCheck"){rest=pause;assert.doesNotMatch(answerCheck(s),/不符/);return;}if(main?.does!=="go")return;
    rest=pause;const starting=[0,1].filter(i=>engineStarting(s,i));
    did.push(need.control);if(need.position===undefined)operate(s,need.control);else selectPosition(s,need.control,need.position);
    for(const i of starting)assert.ok(engineStarting(s,i),"the bar led to "+need.control+", which ended the start of engine "+(i+1));
  };
}
test("the bar alone starts the engines after the push-back, in whatever state the switches are",()=>{
  const usual=["eng_mode","Rcutoff","Lcutoff"],after=["eng_mode","APUBleedBtn","APUMasterBtn","FlapsLever","NoseLtSwtch","TurnoffLtSwtch"];
  for(const [name,upset,first] of [
    ["nothing done",()=>{},[]],
    ["master on in NORM",s=>operate(s,"Rcutoff"),["Rcutoff"]],
    ["no bleed",s=>operate(s,"APUBleedBtn"),["APUBleedBtn"]],
    ["cross-bleed shut",s=>selectPosition(s,"XbleedKnb",0),["XbleedKnb"]],
    ["APU off, on batteries",s=>{operate(s,"APUMasterBtn");},["APUMasterBtn","APUBleedBtn"]], // it still cools down, and goes on
    ["started without air",(s,flight)=>{operate(s,"APUBleedBtn");wait(flight,3);selectPosition(s,"eng_mode",2);operate(s,"Rcutoff");wait(flight,40);selectPosition(s,"eng_mode",1);},["Rcutoff","APUBleedBtn"]]
  ]){
    const flight=readyWithApu(),{s}=flight,did=[];flight.user=null;startDeparture(s);
    untilPush(flight);until(flight,atStage("pushed"),400);selectPosition(s,"ParkBrk",1);upset(s,flight);
    flight.user=onlyTheBar(did);until(flight,atStage("taxi"),1500);assert.deepEqual(did,[...first,...usual,...after],name);
  }
});
test("who does what the bar says finds every item of the three lists as it should be, at the first answer",()=>{
  for(const [name,late] of [["at once",false],["only when the tractor has gone",true]]){
    const flight=readyWithApu(),{s}=flight,told=[],asked=new Set();flight.user=null;startDeparture(s);let rest=4;
    flight.user=(_,seconds)=>{
      if((rest-=seconds)>0||late&&s.departure.stage==="uncoupling")return;
      rest=4;const {main,second,need}=departureView(s),now=checkNow(s);
      if(main?.does==="go"){if(need.position===undefined)operate(s,need.control);else selectPosition(s,need.control,need.position);}
      else if([main?.does,second?.does].includes("answerCheck")){asked.add(now.list.id+" "+now.at+" "+s.departure.stage);told.push(answerCheck(s));}
    };
    until(flight,atStage("takeoff"),2400);
    assert.deepEqual(told.filter(Boolean),["啟動前檢查單：完成","啟動後檢查單：完成","起飛前檢查單：完成"],name);assert.equal(told.length,13,name);
    assert.deepEqual([...asked].filter(x=>x.startsWith("afterStart")).map(x=>x.split(" ")[2]),Array(4).fill(late?"afterStart":"uncoupling"),name);
  }
});
test("while an engine starts the bar waits, and leads nowhere",()=>{
  const flight=readyWithApu(),{s}=flight;flight.user=null;startDeparture(s);untilPush(flight);until(flight,atStage("pushed"),400);
  selectPosition(s,"ParkBrk",1);selectPosition(s,"eng_mode",2);operate(s,"Rcutoff");wait(flight,11); // the words of the headset person first, see start-talk.test.mjs
  assert.ok(engineStarting(s,1));assert.equal(departureView(s).need,null);assert.match(departureView(s).detail,/2 號引擎啟動中/);
  assert.deepEqual(openNeeds(s).map(n=>n.control),[undefined,undefined]);
});
test("who sets the parking brake on the way is led to it, and the aircraft goes on once it is released",()=>{
  for(const place of ["push60","700"]){
    const s=aircraftAt(place);assert.equal(departureView(s).main.does,"halt");selectPosition(s,"ParkBrk",1);
    const v=departureView(s);assert.match(v.title,/停留煞車已設定/);assert.deepEqual([v.main.does,v.need],["go",{control:"ParkBrk",position:0}],place);
    selectPosition(s,"ParkBrk",0);assert.deepEqual([departureView(s).main.does,departureView(s).need],["halt",null]);
  }
});
test("speed, height and thrust are what the aircraft has",()=>{
  const roll=aircraftAt("roll100"),up=aircraftAt("ft500");
  assert.ok(canReject(roll));assert.equal(movementText(roll),"空速 100 節");assert.equal(canReject(up),false);assert.match(movementText(up),/^空速 1\d\d 節，離地 500 呎$/);
  assert.equal(readouts(aircraftAt("stand")).engines,"OFF");assert.match(readouts(up).engines,/^2\/2 N1 [78]\d%$/);assert.equal(readouts(aircraftAt("hold")).engines,"2/2 慢車");
});

const matrix=pose=>{const e=poseMatrix(pose,new Float64Array(16));return {elements:e};};
/** The same for a movement without stretching: transposed turn, and the way back. */
const back=({elements:m})=>{const e=new Float64Array(16);e[15]=1;for(let i=0;i<3;i++)for(let k=0;k<3;k++)e[i+4*k]=m[k+4*i];for(let i=0;i<3;i++)e[i+12]=-(e[i]*m[12]+e[i+4]*m[13]+e[i+8]*m[14]);return {elements:e};};
const move=({elements:m},[x,y,z])=>[0,1,2].map(i=>m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12]);
test("the outside camera stays out of the aircraft and above the ground on the whole way",()=>{
  let seed=7;const random=()=>(seed=seed*16807%2147483647)/2147483647;assert.ok(HULL);
  for(const place of ["push60","700","lineUp","rotate","ft500"]){
    const s=aircraftAt(place),pose=poseOf(s.motion),toScene=matrix(pose),ship={toScene,toShip:back(toScene)};
    const level=matrix({...pose,pitch:0,roll:0}),follow={toScene:level,toFrame:back(level)};
    for(let n=0;n<400;n++){
      const p=[random()*60-12,random()*24-9,random()*50-25],free=[...p],moved=clampFollowing(p,[],follow,ship);
      if(!moved)assert.deepEqual(p,free);
      const again=[...p];clampFollowing(again,[],follow,ship);assert.ok(Math.hypot(...again.map((x,i)=>x-p[i]))<.02,place+": it has come to rest "+free);
      assert.ok(move(follow.toScene,p)[1]>=-3.9,place+": under the ground "+move(follow.toScene,p)[1]);
    }
  }
});
