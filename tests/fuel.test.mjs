// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {selectPosition} from "../src/sim.mjs";
import {TANK_CAPACITY_KG,addFuel,feedTank,pumpRunning,totalFuel} from "../src/fuel-logic.mjs";
import {onGroundPower,press,run,withBothEngines} from "./aircraft-kit.mjs";

const near=(a,b,e=.01)=>assert.ok(Math.abs(a-b)<e,a+" ≉ "+b);
test("what leaves the tanks is what the engines burned",()=>{
  const s=withBothEngines(),before=totalFuel(s),used=s.fuel.used[0]+s.fuel.used[1];run(s,600);
  near(before-totalFuel(s),s.fuel.used[0]+s.fuel.used[1]-used);
  near(before-totalFuel(s),2*290/6,.5);
});
test("cross-feed lets one wing feed both engines",()=>{
  const s=withBothEngines();press(s,"RFuelTank1Btn","FuelXFeedBtn");
  assert.deepEqual([feedTank(s,0),feedTank(s,1)],[2,2]);
  const left=s.fuel.kg[0];run(s,60);assert.equal(s.fuel.kg[0],left);
  press(s,"FuelXFeedBtn");assert.equal(feedTank(s,0),0);
});
test("the centre tank empties first and its pumps stop with slats out, unless in MAN",()=>{
  const s=withBothEngines();s.fuel.kg[1]=1000;press(s,"CFuelTank1Btn","CFuelTank2Btn");
  assert.deepEqual([feedTank(s,0),feedTank(s,1)],[1,1]);
  selectPosition(s,"FlapsLever",1);run(s,40);assert.equal(pumpRunning(s,2),false);assert.equal(feedTank(s,0),0);
  press(s,"FuelModeBtn");assert.equal(pumpRunning(s,2),true);
});
test("an empty wing stops its engine with a sentence, never below zero",()=>{
  const s=withBothEngines();s.fuel.kg[0]=1;
  const told=run(s,60);assert.ok(told.some(m=>/引擎 1.*沒有燃油/.test(m)));
  assert.equal(s.fuel.kg[0],0);assert.equal(s.engines[0].fault,"NO_FUEL");assert.equal(s.engines[1].phase,"idle");
});
test("refuelling levels the wings and stops at the type certificate limits",()=>{
  const s=onGroundPower();s.fuel.kg=[1000,0,3000];
  near(addFuel(s,3000),3000);near(s.fuel.kg[0],s.fuel.kg[2]);
  addFuel(s,1e6);s.fuel.kg.forEach((kg,i)=>near(kg,TANK_CAPACITY_KG[i]));assert.ok(addFuel(s,100)<1e-6);
});
