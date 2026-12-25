// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {TIMES,alignSeconds,illustrative} from "../src/timing-logic.mjs";
import {runwayCentre} from "./timing-kit.mjs";

// Every row of the research table (value, certainty, unit, source), written out a second time so that a slip shows.
const EXPECTED={
  alignAtEquator:[300,"低","s","F3"],alignFormulaMaxLatitude:[60,"低","°","F3"],alignHighLatitude:[600,"低","s","F3"],alignPolarMinLatitude:[73,"低","°","F3"],alignPolar:[1020,"低","s","F3"],
  attitudeValid:[30,"示意","s","UNOFFICIAL"],airDataValid:[3,"低","s","SIM"],headingValid:[300,"示意","s","UNOFFICIAL"],onBatDelay:[2,"示意","s","UNOFFICIAL"],onBatLamp:[5,"低","s","F1"],fastAlign:[30,"示意","s","UNOFFICIAL"],fastAlignWindow:[5,"低","s","F3"],
  displayTest:[15,"低","s","F3"],displayTestLongest:[40,"中","s","R6"],displayOffKeeps:[10,"低","s","SIM"],warningComputerTest:[50,"低","s","F2"],mcduTest:[45,"示意","s","UNOFFICIAL"],
  guidanceComputerTest:[120,"示意","s","UNOFFICIAL"],fcuTest:[10,"示意","s","UNOFFICIAL"],standbyTest:[90,"低","s","F3"],apuPageHold:[10,"高","s","F2"],
  apuSelfTest:[3,"低","s","F1"],apuFlapOpen:[20,"示意","s","UNOFFICIAL"],apuStarterToIgnition:[1.5,"中","s","R2"],apuStartToAvail:[46,"中","s","R2"],apuCooldown:[120,"低","s","F3"],
  apuSpoolDown:[50,"低–中","s","R2"],apuFlapCloseN:[7,"低","% N","F1"],apuFlapClose:[20,"低","s","STUDY"],
  engineStart:[53.5,"高","s","R7"],engineFuelOnAt:[11.75,"低","s","F1"],engineIgnitionN2Min:[16,"低","% N2","F1"],engineIgnitionN2Max:[20,"低","% N2","F1"],engineLightOffAt:[16.25,"低","s","F1"],
  starterCutoutN2:[63,"中","% N2","R9"],starterCutoutAt:[47,"中","s","R9"],ignitionOffN2:[55,"低–中","% N2","R8"],ignitionOffAt:[40,"低–中","s","R8"],coldMotoring:[0,"低","s","R8"],
  engineWarmUp:[300,"中","s","R8"],engineWarmUpWarm:[180,"中","s","R8"],engineCoolDown:[180,"中","s","R8"],engineSpinDown:[40.5,"示意","s","OWN"],engineStopped:[47,"示意","s","OWN"],
  engineNoAirAbort:[10,"示意","s","OWN"],egtCoolingTau:[90,"示意","s","OWN"],oilWarmingTau:[150,"示意","s","OWN"],
  ductPressure:[1,"低","s","F1"],apuBleedValve:[1,"低","s","F1"],crossBleedValve:[5,"低","s","F1"],packReopen:[60,"低","s","R10"],hydraulicPressureUp:[6,"低","s","F1"],ptuAfterCargoDoor:[40,"低–中","s","R2"],
  slatsToOne:[13.3,"低","s","F1"],slatsToFull:[20,"低","s","F1"],flapsToFull:[34,"示意","s","F1"],spoilerTravel:[1.4,"低","s","F1"],surfaceDroop:[20,"示意","s","OWN"],surfaceRecover:[3,"示意","s","OWN"],
  doorTravel:[5,"示意","s","OWN"],cargoDoorTravel:[20,"示意","s","OWN"],gearExtend:[16,"高","s","R11"],gearRetract:[10,"低","s","SIM"],
  powerArrive:[49,"中","s","R12"],powerWork:[1,"中","s","R12"],powerLeave:[50,"中","s","R12"],stairsArrive:[120,"高","s","A4"],stairsLeave:[90,"高","s","A4"],boardingRate:[12,"高","人/分/門","A4"],
  deboardingBridgeRate:[20,"高","人/分","A4"],deboardingStairsRate:[18,"高","人/分","A4"],lastSeatingAndCount:[120,"高","s","A4"],cargoArrive:[120,"高","s","A4"],cargoContainer:[90,"高","s","A4"],bulkLoadRate:[120,"高","kg/分","A4"],
  cargoForwardContainers:[3,"高","個","A4"],cargoAftContainers:[4,"高","個","A4"],cargoLeave:[90,"高","s","A4"],fuelArrive:[150,"高","s","A4"],fuelRate:[1250,"高","L/分","A4"],fuelWork:[300,"高","s","A4"],
  fuelLeave:[150,"高","s","A4"],cateringArrive:[120,"高","s","A4"],cateringTrolley:[72,"高","s","A4"],cateringTrolleysFront:[4,"高","台","A4"],cateringTrolleysAft:[7,"高","台","A4"],
  cateringDoorMove:[120,"高","s","A4"],cateringLeave:[90,"高","s","A4"],clearanceArrive:[14,"示意","s","OWN"],clearanceWork:[5,"示意","s","OWN"],clearanceLeave:[1,"示意","s","OWN"],
  towArrive:[31,"中","s","R12"],towPrepare:[103,"中","s","R12"],pushback:[89,"中","s","R12"],towDisconnect:[83,"中","s","R12"],turnaroundFull:[2640,"高","s","A4"],turnaroundOutstation:[1320,"高","s","A4"]
};
const CURVES={apuStartN:["中","[s, % N]","R2"],apuStopN:["低–中","[s, % N]","R2"]};
const certaintyOf=key=>(key in CURVES?CURVES[key][0]:EXPECTED[key][1]);
const ILLUSTRATIVE=["低–中","低","示意"];

test("the table holds exactly the researched numbers with certainty, unit and source",()=>{
  const row=({value,certainty,unit,source})=>[value,certainty,unit,source];
  assert.deepEqual(Object.keys(TIMES).sort(),[...Object.keys(EXPECTED),...Object.keys(CURVES)].sort());
  for(const [key,expected] of Object.entries(EXPECTED))assert.deepEqual(row(TIMES[key]),expected,key);
  for(const [key,expected] of Object.entries(CURVES))assert.deepEqual(row(TIMES[key]).slice(1),expected,key);
});
test("the APU speed curves are the researched points",()=>{
  const text=key=>TIMES[key].value.map(p=>p.join(":")).join(" ");
  assert.equal(text("apuStartN"),"0:0 2:11 5:20 10:29 15:36 20:45 25:56 30:67 35:77 40:88 43:96 45:100");
  assert.equal(text("apuStopN"),"0:100 1:78 2:61 3:48 5:32 7:23 10:17 15:11 20:8 30:4 40:2 49:0");
});
test("every entry has a value, a unit, a source and a certainty, and cannot be changed",()=>{
  assert.ok(Object.isFrozen(TIMES));
  for(const [key,entry] of Object.entries(TIMES)){
    assert.ok(Object.isFrozen(entry),key);
    assert.ok(Array.isArray(entry.value)?entry.value.every(Object.isFrozen):Number.isFinite(entry.value),key);
    assert.ok(entry.unit,key);
    assert.match(entry.certainty,/^(高|中|低–中|低|示意)$/,key);
    assert.match(entry.source,/^(R2|R6|R7|R8|R9|R10|R11|R12|F[123]|A4|OWN|STUDY|SIM|UNOFFICIAL)$/,key);
    if(entry.certainty==="示意")assert.ok(["OWN","F1","UNOFFICIAL"].includes(entry.source),key);
    if(entry.source==="UNOFFICIAL")assert.equal(entry.certainty,"示意",key);
  }
});
test("every certainty below 中 counts as illustrative",()=>{
  const one={apuStartToAvail:"中",gearExtend:"高",apuSpoolDown:"低–中",airDataValid:"低",doorTravel:"示意"};
  for(const [key,certainty] of Object.entries(one)){
    assert.equal(TIMES[key].certainty,certainty,key);
    assert.equal(illustrative(key),ILLUSTRATIVE.includes(certainty),key);
  }
  for(const key of Object.keys(TIMES))assert.equal(illustrative(key),ILLUSTRATIVE.includes(certaintyOf(key)),key);
});
test("the reference list explains every source and names exactly the illustrative entries",()=>{
  const all=fs.readFileSync(new URL("../docs/REFERENCES.zh-TW.md",import.meta.url),"utf8");
  for(const [key,entry] of Object.entries(TIMES))assert.ok(all.includes("| "+entry.source+" |"),"source "+entry.source+" of "+key);
  const list=all.split("### 只能當示意的項目")[1].split("\n### ")[0];
  assert.deepEqual([...list.matchAll(/`(\w+)`/g)].map(m=>m[1]).sort(),Object.keys(TIMES).filter(k=>ILLUSTRATIVE.includes(certaintyOf(k))).sort());
});
test("figures that follow from the table agree with the research notes",()=>{
  const v=key=>TIMES[key].value;
  assert.equal(v("apuFlapOpen")+v("apuStartToAvail"),66);
  assert.equal(v("cargoForwardContainers")*v("cargoContainer"),270);
  assert.equal(v("cargoAftContainers")*v("cargoContainer"),360);
  assert.equal(v("cateringTrolleysFront")*v("cateringTrolley"),288);
  assert.equal(v("cateringTrolleysAft")*v("cateringTrolley"),504);
  assert.equal(20000/v("fuelRate"),16,"20,000 l in 16 minutes");
  assert.ok(Math.abs(5000/.8/v("fuelRate")*60-v("fuelWork"))<1);
  assert.equal(v("turnaroundFull")/60,44);assert.equal(v("turnaroundOutstation")/60,22);
});
test("alignment time by latitude",()=>{
  assert.equal(alignSeconds(0),300);
  assert.equal(alignSeconds(runwayCentre.lat),331,"Songshan, 5 min 31 s");
  assert.equal(alignSeconds(-runwayCentre.lat),331);
  assert.equal(alignSeconds(60),600);assert.equal(alignSeconds(60.01),600);assert.equal(alignSeconds(73),600);
  assert.equal(alignSeconds(73.01),1020);assert.equal(alignSeconds(90),1020);
});
