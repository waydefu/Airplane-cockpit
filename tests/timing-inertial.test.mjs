// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {newInertial,turnInertialKnob,stepInertial,inertialPhase,inertialValid,inertialProgress,onBatLamp} from "../src/inertial-cycle-logic.mjs";
import {runwayCentre,random,uneven,run,close} from "./timing-kit.mjs";

const LAT=runwayCentre.lat,ON={powered:true};
const turn=(u,knob)=>turnInertialKnob(u,knob,LAT);
const wait=(u,seconds,inputs=ON)=>stepInertial(u,seconds,inputs);
const nav=()=>turn(wait(newInertial(),0),"nav");
const aligned=()=>wait(nav(),331);

test("full alignment at Songshan takes 331 s",()=>{
  assert.equal(inertialPhase(newInertial()),"off");
  assert.equal(inertialPhase(wait(nav(),330.99)),"aligning");
  assert.equal(inertialPhase(aligned()),"nav");
  assert.equal(inertialProgress(aligned()),null);
  close(inertialProgress(wait(nav(),90)),{id:"align",share:90/331,remaining:241});
});
test("air data after 3 s, attitude after 30 s, heading after 300 s, navigation at the end",()=>{
  const at=s=>inertialValid(wait(nav(),s));
  assert.deepEqual(at(2.99),{airData:false,attitude:false,heading:false,navigation:false});
  assert.deepEqual(at(3),{airData:true,attitude:false,heading:false,navigation:false});
  assert.equal(at(29.99).attitude,false);assert.equal(at(30).attitude,true);
  assert.equal(at(299.99).heading,false);assert.equal(at(300).heading,true);
  assert.equal(at(330).navigation,false);assert.equal(at(331).navigation,true);
});
test("ON BAT comes on 2 s after the start for 5 s, and stays while only a battery feeds the unit",()=>{
  const lamp=(s,ac)=>onBatLamp(wait(nav(),s),{ac});
  assert.deepEqual([0,1.99,2,6.99,7,300].map(s=>lamp(s,true)),[false,false,true,true,false,false]);
  assert.deepEqual([0,7,300].map(s=>lamp(s,false)),[true,true,true]);
  assert.equal(onBatLamp(newInertial(),{ac:false}),false);
  assert.equal(onBatLamp(wait(nav(),10,{powered:false}),{ac:false}),false);
});
test("splitting an alignment with a powered zero step does not restart it, at any moment",()=>{
  // The source of power is not modelled here: whoever connects the unit must keep "powered" true across a change.
  for(let moment=0;moment<=331;moment++){
    const u=wait(wait(wait(nav(),moment),0),331-moment);
    assert.equal(inertialPhase(u),"nav",String(moment));
  }
});
test("a real loss of power at any moment starts the full alignment again",()=>{
  for(let moment=0;moment<=340;moment++){
    let u=wait(nav(),moment);u=wait(u,0,{powered:false});
    assert.equal(inertialPhase(u),"off");assert.equal(inertialProgress(u),null);
    u=wait(u,0);assert.equal(inertialPhase(u),"aligning",String(moment));
    close(inertialProgress(u).remaining,331);
    assert.equal(inertialPhase(wait(u,330.9)),"aligning");assert.equal(inertialPhase(wait(u,331)),"nav");
  }
});
test("off and on again starts again at any moment of an unfinished alignment",()=>{
  for(let moment=0;moment<331;moment+=1){
    const u=turn(turn(wait(nav(),moment),"off"),"nav");
    close(inertialProgress(u).remaining,331);
  }
});
test("back to NAV within 5 s of a finished alignment takes 30 s",()=>{
  const off=turn(aligned(),"off"),back=s=>turn(wait(off,s),"nav");
  for(const s of [0,1,4.999,5])close(inertialProgress(back(s)).remaining,30);
  for(const s of [5.001,6,900,1e9])close(inertialProgress(back(s)).remaining,331);
  assert.equal(inertialPhase(wait(back(5),30)),"nav");
  close(inertialProgress(turn(wait(run(off,Array(50).fill(.1),wait),0),"nav")).remaining,30);
  // A loss of power inside the window, or during the short alignment, ends it.
  close(inertialProgress(wait(turn(wait(off,1,{powered:false}),"nav"),0)).remaining,331);
  close(inertialProgress(wait(wait(back(1),10,{powered:false}),0)).remaining,331);
});
test("the knob turned without power waits for power",()=>{
  let u=turn(newInertial(),"nav");
  assert.equal(inertialPhase(u),"off");
  u=wait(u,100,{powered:false});assert.equal(u.elapsed,0);
  assert.equal(inertialPhase(wait(u,331)),"nav");
});
test("movement while aligning starts again, afterwards it does not matter",()=>{
  const moved=wait(wait(nav(),200),1,{powered:true,moving:true});
  close(inertialProgress(moved).remaining,331);
  assert.equal(inertialPhase(wait(aligned(),10,{powered:true,moving:true})),"nav");
});
test("ATT gives attitude only, and NAV from ATT aligns in full",()=>{
  const att=turn(aligned(),"att");
  assert.equal(inertialPhase(att),"att-wait");close(inertialProgress(att),{id:"attitude",share:0,remaining:30});
  assert.equal(inertialPhase(wait(att,30)),"att");
  assert.deepEqual(inertialValid(wait(att,900)),{airData:true,attitude:true,heading:false,navigation:false});
  close(inertialProgress(turn(att,"nav")).remaining,331);
  close(inertialProgress(turn(turn(att,"off"),"nav")).remaining,331);
});
test("one long step equals many small ones; odd steps do no harm",()=>{
  const next=random(1);
  for(let round=0;round<200;round++){
    const total=next()*900,start=round%2?nav():turn(wait(turn(aligned(),"off"),next()*4),"nav");
    close(run(start,uneven(total,next),wait),wait(start,total));
  }
  close(run(nav(),Array(3310).fill(.1),wait),aligned());
  assert.equal(inertialPhase(wait(nav(),900)),"nav");assert.equal(inertialPhase(wait(nav(),1e12)),"nav");
  for(const bad of [0,-5,NaN,Infinity,undefined])close(wait(nav(),bad),nav());
});
test("a step changes nothing that it was given",()=>{
  const u=nav(),copy={...u};
  wait(u,100);turn(u,"off");assert.deepEqual(u,copy);assert.ok(Object.isFrozen(u));
});
