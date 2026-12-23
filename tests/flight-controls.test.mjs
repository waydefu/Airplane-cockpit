// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {initialState,operate,operateDoor,selectPosition} from "../src/sim.mjs";
import {FLIGHT_CONTROL_PAGE} from "../src/displays-sd-aircraft-logic.mjs";
import {ewdModel} from "../src/displays-ewd-logic.mjs";
import {writePartPose,partOfObject} from "../src/aircraft-parts.mjs";
import {FLAP_DEGREES,FLAP_POSITIONS,SLAT_DEGREES,SPOILERS,advanceFlightControls,flapsMoving,settleSurfaces,slatsMoving,spoilersOut} from "../src/flight-controls-logic.mjs";
import {onGroundPower,press,run,withBothEngines} from "./aircraft-kit.mjs";

test("the lever is not the surface: without hydraulics nothing moves",()=>{
  const s=onGroundPower();assert.match(selectPosition(s,"FlapsLever",4),/液壓不足/);run(s,60);
  assert.deepEqual([s.flapLever,s.slats,s.flaps],[4,0,0]);assert.equal(flapsMoving(s)||slatsMoving(s),false);
});
test("every lever position is reached exactly, up and down",()=>{
  const s=withBothEngines();
  for(const position of [1,2,3,4,2,0]){
    selectPosition(s,"FlapsLever",position);run(s,60);
    assert.deepEqual([s.slats,s.flaps],[SLAT_DEGREES[position],FLAP_DEGREES[position]],FLAP_POSITIONS[position]);
  }
});
test("full travel takes about half a minute and stops where it is when pressure is lost",()=>{
  const s=withBothEngines();selectPosition(s,"FlapsLever",4);let seconds=0;
  while(slatsMoving(s)||flapsMoving(s)){run(s,.25);seconds+=.25;}
  assert.ok(seconds>25&&seconds<45,seconds+" s");
  selectPosition(s,"FlapsLever",0);run(s,5);press(s,"Lcutoff","Rcutoff");run(s,60);
  const stopped=s.flaps;assert.ok(stopped>0&&stopped<40);run(s,60);assert.equal(s.flaps,stopped);
  assert.match(operate(s,"FlapsLever"),/液壓不足/);
});
test("the yellow electric pump alone moves the flaps, but a cargo door does not wake them",()=>{
  const s=onGroundPower();press(s,"PTU2","YellowElecPump");run(s,10);selectPosition(s,"FlapsLever",2);run(s,60);
  assert.deepEqual([s.slats,s.flaps],[0,15],"slats need blue or green");
  const cargo=onGroundPower();selectPosition(cargo,"FlapsLever",4);operateDoor(cargo,"cargoAft");run(cargo,15);assert.equal(cargo.flaps,0);
});
test("spoilers and droop follow pressure",()=>{
  const cold=onGroundPower();selectPosition(cold,"SpdBrk",2);run(cold,5);
  assert.deepEqual([cold.speedBrakeLever,cold.aileronDroop,cold.elevatorDroop],[1,1,1]);assert.deepEqual(cold.spoilers,[0,0,0,0,0]);
  const s=withBothEngines();assert.deepEqual([s.aileronDroop,s.elevatorDroop],[0,0]);
  selectPosition(s,"SpdBrk",1);run(s,3);assert.deepEqual(s.spoilers,[0,10,20,20,0]);
  press(s,"Lcutoff","Rcutoff");run(s,120);assert.deepEqual([s.aileronDroop,s.elevatorDroop],[1,1]);
});
test("each spoiler panel needs pressure in its own system",()=>{
  // Panels 1 to 5 from the fuselage outwards; green only moves panels that the speed brake leaves alone.
  for(const [systems,raised] of [[["green"],[0,0,0,0,0]],[["yellow"],[0,20,0,40,0]],[["blue"],[0,0,40,0,0]],[["yellow","blue"],[0,20,40,40,0]],[["green","blue"],[0,0,40,0,0]]]){
    const s=initialState();s.batteries=[true,true];for(const colour of systems)s.hydraulics.psi[colour]=3000;
    s.speedBrakeLever=1;for(let i=0;i<20;i++)advanceFlightControls(s,.25);
    assert.deepEqual(s.spoilers,raised,systems.join("+"));
    const m=Object.fromEntries(FLIGHT_CONTROL_PAGE.fields.map(([name,read])=>[name,read(s)]));
    assert.deepEqual(raised.map((_,i)=>m["spoilerUp"+i]),raised.map(d=>d>0));
    assert.deepEqual(raised.map((_,i)=>m["spoilerPowered"+i]),SPOILERS.map(p=>systems.includes(p.system)));
    assert.deepEqual(raised.map((_,i)=>writePartPose(partOfObject("SpoilerL"+(i+1)),s,{},{}).angle),raised);
  }
});
test("the ground spoilers are only asked for: pressure and direct current raise them, the lever keeps its own say",()=>{
  const s=withBothEngines();s.groundSpoilers=1;let seconds=0;
  while(spoilersOut(s)<1){advanceFlightControls(s,.25);seconds+=.25;assert.ok(seconds<3);}
  assert.equal(seconds,1.5);assert.deepEqual(s.spoilers,[50,50,50,50,50]);
  assert.equal(ewdModel(s).speedBrake,false,"SPEED BRK is about the lever");
  selectPosition(s,"SpdBrk",1);run(s,3);assert.deepEqual(s.spoilers,[50,50,50,50,50]);assert.ok(ewdModel(s).memo.includes("SPEED BRK"));
  s.groundSpoilers=0;run(s,3);assert.deepEqual(s.spoilers,[0,10,20,20,0]);
  const cold=initialState();cold.groundSpoilers=1;run(cold,5);assert.equal(spoilersOut(cold),0,"no pressure");
  cold.hydraulics.psi={green:3000,yellow:3000,blue:3000};advanceFlightControls(cold,5);assert.equal(spoilersOut(cold),0,"no current for the computers");
  cold.batteries=[true,true];advanceFlightControls(cold,5);assert.equal(spoilersOut(cold),1);
  selectPosition(cold,"FlapsLever",1);settleSurfaces(cold);assert.deepEqual([cold.spoilers,cold.groundSpoilers,cold.flaps,cold.slats],[[0,0,0,0,0],0,10,18]);
});
test("lever positions select these angles",()=>{
  assert.deepEqual([SLAT_DEGREES,FLAP_DEGREES],[[0,18,22,22,27],[0,10,15,20,40]]);
});
