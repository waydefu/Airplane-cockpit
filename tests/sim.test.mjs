// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CONTROL_LABELS,initialState,hasDc,hasAc,operate,advance,adjustFcu,readouts,effectiveLighting,apuSpoolingDown} from "../src/sim.mjs";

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
  assert.equal(advance(s,7),false);
  assert.equal(s.apuAvailable,false);
  assert.equal(advance(s,1),true);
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
  advance(s,8);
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
test("unimplemented controls never claim real autopilot or engine action",()=>{
  const s=initialState();
  assert.match(operate(s,"ap1"),/尚未實作/);
  assert.match(operate(s,"Lcutoff"),/尚未實作/);
  assert.equal(s.apuAvailable,false);
});
test("ADIRS selectors are mechanical, but navigation needs power",()=>{
  const s=initialState();
  assert.match(operate(s,"IR1ModeKnb"),/無 AC 電源/);
  assert.equal(s.ir[0],true);assert.equal(readouts(s).ir,"OFF");
  operate(s,"ExtPwrBtn");assert.match(readouts(s).ir,/1\/3 NAV/);
  operate(s,"IR1ModeKnb");assert.equal(s.ir[0],false);
});

test("loss of DC aborts pending APU startup",()=>{
 const s=initialState();operate(s,"BatteryBtn1");operate(s,"APUMasterBtn");operate(s,"APUStartBtn");advance(s,4);operate(s,"BatteryBtn1");assert.equal(s.apuStarting,false);assert.equal(s.apuSeconds,0);operate(s,"BatteryBtn1");advance(s,8);assert.equal(s.apuAvailable,false);
});
test("loss of AC clears FD and stops navigation, but leaves the selectors where they are",()=>{
 const s=initialState();assert.match(operate(s,"fd1"),/供電/);operate(s,"ExtPwrBtn");operate(s,"fd1");operate(s,"IR1ModeKnb");operate(s,"ExtPwrBtn");assert.deepEqual(s.fd,[false,false]);assert.deepEqual(s.ir,[true,false,false]);assert.equal(readouts(s).ir,"OFF");
});
test("FCU rejects nonfinite or fractional inputs and wraps arbitrary integer headings",()=>{
 const s=initialState();operate(s,"ExtPwrBtn");for(const x of [NaN,Infinity,0.5,"5"])assert.match(adjustFcu(s,"heading",x),/無效/);adjustFcu(s,"heading",-7201);assert.equal(s.heading,359);
});
test("APU spools down after shutdown and cannot restart until it has slowed",()=>{
 const s=initialState();operate(s,"ExtPwrBtn");operate(s,"APUMasterBtn");operate(s,"APUStartBtn");advance(s,8);assert.equal(s.apuN,100);
 operate(s,"APUMasterBtn");assert.equal(apuSpoolingDown(s),true);assert.match(readouts(s).apu,/^STOPPING 100%/);
 operate(s,"APUMasterBtn");assert.match(operate(s,"APUStartBtn"),/停轉/);assert.equal(s.apuStarting,false);
 assert.equal(advance(s,15),false);assert.equal(advance(s,2),true);assert.equal(s.apuN,0);assert.equal(readouts(s).apu,"MASTER ON");
 operate(s,"APUStartBtn");assert.equal(s.apuStarting,true);
});
test("running APU shuts down when all DC is lost",()=>{
 const s=initialState();operate(s,"BatteryBtn1");operate(s,"APUMasterBtn");operate(s,"APUStartBtn");advance(s,8);
 operate(s,"BatteryBtn1");assert.equal(s.apuAvailable,true,"generator still supplies DC");
 assert.match(operate(s,"APUGenBtn"),/失去 DC/);assert.equal(s.apuAvailable,false);assert.equal(hasDc(s),false);
});
test("interior lights keep their knob position but need power to shine",()=>{
 const s=initialState();assert.match(operate(s,"DomeLtSwtch"),/DIM.*無電源/);assert.equal(effectiveLighting(s).dome,0);
 operate(s,"BatteryBtn1");assert.equal(effectiveLighting(s).dome,.5);assert.equal(effectiveLighting(s).panel,0);
 operate(s,"ExtPwrBtn");assert.equal(effectiveLighting(s).panel,.6);
 assert.match(operate(s,"flood_lt_main"),/20%/);assert.match(operate(s,"flood_lt_main",-1),/ 0%/);assert.match(operate(s,"flood_lt_main",-1),/100%/);
});
test("annunciator switch cycles BRT, TEST, DIM and is OFF without power",()=>{
 const s=initialState();assert.equal(effectiveLighting(s).annunciator,"OFF");operate(s,"BatteryBtn1");
 assert.equal(effectiveLighting(s).annunciator,"BRT");operate(s,"AnnunciatorLtSwtch");assert.equal(effectiveLighting(s).annunciator,"TEST");
 operate(s,"AnnunciatorLtSwtch");assert.equal(readouts(s).annunciator,"DIM");
});
test("every labelled control is handled by the simulation",()=>{
 for(const id of Object.keys(CONTROL_LABELS))assert.doesNotMatch(operate(initialState(),id),/尚未接入/);
});
