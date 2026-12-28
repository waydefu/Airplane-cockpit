// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {adjustFcu,advance,initialState,operateDoor,requestService,selectPosition} from "../src/sim.mjs";
import {controlById} from "../src/controls.mjs";
import {PUMP_BUTTONS} from "../src/controls-fuel.mjs";
import {serviceById} from "../src/ground-services.mjs";
import {openNeeds,startDeparture} from "../src/departure-logic.mjs";
import {TANK_CAPACITY_KG} from "../src/fuel-logic.mjs";
import {hasAc} from "../src/electrical-logic.mjs";
import {STEPS,closingText,nextStep,stepList} from "../src/guide.mjs";
import {boardAll,changeLoad} from "../src/load-logic.mjs";
import {atWork,countText,toCall} from "../src/turnaround-logic.mjs";
import {SIGNS,clearToStart,follow,onGroundPower,press,run,withApuBleed,withBothEngines,withoutCable} from "./aircraft-kit.mjs";

/** What the guide asks for before the crew is called, and what can be done while it works. */
const COCKPIT=["NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb",...PUMP_BUTTONS];
const prepare=s=>{press(s,...COCKPIT);adjustFcu(s,"altitude",5000-s.altitude);return s;};
/** Everybody on board, the stand is clear, all is set up. The beacon is still off: its moment is in the departure. */
function readyToPush(){
  const s=prepare(clearToStart(withoutCable(withApuBleed())));press(s,...SIGNS);
  assert.equal(nextStep(s),null);assert.equal(s.beacon,false);return s;
}
/** Only what `guide` waits for keeps it: lets time pass until it asks for something else. */
const until=(s,done,most=2000)=>{for(let t=0;t<most;t+=.25){if(done(s))return t;advance(s,.25);}assert.fail("never: "+JSON.stringify(nextStep(s)));};
test("every step names a ground service or a control, and a position where the control has several",()=>{
  for(const step of STEPS){
    if(step.service){assert.ok(serviceById(step.service));assert.equal(step.id,undefined);continue;}
    const control=controlById(step.id);assert.ok(control,step.id);
    assert.equal(!!control.positions,step.position!==undefined,step.id);
    assert.equal(controlById(step.id).unavailable,undefined);
  }
});
test("the guide leads around switches the user has changed",()=>{
  const cold=initialState();press(cold,"BatteryBtn1","BatteryBtn2","BusTieBtn");
  assert.equal(nextStep(cold).id,"BusTieBtn");press(cold,"BusTieBtn");assert.equal(nextStep(cold).id,"ExtPwrBtn");
  const s=withBothEngines();prepare(s);press(s,...SIGNS,"BeaconLtSwtch","ExtPwrBtn","Gen1Btn","Gen2Btn");
  assert.equal(nextStep(s).id,"Gen1Btn","never switch the only source off");
});
test("whoever comes to the stand ends the clearance, and the guide asks for it again",()=>{
  const s=readyToPush();changeLoad(s,"bags",1);requestService(s,"loadForward");run(s,2);
  assert.equal(nextStep(s).service,"loadAft","12 more bags are for both holds");follow(s,nextStep(s));assert.match(nextStep(s).text,/^等待旅客上機與裝載：後艙行李準備中、前艙行李準備中$/);
  requestService(s,"loadForward");requestService(s,"loadAft");
  assert.equal(nextStep(s).service,"clearance");follow(s,nextStep(s));run(s,1);assert.equal(nextStep(s).waiting,true);assert.match(nextStep(s).text,/等待前貨艙/);
  run(s,150);assert.equal(nextStep(s),null);
});
test("one step switches on all six fuel pumps, whichever are off",()=>{
  const s=withApuBleed();press(s,"NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","CFuelTank1Btn");const total=nextStep(s).total,index=nextStep(s).index;
  for(let left=5;left>0;left--){const step=nextStep(s);assert.equal(step.index,index);assert.notEqual(step.id,"CFuelTank1Btn");assert.match(step.text,new RegExp("還有 "+left+" 個"));follow(s,step);}
  assert.ok(s.fuel.pumps.every(Boolean));assert.equal(nextStep(s).id,"alt-sel");follow(s,nextStep(s));assert.equal(nextStep(s).id,"ExtPwrBtn");assert.equal(total,STEPS.length);
});
test("the signs come last, after the stand is clear, and nobody asks for the beacon on the stand",()=>{
  const at=id=>STEPS.findIndex(step=>step.id===id||step.service===id);
  assert.ok(at("clearance")<at("SeatBeltSwtch"));assert.equal(at("SeatBeltSwtch"),STEPS.length-1);assert.equal(at("BeaconLtSwtch"),-1);
  const s=prepare(clearToStart(withoutCable(withApuBleed())));
  assert.deepEqual([nextStep(s).id,nextStep(s).many],["SeatBeltSwtch",true]);press(s,...SIGNS);assert.equal(nextStep(s),null);
});
test("ENG MASTER names the first point that is still open",()=>{
  const started=prepare=>{const s=withApuBleed();selectPosition(s,"eng_mode",2);prepare(s);return press(s,"Rcutoff")[0];};
  assert.match(started(s=>{operateDoor(s,"L4");run(s,10);}),/注意：左後登機門還開著/);
  assert.match(started(s=>{requestService(s,"stairs");run(s,10);}),/注意：登機梯還在飛機旁/);
  assert.match(started(()=>{}),/注意：地勤還沒有確認/);
  assert.match(started(clearToStart),/注意：防撞燈還沒打開/);
  assert.match(started(s=>{clearToStart(s);press(s,"BeaconLtSwtch","ParkBrk");}),/注意：停留煞車已放開/);
  assert.doesNotMatch(started(s=>{clearToStart(s);press(s,"BeaconLtSwtch");}),/注意/);
});
test("without the ground power cable the guide asks the crew for it",()=>{
  const s=initialState();press(s,"BatteryBtn1","BatteryBtn2");requestService(s,"power");run(s,51);
  assert.equal(s.externalConnected,false);assert.equal(nextStep(s).service,"power");
  follow(s,nextStep(s));assert.deepEqual([nextStep(s).id,nextStep(s).waiting],["ExtPwrBtn",true],"nothing else goes without power, and the APU comes after the fuel");
  run(s,60);assert.deepEqual([nextStep(s).id,nextStep(s).waiting],["ExtPwrBtn",false]);
});
test("the guide ends ready for the push-back, and a cold aircraft begins at the first step",()=>{
  assert.equal(nextStep(initialState()).index,0);assert.equal(nextStep(onGroundPower()).id,"NavLogoLtSwtch");
  const s=readyToPush();
  assert.match(closingText(s),/^慣性系統還要校準/);run(s,331);assert.equal(closingText(s),"");
  assert.deepEqual(openNeeds(s),[],"nothing is missing for the push-back");assert.match(startDeparture(s),/地勤撤車/);
});
test("whoever has started the engines on the stand is not led back",()=>{
  const s=prepare(withBothEngines());press(s,...SIGNS,"BeaconLtSwtch");
  assert.equal(nextStep(s).service,"power");follow(s,nextStep(s));assert.equal(nextStep(s),null,"the crew has given its clearance? "+nextStep(s)?.text);
});
test("the alignment holds nobody up: the next step can be done at once, and none waits for it",()=>{
  const s=onGroundPower();
  for(const id of ["NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","stairs","fuelling","loadForward","loadAft","catering",...PUMP_BUTTONS,"alt-sel"]){
    const step=nextStep(s);assert.deepEqual([step.service||step.id,step.waiting],[id,false]);assert.doesNotMatch(follow(s,step),/尚未|不能|拒絕|請先/);
  }
  assert.ok(s.inertial.every(unit=>unit.elapsed===0),"not a second has passed");
  // From here the guide only ever waits for the crew and the APU: first for the fuel, then the purser asks and the passengers come.
  assert.deepEqual([nextStep(s).waiting,nextStep(s).waits],[true,"fuelling"]);assert.match(nextStep(s).text,/先加油，再請旅客登機/);
  until(s,x=>!nextStep(x).waiting);assert.equal(nextStep(s).service,"boarding");assert.match(nextStep(s).text,/座艙長：「.*可以登機嗎？」/);assert.ok(s.load.ended.fuelling);
  for(let i=0;i<8000&&nextStep(s);i++){const step=nextStep(s);if(step.waiting){assert.doesNotMatch(step.text,/慣性/);run(s,.25);}else follow(s,step);}
  assert.equal(nextStep(s),null);
});
test("while they load, the guide says for whom it waits and how far they are, the slowest first",()=>{
  const s=prepare(onGroundPower());while(!nextStep(s).waiting)follow(s,nextStep(s));
  until(s,()=>nextStep(s).service==="boarding"&&!nextStep(s).waiting);follow(s,nextStep(s));
  // The fuel is in: the APU is asked for while the passengers still come.
  assert.equal(nextStep(s).id,"APUMasterBtn");assert.ok(s.load.ended.fuelling);assert.equal(s.seatbelts,initialState().seatbelts);
  until(s,()=>{while(nextStep(s)&&!nextStep(s).waiting)follow(s,nextStep(s));return s.load.aboard.passengers>=20&&nextStep(s).waits!=="apu";});const step=nextStep(s);
  assert.equal(step.waiting,true);assert.equal(step.waits,"boarding");assert.match(step.text,/^等待旅客上機與裝載：旅客 \d+／144$/);assert.equal(countText(s,"boarding"),Math.floor(s.load.aboard.passengers+1e-6)+"／144");
  assert.ok(step.share>0&&step.share<1);assert.equal(atWork(s)[0],"boarding");
  until(s,()=>!atWork(s).length);assert.notEqual(nextStep(s).id,"APUMasterBtn");
  // Whoever lets them come with the fuel, which is allowed: all are named, the slowest first.
  const both=prepare(onGroundPower());for(const id of toCall(both))requestService(both,id);until(both,()=>both.ground.services.stairs.phase==="active");requestService(both,"boarding");
  until(both,()=>both.load.aboard.passengers>=20);const busy=nextStep(both);assert.deepEqual([busy.waiting,busy.waits,atWork(both)[0]],[true,"boarding","boarding"]);assert.match(busy.text,/^等待旅客上機與裝載：旅客 \d+／144、/);
});
test("whom the user has sent away or does not need is not asked for again",()=>{
  const s=prepare(onGroundPower());assert.equal(toCall(s).length,6);
  for(const id of ["loadForward","loadAft","catering"]){requestService(s,id);requestService(s,id);}
  assert.deepEqual(toCall(s),["stairs","fuelling","boarding"]);s.fuel.kg=[...TANK_CAPACITY_KG];assert.deepEqual(toCall(s),["stairs","boarding"],"full tanks take nothing");
  requestService(s,"stairs");until(s,()=>s.ground.services.stairs.phase==="active");requestService(s,"boarding");requestService(s,"boarding");run(s,200);assert.deepEqual([toCall(s),atWork(s)],[[],[]]);assert.equal(nextStep(s).id,"APUMasterBtn");
  changeLoad(s,"trolleys",1);assert.deepEqual(toCall(s),["catering"],"another choice calls for it once more");
});
test("stairs that were sent away under the waiting passengers are asked for again",()=>{
  const s=prepare(onGroundPower());for(const id of toCall(s))requestService(s,id);until(s,()=>s.ground.services.stairs.phase==="active");requestService(s,"boarding");requestService(s,"stairs");
  until(s,()=>!nextStep(s).waiting&&nextStep(s).service==="stairs");follow(s,nextStep(s));
  until(s,()=>!nextStep(s).waiting&&nextStep(s).service==="boarding");follow(s,nextStep(s));until(s,()=>s.ground.services.boarding?.phase==="active");
});
/** While the APU starts with everybody on board: everything before it is done. */
function apuStarts(){const s=boardAll(onGroundPower());press(s,"NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","APUMasterBtn","APUStartBtn");return s;}
test("while the APU starts, the guide asks for what can be done now, and waits only when nothing is left",()=>{
  const s=apuStarts();
  for(let i=0;i<6;i++){const step=nextStep(s);assert.equal(step.waiting,false);assert.ok(PUMP_BUTTONS.includes(step.id),step.id);follow(s,step);}
  assert.equal(nextStep(s).id,"alt-sel");follow(s,nextStep(s));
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
  const s=prepare(withApuBleed());
  assert.equal(nextStep(s).id,"ExtPwrBtn");press(s,"APUGenBtn");assert.equal(nextStep(s).id,"APUGenBtn","never switch the only source off");
  press(s,"APUGenBtn");follow(s,nextStep(s));assert.ok(hasAc(s));assert.equal(s.externalPower,false);
  const step=nextStep(s);assert.deepEqual([step.service,step.waiting],["power",false]);assert.match(step.text,/拔/);
  follow(s,step);assert.equal(nextStep(s).service,"clearance","nobody has to wait for the cable");run(s,60);assert.equal(s.ground.services.power,undefined);assert.equal(s.externalConnected,false);
  assert.equal(nextStep(s).service,"clearance","it is not asked for the cable again");
});
