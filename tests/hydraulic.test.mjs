// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {advance,needsTick,operateDoor} from "../src/sim.mjs";
import {restoreState} from "../src/state-save-logic.mjs";
import {NORMAL_PSI,yellowPumpRunning} from "../src/hydraulic-logic.mjs";
import {onGroundPower,press,run,withApuBleed,withBothEngines,withEngine2} from "./aircraft-kit.mjs";

const psi=s=>Object.values(s.hydraulics.psi).map(Math.round);
test("cold aircraft has no pressure; two running engines pressurise all three systems",()=>{
  assert.deepEqual(psi(onGroundPower()),[0,0,0]);
  const s=withBothEngines();assert.deepEqual(psi(s),[NORMAL_PSI,NORMAL_PSI,NORMAL_PSI]);assert.equal(s.hydraulics.ptuRunning,false);
});
test("the PTU rests during the first start and lifts green once only one system has pressure",()=>{
  const s=withEngine2();assert.equal(s.hydraulics.psi.yellow,NORMAL_PSI);
  assert.equal(s.hydraulics.ptuRunning,false,"inhibited: parking brake set, one ENG MASTER on");
  assert.equal(s.hydraulics.psi.green,0);
  press(s,"ParkBrk");run(s,10);assert.ok(s.hydraulics.psi.green>2500);
  press(s,"PTU2");run(s,30);assert.equal(s.hydraulics.psi.green,0);assert.equal(s.hydraulics.ptuRunning,false);
});
test("the PTU is settled, not flickering, once pressures are steady",()=>{
  const s=onGroundPower();press(s,"YellowElecPump");run(s,30);
  const pressures=psi(s);let changes=0,was=s.hydraulics.ptuRunning;
  for(let i=0;i<60;i++){run(s,1);if(s.hydraulics.ptuRunning!==was){changes++;was=s.hydraulics.ptuRunning;}}
  assert.equal(changes,0);assert.deepEqual(psi(s),pressures);
});
test("the PTU rests while nothing uses the pressure, and works again while flaps take it",()=>{
  const s=onGroundPower(),work=seconds=>{let on=0,longest=0,now=0;for(let t=0;t<seconds;t+=.25){advance(s,.25);now=s.hydraulics.ptuRunning?now+.25:0;if(now)on+=.25;longest=Math.max(longest,now);}return {on,longest};};
  press(s,"YellowElecPump");const start=work(30);assert.ok(start.longest>4&&start.longest<8&&start.on===start.longest,"once, until green has pressure");
  assert.ok(s.hydraulics.psi.green>2700);assert.equal(work(60).on,0);
  s.flapLever=2;const moving=work(20);assert.ok(moving.on>2&&moving.longest<2,"in short bursts");
  work(60);assert.equal(work(30).on,0);press(s,"YellowElecPump");work(30);assert.deepEqual(psi(s),[0,0,0]);
});
test("with the pump of one engine off, its system sinks until the PTU works, and only then does the PTU rest",()=>{
  for(const [button,own,other] of [["GreenEngPump2","green","yellow"],["YellowEngPump","yellow","green"]]){
    const s=withBothEngines(),h=s.hydraulics;press(s,button);let least=NORMAL_PSI,runs=0,was=false;
    for(let t=0;t<120;t+=.25){advance(s,.25);least=Math.min(least,h.psi[own]);if(h.ptuRunning&&!was)runs++;was=h.ptuRunning;assert.equal(h.psi[other],NORMAL_PSI);}
    assert.ok(least<=2500,own+" never sank: "+least);assert.equal(runs,1,own);assert.equal(h.ptuRunning,false);assert.ok(h.psi[own]>2700);
    const older=JSON.parse(JSON.stringify(s));delete older.hydraulics.ptuLifted; // saved before this was known: the PTU works once more
    for(const [saved,again] of [[s,0],[older,1]]){
      const {state,dropped}=restoreState(JSON.parse(JSON.stringify(saved)));assert.deepEqual(dropped,[]);let starts=0;was=false;
      for(let t=0;t<60;t+=.25){advance(state,.25);if(state.hydraulics.ptuRunning&&!was)starts++;was=state.hydraulics.ptuRunning;}
      assert.equal(starts,again);assert.ok(state.hydraulics.psi[own]>2700);
    }
    press(s,button);run(s,10);assert.equal(h.psi[own],NORMAL_PSI);press(s,button);run(s,3);assert.ok(h.psi[own]<2700,"after its own pump it sinks again");
  }
});
test("only what moves in a system takes its pressure",()=>{
  const s=onGroundPower(),h=s.hydraulics;press(s,"YellowElecPump");run(s,30);const green=h.psi.green;assert.ok(green>2700&&!h.ptuRunning);
  s.speedBrakeLever=1;for(let t=0;t<10;t+=.25){advance(s,.25);assert.equal(h.psi.green,green,"no panel of the speed brake uses green");assert.equal(h.ptuRunning,false);}
  assert.ok(s.spoilers[1]>0);s.groundSpoilers=1;advance(s,.25);assert.ok(h.psi.green<green,"the panels that stop the aircraft do");
});
test("the yellow electric pump needs AC and also serves the cargo doors by itself",()=>{
  const s=onGroundPower();press(s,"YellowElecPump");run(s,10);assert.equal(s.hydraulics.psi.yellow,NORMAL_PSI);
  press(s,"ExtPwrBtn");run(s,30);assert.equal(s.hydraulics.psi.yellow,0);
  const cargo=onGroundPower();operateDoor(cargo,"cargoFwd");assert.equal(yellowPumpRunning(cargo),true);
  run(cargo,40);assert.equal(cargo.doors.cargoFwd,1);assert.equal(yellowPumpRunning(cargo),false);
  assert.equal(cargo.hydraulics.ptuRunning,false,"no PTU noise while loading");
});
test("a pump that is switched off gives no pressure",()=>{
  const s=withBothEngines();press(s,"GreenEngPump2","PTU2","BlueElecPump");run(s,30);
  assert.deepEqual([s.hydraulics.psi.green,s.hydraulics.psi.blue],[0,0]);
  assert.equal(withApuBleed().hydraulics.psi.blue,0,"blue pump waits for an engine");
});
test("the simulator keeps running while only a hydraulic pressure still changes",()=>{
  const s=onGroundPower();run(s,95); // the standby instrument needs 90 seconds and is not the subject here
  assert.equal(needsTick(s),false);press(s,"YellowElecPump");advance(s,.25);assert.ok(needsTick(s));
  run(s,20);assert.equal(needsTick(s),false);press(s,"YellowElecPump");advance(s,.25);assert.ok(needsTick(s));
});
