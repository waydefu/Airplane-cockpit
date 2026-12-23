// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CONTROL_LABELS,initialState,hasDc,hasAc,needsTick,operate,selectPosition,advance,adjustFcu,readouts,effectiveLighting,apuSpoolingDown} from "../src/sim.mjs";
import {stateText} from "../src/controls.mjs";
import {IR_POSITIONS,LATITUDE,irAir,irAttitude,irHeading,irMode,irNavigates,restoreInertial} from "../src/inertial-logic.mjs";
import {ALIGNED,IR_KNOBS,align,onGroundPower,press,run} from "./aircraft-kit.mjs";
import {runwayCentre} from "./timing-kit.mjs";
import {alignSeconds} from "../src/timing-logic.mjs";
import {exteriorLighting,wiperSpeed} from "../src/exterior-lights-logic.mjs";

test("Cold & Dark means no AC and no DC",()=>{
  const s=initialState();
  assert.equal(hasAc(s),false);
  assert.equal(hasDc(s),false);
  assert.equal(readouts(s).apu,"OFF");
});
test("APU cannot start without power and master",()=>{
  const s=initialState();
  assert.match(operate(s,"APUStartBtn"),/需要/);
  assert.equal(s.apuStarting,false);
  operate(s,"BatteryBtn1");
  assert.equal(hasDc(s),true);
  assert.match(operate(s,"APUStartBtn"),/需要/);
  assert.equal(s.apuStarting,false);
});
test("ground power enables AC and FCU adjustments",()=>{
  const s=initialState();
  assert.match(adjustFcu(s,"heading",1),/無 AC/);
  operate(s,"ExtPwrBtn");
  assert.equal(hasAc(s),true);
  assert.match(operate(s,"hdg_sel"),/001/);
  assert.equal(s.heading,1);
  assert.equal(adjustFcu(s,"speed",-1),"SPEED → 249");
});
test("APU starter transitions to AVAIL and supplies AC when generator selected",()=>{
  const s=initialState();
  operate(s,"BatteryBtn1");
  operate(s,"APUMasterBtn");
  operate(s,"APUStartBtn");
  assert.equal(s.apuStarting,true);
  assert.equal(advance(s,20),false);assert.equal(s.apuN,0,"the flap opens first");assert.equal(readouts(s).apu,"START 30%");
  assert.equal(advance(s,45.75),false);assert.equal(readouts(s).apu,"START 99%");
  assert.equal(s.apuAvailable,false);assert.equal(hasAc(s),false);
  assert.equal(advance(s,.25),true);assert.match(s.last,/APU AVAIL.*示意/);
  assert.equal(s.apuAvailable,true);
  assert.equal(hasAc(s),true);
  operate(s,"APUGenBtn");
  assert.equal(hasAc(s),false);
});
test("turning master off cancels startup and bleed",()=>{
  const s=initialState();
  operate(s,"BatteryBtn2");
  operate(s,"APUMasterBtn");
  operate(s,"APUStartBtn");
  assert.match(operate(s,"APUBleedBtn"),/尚未就緒/);
  advance(s,66);
  operate(s,"APUBleedBtn");
  assert.equal(s.apuBleed,true);
  operate(s,"APUMasterBtn");
  assert.equal(s.apuAvailable,false);
  assert.equal(s.apuBleed,false);
});
test("headings wrap and altitude respects limits",()=>{
  const s=initialState();operate(s,"ExtPwrBtn");
  adjustFcu(s,"heading",-1);assert.equal(s.heading,359);
  adjustFcu(s,"heading",2);assert.equal(s.heading,1);
  adjustFcu(s,"altitude",100000);assert.equal(s.altitude,49000);
  adjustFcu(s,"altitude",-100000);assert.equal(s.altitude,100,"FCU window minimum");
  adjustFcu(s,"altitude",1000);assert.equal(s.altitude,1000,"thousands stay round");
});
test("unimplemented controls never claim real autopilot or thrust action",()=>{
  const s=initialState();
  assert.match(operate(s,"ap1"),/尚未實作/);
  assert.match(operate(s,"thr_l_body"),/尚未實作/);
  assert.equal(s.apuAvailable,false);
});
test("ADIRS selectors are mechanical, but navigation needs power",()=>{
  const s=initialState();
  assert.match(operate(s,"IR1ModeKnb"),/沒有電源/);
  assert.equal(s.ir[0],1);assert.equal(readouts(s).ir,"OFF");assert.equal(stateText(s,"IR1ModeKnb"),"等待供電");
  run(s,60);operate(s,"ExtPwrBtn");assert.equal(readouts(s).ir,"校準 5:31（示意）","the time without power does not count");
  run(s,ALIGNED);assert.equal(readouts(s).ir,"1/3 NAV（示意）");
  selectPosition(s,"IR1ModeKnb",0);assert.equal(s.ir[0],0);assert.equal(readouts(s).ir,"OFF");
});
test("NAV aligns for 5:31 and says how long it still takes",()=>{
  assert.equal(alignSeconds(LATITUDE),alignSeconds(runwayCentre.lat));assert.equal(alignSeconds(LATITUDE),ALIGNED);
  const s=onGroundPower();run(s,95);assert.equal(needsTick(s),false);
  assert.equal(operate(s,"IR1ModeKnb"),"ADIRS 1 → NAV：校準 5:31（示意），可以先做別的");assert.equal(needsTick(s),true);
  const has=()=>[irAir(s,0),irAttitude(s,0),irHeading(s,0),irNavigates(s,0)].map(Number).join("");
  let from=0;
  for(const [until,delivers,text] of [[0,"0000","校準 5:31"],[2.75,"0000","校準 5:29"],[3,"1000","校準 5:28"],[29.75,"1000","校準 5:02"],[30,"1100","校準 5:01"],[79,"1100","校準 4:12"],[299.75,"1100","校準 0:32"],[300,"1110","校準 0:31"],[330.75,"1110","校準 0:01"]]){
    assert.deepEqual(run(s,until-from),[]);from=until;
    assert.deepEqual([has(),stateText(s,"IR1ModeKnb"),readouts(s).ir],[delivers,text,text+"（示意）"],until+" s");
  }
  assert.deepEqual(run(s,.25),["1 號慣性系統校準完成"]);assert.equal(has(),"1111");
  assert.equal(stateText(s,"IR1ModeKnb"),"導航");assert.equal(readouts(s).ir,"1/3 NAV（示意）");assert.equal(needsTick(s),false);
  operate(s,"IR2ModeKnb");run(s,20);operate(s,"IR3ModeKnb");assert.equal(readouts(s).ir,"校準 5:31（示意）","the last one counts");
  assert.deepEqual(run(s,ALIGNED),["2 號慣性系統校準完成","3 號慣性系統校準完成"]);assert.equal(readouts(s).ir,"3/3 NAV（示意）");
});
test("a change of the power source is no interruption, a moment without power is one, and a battery is enough",()=>{
  const s=onGroundPower();press(s,...IR_KNOBS);run(s,200);
  operate(s,"ExtPwrBtn");assert.equal(hasAc(s),false);assert.equal(readouts(s).ir,"校準 2:11（示意）");run(s,130.75);
  assert.equal(irNavigates(s,0),false);assert.deepEqual(run(s,.25),["1、2、3 號慣性系統校準完成"]);
  // Off and on between two steps: the unit must not miss it.
  press(s,"BatteryBtn1","BatteryBtn2");assert.equal(readouts(s).ir,"OFF");press(s,"BatteryBtn1");assert.equal(readouts(s).ir,"校準 5:31（示意）");
});
test("off and on again within 5 seconds of a finished alignment takes 30 seconds, later the full time",()=>{
  for(const [wait,left] of [[4,"0:30"],[5.25,"5:31"],[900,"5:31"]]){
    const s=align(onGroundPower());selectPosition(s,"IR1ModeKnb",0);
    // The page only lets time pass while something asks for it.
    for(let t=0;t<wait;t+=.25)if(needsTick(s))advance(s,.25);
    assert.ok(selectPosition(s,"IR1ModeKnb",1).includes("校準 "+left),wait+" s off");
  }
});
test("an aircraft that moves while it aligns begins again and says so once",()=>{
  const s=onGroundPower();press(s,"IR1ModeKnb");run(s,100);s.motion={groundSpeed:1};
  assert.deepEqual(run(s,10),["飛機在移動，1 號慣性系統重新校準"]);assert.equal(readouts(s).ir,"校準 5:31（示意）");
  s.motion.groundSpeed=0;run(s,ALIGNED);s.motion.groundSpeed=60;run(s,30);assert.equal(irNavigates(s,0),true);
});
test("a saved alignment goes on where it was, and one that cannot be begins again",()=>{
  const read=x=>JSON.parse(JSON.stringify(x));
  for(const at of [0,2,29,100,300.25,330.75,331,400]){
    const s=onGroundPower();press(s,"IR1ModeKnb","IR3ModeKnb");run(s,at);selectPosition(s,"IR2ModeKnb",2);
    const back=read(s),dropped=[];restoreInertial(back,read(s).inertial,dropped);assert.deepEqual(back,s);assert.deepEqual(dropped,[]);
    run(s,340);run(back,340);assert.deepEqual(back,s,"saved after "+at+" s");
  }
  const s=onGroundPower();press(s,...IR_KNOBS);run(s,100);const [good]=read(s.inertial);
  const broken=[null,"x",{},{...good,knob:"att"},{...good,elapsed:332},{...good,elapsed:-1},{...good,duration:5},{...good,elapsed:null},{...good,powered:1},
    {...good,quick:true},{...good,offFor:-1},{...good,full:0},{...good,more:1},{...good,powered:false}];
  for(const raw of broken){
    const back=read(s),dropped=[];restoreInertial(back,[raw,good,good],dropped);
    assert.deepEqual([dropped,back.inertial[0].elapsed,back.inertial[1].elapsed],[[".inertial.0"],0,100],JSON.stringify(raw));
    run(back,ALIGNED);assert.ok(irNavigates(back,0));
  }
  // An older save knows the selectors only; one from an aircraft that has lost its power since is off.
  const old=read(s),dropped=[];restoreInertial(old,undefined,dropped);assert.deepEqual([dropped,readouts(old).ir],[[],"校準 5:31（示意）"]);
  // The page takes over such a state as it is, without asking for a restored one.
  const plain={...read(s),inertial:initialState().inertial};assert.equal(needsTick(plain),true);advance(plain,.25);run(plain,ALIGNED);assert.equal(readouts(plain).ir,"3/3 NAV（示意）");
  const dark=read(s);dark.batteries=[false,false];dark.externalPower=false;restoreInertial(dark,read(s.inertial));assert.equal(readouts(dark).ir,"OFF");
});
test("ADIRS in ATT gives attitude only and is never counted as navigating",()=>{
  const s=initialState();operate(s,"ExtPwrBtn");
  const taps=[];for(let i=0;i<5;i++){operate(s,"IR1ModeKnb");taps.push(s.ir[0]);}
  assert.deepEqual(taps,[1,2,1,0,1],"OFF, NAV, ATT and back");
  assert.match(selectPosition(s,"IR1ModeKnb",2),/ATT.*30 秒後.*只有姿態.*尚未實作/);assert.equal(irAttitude(s,0),false);assert.equal(stateText(s,"IR1ModeKnb"),"姿態 0:30");
  run(s,29.75);assert.equal(irAttitude(s,0),false);run(s,.25);assert.equal(irAttitude(s,0),true);
  assert.equal(readouts(s).ir,"1/3 ATT（示意）");assert.equal(stateText(s,"IR1ModeKnb"),"只有姿態");
  run(s,900);assert.deepEqual([irAir(s,0),irHeading(s,0),irNavigates(s,0)],[true,false,false]);
  selectPosition(s,"IR2ModeKnb",1);run(s,ALIGNED);assert.equal(readouts(s).ir,"1 NAV 1 ATT（示意）");assert.equal(irNavigates(s,1),true);
  operate(s,"ExtPwrBtn");assert.equal(irMode(s,0),"OFF");assert.equal(stateText(s,"IR1ModeKnb"),"等待供電");
});

test("loss of DC aborts pending APU startup",()=>{
 const s=initialState();operate(s,"BatteryBtn1");operate(s,"APUMasterBtn");operate(s,"APUStartBtn");advance(s,4);operate(s,"BatteryBtn1");assert.equal(s.apuStarting,false);assert.equal(s.apuSeconds,0);operate(s,"BatteryBtn1");advance(s,100);assert.equal(s.apuAvailable,false);assert.equal(s.apuMaster,true,"the button stays, START has to be pressed again");
});
test("loss of AC clears FD and stops navigation, but leaves the selectors where they are",()=>{
 const s=initialState();assert.match(operate(s,"fd1"),/供電/);operate(s,"ExtPwrBtn");operate(s,"fd1");operate(s,"IR1ModeKnb");operate(s,"ExtPwrBtn");assert.deepEqual(s.fd,[false,false]);assert.deepEqual(s.ir,[1,0,0]);assert.equal(readouts(s).ir,"OFF");
});
test("FCU rejects nonfinite or fractional inputs and wraps arbitrary integer headings",()=>{
 const s=initialState();operate(s,"ExtPwrBtn");for(const x of [NaN,Infinity,0.5,"5"])assert.match(adjustFcu(s,"heading",x),/無效/);adjustFcu(s,"heading",-7201);assert.equal(s.heading,359);
});
test("APU spools down after shutdown and cannot restart until it has slowed",()=>{
 const s=initialState();operate(s,"ExtPwrBtn");operate(s,"APUMasterBtn");operate(s,"APUStartBtn");advance(s,67);assert.equal(s.apuN,100);
 operate(s,"APUMasterBtn");assert.equal(apuSpoolingDown(s),true);assert.match(readouts(s).apu,/^STOPPING 100%/);
 operate(s,"APUMasterBtn");assert.match(operate(s,"APUStartBtn"),/停轉/);assert.equal(s.apuStarting,false);
 advance(s,22.5);assert.match(operate(s,"APUStartBtn"),/停轉（7%/);assert.equal(s.apuStarting,false);
 const early=structuredClone(s);advance(early,.5);assert.match(operate(early,"APUStartBtn"),/^APU START：約 0:46 後可用（示意）/,"below 7 %, with the flap still open");
 assert.equal(advance(s,27.25),false);assert.equal(advance(s,.25),true);assert.match(s.last,/已停轉/);assert.equal(s.apuN,0);assert.equal(readouts(s).apu,"MASTER ON");
 operate(s,"APUStartBtn");assert.equal(s.apuStarting,true);
});
test("running APU shuts down when all DC is lost",()=>{
 const s=initialState();operate(s,"BatteryBtn1");operate(s,"APUMasterBtn");operate(s,"APUStartBtn");advance(s,66);
 operate(s,"BatteryBtn1");assert.equal(s.apuAvailable,true,"generator still supplies DC");
 assert.match(operate(s,"APUGenBtn"),/失去 DC/);assert.equal(s.apuAvailable,false);assert.equal(hasDc(s),false);
});
test("interior lights keep their knob position but need power to shine",()=>{
 const s=initialState();assert.match(operate(s,"DomeLtSwtch"),/DIM.*無電源/);assert.equal(effectiveLighting(s).dome,0);
 operate(s,"BatteryBtn1");assert.equal(effectiveLighting(s).dome,.5);assert.equal(effectiveLighting(s).panel,0);
 operate(s,"ExtPwrBtn");assert.equal(effectiveLighting(s).panel,.6);
 assert.match(operate(s,"flood_lt_main"),/20%/);assert.match(operate(s,"flood_lt_main",-1),/ 0%/);assert.match(operate(s,"flood_lt_main",-1),/20%/,"a dimmer has end stops");
 assert.match(selectPosition(s,"flood_lt_main",5),/100%/);assert.match(operate(s,"flood_lt_main"),/80%/);
});
test("annunciator switch goes from BRT to TEST and back to DIM, and is OFF without power",()=>{
 const s=initialState();assert.equal(effectiveLighting(s).annunciator,"OFF");operate(s,"BatteryBtn1");
 assert.equal(effectiveLighting(s).annunciator,"BRT");operate(s,"AnnunciatorLtSwtch");assert.equal(effectiveLighting(s).annunciator,"TEST");
 operate(s,"AnnunciatorLtSwtch");assert.equal(readouts(s).annunciator,"BRT");operate(s,"AnnunciatorLtSwtch");assert.equal(readouts(s).annunciator,"DIM");
});
test("every labelled control is handled by the simulation",()=>{
 for(const id of Object.keys(CONTROL_LABELS))assert.doesNotMatch(operate(initialState(),id),/尚未接入/);
});
test("a plain tap walks through all positions and turns back at the end stop; shift goes one step back",()=>{
 const s=initialState(),seen=[];for(let i=0;i<9;i++){operate(s,"FlapsLever");seen.push(s.flapLever);}
 assert.deepEqual(seen,[1,2,3,4,3,2,1,0,1]);operate(s,"FlapsLever",-1);assert.equal(s.flapLever,0);operate(s,"FlapsLever");assert.equal(s.flapLever,1);
 assert.match(selectPosition(s,"FlapsLever",4),/FULL/);assert.match(selectPosition(s,"FlapsLever",5),/沒有這個位置/);assert.match(selectPosition(s,"BatteryBtn1",0),/沒有這個位置/);
 assert.equal(s.flapLever,4);assert.deepEqual(s.batteries,[false,false]);
});
test("exterior lamps need AC, the wipers DC, and STROBE AUTO stays dark on the ground",()=>{
 const s=initialState();selectPosition(s,"NavLogoLtSwtch",1);selectPosition(s,"StrobeLtSwtch",1);selectPosition(s,"LandingLtSwtch",2);selectPosition(s,"NoseLtSwtch",2);selectPosition(s,"LeftWiperKnb",2);operate(s,"BeaconLtSwtch");
 const dark=exteriorLighting(s);assert.deepEqual([dark.nav,dark.beacon,dark.landingLeft,dark.nose,wiperSpeed(s,0)],[false,false,false,0,0]);assert.equal(dark.landingLeftOut,true,"the switch itself lowers the lamp");
 operate(s,"ExtPwrBtn");const lit=exteriorLighting(s);assert.deepEqual([lit.nav,lit.logo,lit.beacon,lit.landingLeft,lit.landingRight,lit.nose,lit.strobe,wiperSpeed(s,0)],[true,true,true,true,false,2,false,2]);
 selectPosition(s,"StrobeLtSwtch",2);assert.equal(exteriorLighting(s,lit).strobe,true);
});
