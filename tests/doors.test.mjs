// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {initialState,operateDoor,requestService} from "../src/sim.mjs";
import {DOOR_IDS,doorsClosed} from "../src/doors-logic.mjs";
import {onGroundPower,press,run,withApuBleed,withEngine2} from "./aircraft-kit.mjs";

test("every door opens and closes again",()=>{
  const s=onGroundPower();
  for(const id of DOOR_IDS){assert.match(operateDoor(s,id),/開啟中/);}
  run(s,60);assert.ok(DOOR_IDS.every(id=>s.doors[id]===1));
  for(const id of DOOR_IDS){assert.match(operateDoor(s,id),/關閉中/);}
  run(s,60);assert.ok(doorsClosed(s));
});
test("cabin doors work by hand, cargo doors need the yellow pump",()=>{
  const s=initialState();operateDoor(s,"L1");run(s,6);assert.equal(s.doors.L1,1);
  assert.match(operateDoor(s,"cargoFwd"),/需要交流電/);assert.equal(s.doorTargets.cargoFwd,0);
});
test("a cargo door stops without electricity and goes on when it returns",()=>{
  const s=onGroundPower();operateDoor(s,"cargoAft");run(s,12);press(s,"ExtPwrBtn");run(s,30);
  const half=s.doors.cargoAft;assert.ok(half>0&&half<1);run(s,30);assert.equal(s.doors.cargoAft,half);
  press(s,"ExtPwrBtn");run(s,40);assert.equal(s.doors.cargoAft,1);
});
test("a moving door turns back; no door opens beside a turning engine",()=>{
  const s=onGroundPower();operateDoor(s,"R4");run(s,2);operateDoor(s,"R4");run(s,3);assert.equal(s.doors.R4,0);
  const e=withEngine2();assert.match(operateDoor(e,"L1"),/引擎運轉中/);assert.equal(e.doorTargets.L1,0);
});
test("a door with a vehicle at it cannot be moved by hand",()=>{
  const s=onGroundPower();requestService(s,"loadForward");run(s,150);assert.equal(s.ground.services.loadForward.phase,"active");
  assert.match(operateDoor(s,"cargoFwd"),/前貨艙裝載機還靠著前貨艙門，請先請它離開/);assert.equal(s.doorTargets.cargoFwd,1);
  requestService(s,"loadForward");run(s,2);assert.match(operateDoor(s,"cargoFwd"),/正要離開/);
  run(s,115);assert.equal(s.ground.services.loadForward,undefined);assert.equal(s.doors.cargoFwd,0);assert.match(operateDoor(s,"cargoFwd"),/開啟中/);
});
test("the ground crew opens no door while an engine turns either",()=>{
  const s=withEngine2();for(const id of ["stairs","catering","loadForward","loadAft"]){assert.match(requestService(s,id),/引擎運轉中/,id);assert.equal(s.ground.services[id],undefined);}
  const late=withApuBleed();requestService(late,"stairs");run(late,3);press(late,"eng_mode","Rcutoff");run(late,40);
  assert.equal(late.doorTargets.L1,0,"on its way when the engine began to turn");
});
