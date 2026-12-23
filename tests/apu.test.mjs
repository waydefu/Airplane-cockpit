// SPDX-License-Identifier: GPL-2.0-only
// The APU of the aircraft: buttons, power, the older fields, and what is believed of a saved one. Its own course over
// time is in timing-apu.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import {APU_START_SECONDS,apuChanging,apuCoolingLeft,apuTooFast,restoreApu} from "../src/apu-logic.mjs";
import {apuPossible,newApu,stepApu} from "../src/apu-cycle-logic.mjs";
import {parkedAirframe} from "../src/airframe-logic.mjs";
import {initialDeparture} from "../src/departure-logic.mjs";
import {initialMotion} from "../src/motion-logic.mjs";
import {advance,hasAc,initialState,needsTick,operate,readouts} from "../src/sim.mjs";
import {APU_STARTS,APU_STOPS,giveApu,onGroundPower,press,run,startedApu,withApuBleed} from "./aircraft-kit.mjs";

const read=x=>JSON.parse(JSON.stringify(x));
/** Time only passes while the aircraft asks for it, as on the page. Returns {seconds, told}. */
function untilStill(s,most=600){
  const told=[];let seconds=0;
  for(;needsTick(s);seconds+=.25){assert.ok(seconds<most,JSON.stringify(s.apu));if(advance(s,.25))told.push(s.last);}
  return {seconds,told};
}
const agrees=s=>{
  const {apu}=s,starting=apu.phase==="waiting"||apu.phase==="starting";
  assert.deepEqual([s.apuMaster,s.apuStarting,s.apuAvailable,s.apuN,s.apuBleed],[apu.master,starting,apu.phase==="available",apu.n,apu.bleed],JSON.stringify(apu));
};
test("the flap takes 20 s, the start 46 s, and the older fields agree with the APU at every step",()=>{
  assert.equal(APU_START_SECONDS,66);assert.equal(APU_STARTS,APU_START_SECONDS);
  const s=onGroundPower();press(s,"APUMasterBtn");assert.equal(press(s,"APUStartBtn")[0],"APU START：約 1:06 後可用（示意）");
  for(let t=.25;t<=70;t+=.25){
    advance(s,.25);agrees(s);
    assert.equal(s.apu.phase,t<20?"waiting":t<66?"starting":"available",t+" s");
    assert.ok(Math.abs(s.apuSeconds-Math.min(t,66))<1e-6);assert.equal(s.apuN===0,t<=21.5,t+" s");
  }
  // With the flap open already the start takes 46 s.
  const ready=onGroundPower();run(ready,90);press(ready,"APUMasterBtn");assert.deepEqual(untilStill(ready),{seconds:20,told:[]});
  assert.equal(press(ready,"APUStartBtn")[0],"APU START：約 0:46 後可用（示意）");
  assert.deepEqual(untilStill(ready),{seconds:46.5,told:["APU AVAIL（時間為示意）"]});assert.equal(ready.apuN,100);
});
test("after bleed use the APU cools down for two minutes, gives nothing any more and says how long it goes on",()=>{
  const s=withApuBleed();press(s,"ExtPwrBtn");assert.equal(hasAc(s),true);
  assert.equal(operate(s,"APUMasterBtn"),"APU MASTER → OFF（用過引氣，先冷卻運轉 2:00，示意）");agrees(s);
  assert.deepEqual([s.apuN,s.apuAvailable,s.apuBleed,hasAc(s),readouts(s).apu],[100,false,false,false,"冷卻 2:00"]);
  run(s,61);assert.equal(readouts(s).apu,"冷卻 0:59");assert.equal(apuTooFast(s),false);
  const again=structuredClone(s);press(again,"APUMasterBtn");assert.equal(again.apuAvailable,true,"MASTER ON goes on with it");
  assert.deepEqual(untilStill(s),{seconds:APU_STOPS-61,told:["APU 已停轉（示意）"]});assert.equal(readouts(s).apu,"OFF");assert.deepEqual([s.apu.flap,s.apuN],[0,0]);
  // The bleed was closed 100 s earlier: the page has to let that time pass although nothing is seen of it.
  const early=withApuBleed();press(early,"APUBleedBtn");for(let t=0;t<100;t+=.25){assert.ok(needsTick(early));advance(early,.25);}
  press(early,"APUMasterBtn");assert.equal(Math.round(apuCoolingLeft(early)),20);
  const never=giveApu(onGroundPower(),startedApu(67));assert.equal(operate(never,"APUMasterBtn"),"APU MASTER → OFF（停轉中，示意）");
});
test("without power the APU stops, whatever it is doing, and a battery change in between is no loss",()=>{
  for(const seconds of [5,40,67]){
    const s=giveApu(onGroundPower(),startedApu(seconds));press(s,"BatteryBtn1","ExtPwrBtn");assert.equal(s.apu.powered,true);
    if(seconds<66){press(s,"BatteryBtn2");assert.match(s.last,/啟動因斷電中止/);}else{press(s,"BatteryBtn2");assert.equal(s.apuAvailable,true,"its own generator");press(s,"APUGenBtn");assert.match(s.last,/失去 DC/);}
    agrees(s);assert.equal(s.apuMaster,true);assert.ok(["off","stopping"].includes(s.apu.phase));
    untilStill(s);assert.equal(s.apuN,0);press(s,"BatteryBtn1");untilStill(s);assert.equal(s.apu.phase,"off","it does not come back by itself");
  }
});
test("a saved APU goes on where it was, from every moment of its life",()=>{
  const lives=[s=>press(s,"APUMasterBtn","APUStartBtn"),s=>press(s,"APUBleedBtn"),s=>press(s,"APUBleedBtn"),s=>press(s,"APUMasterBtn"),s=>press(s,"APUMasterBtn"),s=>press(s,"APUStartBtn")];
  const s=onGroundPower();
  for(const [i,act] of lives.entries()){
    act(s);
    for(let t=0;t<[70,5,30,115,1,30][i];t+=.75){
      const back={...read(s),...initialState().apu},dropped=[];restoreApu(back,read(s),dropped);
      assert.deepEqual(dropped,[]);assert.deepEqual(back.apu,s.apu);agrees(back);
      advance(s,.75);advance(back,.75);assert.deepEqual(back.apu,s.apu);
    }
  }
});
test("an APU that cannot be is dropped alone, and an older save still knows whether it ran",()=>{
  const good=read(stepApu(startedApu(67),0,true)),start=read(startedApu(30));
  assert.ok(apuPossible(good)&&apuPossible(start)&&apuPossible(read(newApu())));
  const broken=[null,"x",[],{},{...good,phase:"flying"},{...good,phase:"constructor"},{...good,n:50},{...good,n:null},{...good,flap:.5},{...good,master:false},{...good,powered:false},{...good,extra:1},{...good,t:1e9},{...good,sinceBleed:121},
    {...good,startTotal:0},{...good,master:"yes"},{...start,bleed:true},{...start,t:50},{...start,test:-1},{...start,coast:51},{...start,phase:"off"},{...start,phase:"cooling",master:false}];
  for(const apu of broken){
    assert.equal(apuPossible(apu),false,JSON.stringify(apu));
    const s=onGroundPower(),dropped=[];restoreApu(s,{apu,apuAvailable:true,apuMaster:true},dropped);
    assert.deepEqual(dropped,[".apu"]);assert.deepEqual(s.apu,newApu());agrees(s);assert.deepEqual(s.batteries,[true,true]);
  }
  const older=fields=>{const s=onGroundPower(),dropped=[];restoreApu(s,fields,dropped);agrees(s);assert.deepEqual(dropped,[]);assert.ok(apuPossible(read(s.apu)));return s.apu;};
  assert.deepEqual(older({}),newApu());assert.deepEqual(older({apuMaster:false,apuAvailable:true}),newApu());
  const ran=older({apuMaster:true,apuStarting:false,apuAvailable:true,apuSeconds:8,apuN:100,apuBleed:true});assert.deepEqual([ran.phase,ran.n,ran.bleed],["available",100,true]);
  assert.equal(older({apuMaster:true,apuStarting:true,apuAvailable:false,apuSeconds:3}).phase,"waiting");
  assert.deepEqual([older({apuMaster:true}).phase,older({apuMaster:true}).master],["off",true]);
  // Taken over without the power that it needs, it stops as soon as anything looks at it.
  const dark=initialState();restoreApu(dark,{apu:good});assert.equal(apuChanging(dark)||hasAc(dark),true);
  press(dark,"APUGenBtn");assert.equal(dark.apuAvailable,false);
});
test("the state of the aircraft has its new parts, and nothing moves it yet",()=>{
  const s=initialState();
  assert.deepEqual([s.motion,s.departure,s.airframe,s.groundSpoilers],[initialMotion(),initialDeparture(),parkedAirframe(),0]);
  assert.notEqual(initialState().airframe.gear,s.airframe.gear,"each aircraft has its own");
  assert.deepEqual(read(s),s,"plain data");
  const used=withApuBleed();run(used,300);assert.deepEqual([used.motion,used.departure,used.airframe,used.groundSpoilers],[s.motion,s.departure,s.airframe,0]);
});
