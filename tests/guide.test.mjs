// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {initialState,operate,operateDoor,requestService,selectPosition} from "../src/sim.mjs";
import {controlById} from "../src/controls.mjs";
import {PUMP_BUTTONS} from "../src/controls-fuel.mjs";
import {serviceById} from "../src/ground-services.mjs";
import {hasAc} from "../src/electrical-logic.mjs";
import {STEPS,closingText,nextStep,stepList} from "../src/guide.mjs";
import {SIGNS,clearToStart,follow,onGroundPower,press,run,withApuBleed,withBothEngines,withoutCable} from "./aircraft-kit.mjs";

/** The state in front of ENG MASTER 2, with everything before it done. */
function readyToStart(){
  const s=clearToStart(withoutCable(withApuBleed()));press(s,"NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb",...PUMP_BUTTONS,...SIGNS,"BeaconLtSwtch","eng_mode");
  assert.equal(nextStep(s).id,"Rcutoff");return s;
}
test("every step names a ground service or a control, and a position where the control has several",()=>{
  for(const step of STEPS){
    if(step.service){assert.ok(serviceById(step.service));assert.equal(step.id,undefined);continue;}
    const control=controlById(step.id);assert.ok(control,step.id);
    assert.equal(!!control.positions,step.position!==undefined,step.id);
    assert.equal(controlById(step.id).unavailable,undefined);
  }
});
test("after a failed start the guide says why and how to go on",()=>{
  const s=readyToStart();press(s,"APUBleedBtn");run(s,3);press(s,"Rcutoff");run(s,15);press(s,"APUBleedBtn");
  const step=nextStep(s);assert.equal(step.id,"Rcutoff");assert.match(step.text,/沒有引氣.*關閉 ENG MASTER 2/);
  press(s,step.id);assert.match(nextStep(s).text,/^打開 ENG MASTER 2/);
});
test("the guide leads around switches the user has changed",()=>{
  const s=readyToStart();selectPosition(s,"XbleedKnb",0);
  assert.deepEqual([nextStep(s).id,nextStep(s).position],["XbleedKnb",1]);
  const cold=initialState();press(cold,"BatteryBtn1","BatteryBtn2","BusTieBtn");
  assert.equal(nextStep(cold).id,"BusTieBtn");press(cold,"BusTieBtn");assert.equal(nextStep(cold).id,"ExtPwrBtn");
  selectPosition(s,"XbleedKnb",1);press(s,"ParkBrk");assert.equal(nextStep(s).id,"ParkBrk");press(s,"ParkBrk");assert.equal(nextStep(s).id,"Rcutoff");
  const s2=withBothEngines();press(s2,"NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb",...PUMP_BUTTONS,...SIGNS,"BeaconLtSwtch","ExtPwrBtn","Gen1Btn","Gen2Btn");
  assert.equal(nextStep(s2).id,"Gen1Btn","never switch the only source off");
});
test("whoever comes to the stand ends the clearance, and the guide asks for it again",()=>{
  const s=readyToStart();requestService(s,"loadForward");run(s,2);
  const step=nextStep(s);assert.equal(step.service,"clearance");assert.equal(step.id,undefined);assert.equal(step.view,undefined);
  follow(s,step);run(s,1);assert.equal(nextStep(s).waiting,true);assert.match(nextStep(s).text,/等待前貨艙/);
  run(s,150);assert.equal(nextStep(s).id,"Rcutoff");
});
test("one step switches on all six fuel pumps, whichever are off",()=>{
  const s=withApuBleed();press(s,"NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","CFuelTank1Btn");const total=nextStep(s).total,index=nextStep(s).index;
  for(let left=5;left>0;left--){const step=nextStep(s);assert.equal(step.index,index);assert.notEqual(step.id,"CFuelTank1Btn");assert.match(step.text,new RegExp("還有 "+left+" 個"));follow(s,step);}
  assert.ok(s.fuel.pumps.every(Boolean));assert.equal(nextStep(s).id,"ExtPwrBtn");assert.equal(total,STEPS.length);
});
test("the beacon is switched on before an engine is started, not after",()=>{
  const at=id=>STEPS.findIndex(step=>step.id===id||step.service===id);
  assert.ok(at("clearance")<at("BeaconLtSwtch")&&at("BeaconLtSwtch")<at("Rcutoff"));
  const s=clearToStart(withoutCable(withApuBleed()));press(s,"NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb",...PUMP_BUTTONS);
  assert.deepEqual([nextStep(s).id,nextStep(s).many],["SeatBeltSwtch",true]);press(s,...SIGNS);assert.equal(nextStep(s).id,"BeaconLtSwtch");
});
test("ENG MASTER names the first point that is still open",()=>{
  const started=prepare=>{const s=withApuBleed();selectPosition(s,"eng_mode",2);prepare(s);return press(s,"Rcutoff")[0];};
  assert.match(started(s=>{operateDoor(s,"L4");run(s,10);}),/注意：左後登機門還開著/);
  assert.match(started(s=>{requestService(s,"stairs");run(s,10);}),/注意：登機梯還在飛機旁/);
  assert.match(started(()=>{}),/注意：地勤尚未確認/);
  assert.match(started(clearToStart),/注意：防撞燈還沒打開/);
  assert.match(started(s=>{clearToStart(s);press(s,"BeaconLtSwtch","ParkBrk");}),/注意：停留煞車已放開/);
  assert.doesNotMatch(started(s=>{clearToStart(s);press(s,"BeaconLtSwtch");}),/注意/);
});
test("without the ground power cable the guide asks the crew for it",()=>{
  const s=initialState();press(s,"BatteryBtn1","BatteryBtn2");requestService(s,"power");run(s,51);
  assert.equal(s.externalConnected,false);assert.equal(nextStep(s).service,"power");
  follow(s,nextStep(s));assert.deepEqual([nextStep(s).id,nextStep(s).waiting],["APUMasterBtn",false],"the battery is enough for that");
  run(s,60);assert.deepEqual([nextStep(s).id,nextStep(s).waiting],["ExtPwrBtn",false]);
});
test("it waits for the engine instead of asking twice",()=>{
  const s=readyToStart();press(s,"Rcutoff");const step=nextStep(s);
  assert.deepEqual([step.id,step.waiting],["Lcutoff",true]);assert.match(step.text,/2 號引擎啟動中/);run(s,60);assert.equal(nextStep(s).waiting,false);
});
test("the guide ends, and a cold aircraft begins at the first step",()=>{
  assert.equal(nextStep(initialState()).index,0);assert.equal(nextStep(onGroundPower()).id,"NavLogoLtSwtch");
  const s=withBothEngines();press(s,"NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb",...PUMP_BUTTONS,...SIGNS,"BeaconLtSwtch");
  assert.equal(nextStep(s).service,"power");follow(s,nextStep(s));assert.equal(nextStep(s).id,"FlapsLever");operate(s,"FlapsLever");assert.equal(nextStep(s),null);
  assert.equal(closingText(s),"慣性系統還要校準 5:31。");run(s,331);assert.equal(closingText(s),"");
});
test("the alignment holds nobody up: the next step can be done at once, and none waits for it",()=>{
  const s=onGroundPower();
  for(const id of ["NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","APUMasterBtn","APUStartBtn"]){
    const step=nextStep(s);assert.deepEqual([step.id,step.waiting],[id,false]);assert.doesNotMatch(follow(s,step),/尚未|不能|拒絕/);
  }
  assert.ok(s.inertial.every(unit=>unit.elapsed===0),"not a second has passed");
  // From here the guide only ever waits for the APU, the crew and the engines.
  for(let i=0;i<4000&&nextStep(s);i++){const step=nextStep(s);if(step.waiting){assert.doesNotMatch(step.text,/慣性/);run(s,.25);}else follow(s,step);}
  assert.equal(nextStep(s),null);
});
/** While the APU starts: everything before it is done. */
function apuStarts(){const s=onGroundPower();press(s,"NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","APUMasterBtn","APUStartBtn");return s;}
test("while the APU starts, the guide asks for what can be done now, and waits only when nothing is left",()=>{
  const s=apuStarts();
  for(let i=0;i<6;i++){const step=nextStep(s);assert.equal(step.waiting,false);assert.ok(PUMP_BUTTONS.includes(step.id),step.id);follow(s,step);}
  const step=nextStep(s);assert.deepEqual([step.id,step.waiting,step.waits],["APUBleedBtn",true,"apu"]);
  run(s,70);assert.deepEqual([nextStep(s).id,nextStep(s).waiting],["APUBleedBtn",false]);
});
test("what the user is asked for stays the same until it is done, although something earlier has become possible",()=>{
  const s=apuStarts();follow(s,nextStep(s));const {index}=nextStep(s);run(s,70);
  assert.equal(nextStep(s).id,"APUBleedBtn");assert.ok(PUMP_BUTTONS.includes(nextStep(s,index).id));
  while(PUMP_BUTTONS.includes(nextStep(s,index).id))follow(s,nextStep(s,index));
  assert.equal(nextStep(s,index).id,"APUBleedBtn");
  // It does not stay when the power for it is gone.
  const dark=apuStarts();follow(dark,nextStep(dark));press(dark,"ExtPwrBtn");assert.equal(nextStep(dark,nextStep(dark).index).id,"ExtPwrBtn");
});
test("the list ticks what is done, also ahead of the present step, but not what a cold aircraft is anyway",()=>{
  const s=apuStarts();while(!nextStep(s).waiting)follow(s,nextStep(s));
  const list=stepList(s),at=text=>list.find(line=>line.text===text);
  assert.deepEqual([at("六個燃油泵").done,at("APU 引氣").done,at("APU 引氣").now],[true,false,true]);
  assert.equal(stepList(initialState()).some(line=>line.done),false);
});
test("before the engines start the aircraft goes on its own power, and the crew takes the cable away",()=>{
  const s=withApuBleed();press(s,"NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb",...PUMP_BUTTONS);
  assert.equal(nextStep(s).id,"ExtPwrBtn");press(s,"APUGenBtn");assert.equal(nextStep(s).id,"APUGenBtn","never switch the only source off");
  press(s,"APUGenBtn");follow(s,nextStep(s));assert.ok(hasAc(s));assert.equal(s.externalPower,false);
  const step=nextStep(s);assert.deepEqual([step.service,step.waiting],["power",false]);assert.match(step.text,/拔/);
  follow(s,step);assert.equal(nextStep(s).service,"clearance","nobody has to wait for the cable");run(s,60);assert.equal(s.ground.services.power,undefined);assert.equal(s.externalConnected,false);
  assert.equal(nextStep(s).service,"clearance","it is not asked for the cable again");
});
