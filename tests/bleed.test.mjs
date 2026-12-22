// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {operate,selectPosition} from "../src/sim.mjs";
import {crossBleedOpen,packFlowing} from "../src/bleed-logic.mjs";
import {onGroundPower,press,run,withApuBleed,withBothEngines} from "./aircraft-kit.mjs";

const psi=s=>s.bleedPsi.map(Math.round);
test("the APU feeds both sides while the cross-bleed valve is in AUTO, and only the left one when it is shut",()=>{
  const s=withApuBleed();assert.equal(crossBleedOpen(s),true);assert.deepEqual(psi(s),[40,40]);
  selectPosition(s,"XbleedKnb",0);run(s,3);assert.deepEqual(psi(s),[40,0]);
  press(s,"APUBleedBtn");run(s,3);assert.deepEqual(psi(s),[0,0]);
});
test("running engines supply their own side",()=>{
  const s=withBothEngines();assert.equal(crossBleedOpen(s),false);assert.deepEqual(psi(s),[40,40]);
  press(s,"Eng1BleedBtn");run(s,3);assert.deepEqual(psi(s),[0,40]);
  selectPosition(s,"XbleedKnb",2);run(s,3);assert.deepEqual(psi(s),[40,40]);
});
test("packs need air and rest during an engine start",()=>{
  const s=withApuBleed();assert.equal(packFlowing(s,0),true);
  press(s,"eng_mode");assert.equal(packFlowing(s,0),true);
  press(s,"Rcutoff");run(s,2);assert.equal(packFlowing(s,0)||packFlowing(s,1),false);
  run(s,60);assert.equal(packFlowing(s,0),true);
  press(s,"ACPack1Btn");assert.equal(packFlowing(s,0),false);
  assert.match(operate(onGroundPower(),"ACPack1Btn"),/OFF/);
});
