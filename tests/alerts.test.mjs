// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {ALERTS,alertsOf,newAlerts} from "../src/alerts-logic.mjs";
import {FUEL_CONTROLS,PUMP_BUTTONS} from "../src/controls-fuel.mjs";
import {hasAc} from "../src/electrical-logic.mjs";
import {startDeparture,startTakeoff,rejectTakeoff,returnToStand,toggleTow} from "../src/departure-logic.mjs";
import {initialState,operate} from "../src/sim.mjs";
import {nextStep} from "../src/guide.mjs";
import {follow,onGroundPower,press,run,withApuBleed,withBothEngines} from "./aircraft-kit.mjs";
import {atStage,lineUp,readyToLeave,rolling,stepsOf,until} from "./motion-kit.mjs";
import {skip} from "../src/clock-logic.mjs";

const pass=(flight,seconds,each)=>skip(flight.clock,seconds,stepsOf(flight,each));
/** Every id that was there at some moment. */
const collect=()=>{const seen=new Set();return {seen,look:s=>alertsOf(s).forEach(id=>seen.add(id))};};

test("each alert has a sentence, and only a new one is news",()=>{
  for(const [id,text] of Object.entries(ALERTS)){assert.match(id,/^\w+$/);assert.match(text,/[\u4e00-\u9fff]/);}
  assert.deepEqual(newAlerts([],["a","b"]),["a","b"]);assert.deepEqual(newAlerts(["a"],["a","b"]),["b"]);assert.deepEqual(newAlerts(["a"],["a"]),[]);
  assert.deepEqual(newAlerts(["a","b"],[]),[]);
});
test("the sentences name the engine and the side that are meant",()=>{
  for(const [i,wing] of ["左翼","右翼"].entries()){
    const n=i+1+" 號引擎";
    assert.equal(ALERTS["engine"+(i+1)+"Fault"],n+"沒有啟動成功，或已自動停止");
    assert.equal(ALERTS["engine"+(i+1)+"Stopped"],"飛機移動中，"+n+"停了");
    assert.equal(ALERTS["pumpFault"+(i+1)],wing+"燃油泵沒有壓力（FAULT）");
    assert.equal(ALERTS["pumpsOff"+(i+1)],n+"運轉中，但"+wing+"的燃油泵都關著");
    const s=initialState();s.engines[i].fault="NO_AIR";assert.deepEqual(alertsOf(s),["engine"+(i+1)+"Fault"]);
  }
});
test("a cold aircraft and the normal way from the stand into the climb raise none",()=>{
  assert.deepEqual(alertsOf(initialState()),[]);
  const {seen,look}=collect(),guided=initialState();let steps=0;
  for(let step;(step=nextStep(guided))&&steps<400;steps++){if(!step.waiting)follow(guided,step);look(guided);for(let i=0;i<4;i++){run(guided,.25);look(guided);}}
  assert.ok(steps>20&&steps<400);assert.equal(guided.engines[0].phase,"idle");
  const flight=readyToLeave();
  // The shortcut to this state leaves the pumps off, which is an alert of its own.
  press(flight.s,...PUMP_BUTTONS);look(flight.s);
  startDeparture(flight.s);until(flight,atStage("lineUp"),1800,look);startTakeoff(flight.s);until(flight,atStage("over"),400,look);
  assert.deepEqual([...seen],[]);
});
test("a start without air is a fault until the master is off",()=>{
  const s=onGroundPower();press(s,"eng_mode","Rcutoff");assert.deepEqual(alertsOf(s),[]);
  run(s,15);assert.deepEqual(alertsOf(s),["engine2Fault"]);
  operate(s,"Rcutoff");assert.deepEqual(alertsOf(s),[]);
});
test("the pumps: FAULT as on their lamps, and a running engine without any",()=>{
  const s=withBothEngines();assert.deepEqual(alertsOf(s),["pumpsOff1","pumpsOff2"]);
  press(s,"LFuelTank2Btn");assert.deepEqual(alertsOf(s),["pumpsOff2"]);
  press(s,"RFuelTank1Btn");assert.deepEqual(alertsOf(s),[]);
  const lamp=side=>[0,1].some(n=>{const id=PUMP_BUTTONS[side*4+n];return FUEL_CONTROLS.find(c=>c.id===id).lamps[id+"1F"](s);});
  for(const kg of [[0,0,3000],[3000,0,0],[0,0,0],[9,0,9]])for(const pump of ["",...PUMP_BUTTONS]){
    s.fuel.kg=kg;if(pump)operate(s,pump);
    for(const side of [0,1])assert.equal(alertsOf(s).includes("pumpFault"+(side+1)),lamp(side),kg+" "+pump);
  }
});
test("an APU that loses its power, not one that is switched off",()=>{
  const off=withApuBleed();operate(off,"APUMasterBtn");run(off,2);assert.ok(off.apuN>0);assert.deepEqual(alertsOf(off),[]);
  const s=withApuBleed();press(s,"APUGenBtn","ExtPwrBtn","BatteryBtn1");assert.deepEqual(alertsOf(s),[]);
  operate(s,"BatteryBtn2");assert.ok(!s.apuAvailable);assert.deepEqual(alertsOf(s),["apuLost"]);
});
test("no alternating current although an engine runs",()=>{
  const s=withBothEngines();press(s,...PUMP_BUTTONS);assert.deepEqual(alertsOf(s),[]);
  press(s,"Gen1Btn");assert.deepEqual([s.generators[0],alertsOf(s)],[false,[]],"the other one is enough");
  press(s,"Gen2Btn");assert.ok(!hasAc(s));assert.deepEqual(alertsOf(s),["acLost"]);
});
test("an engine that stops on the way, and an aircraft that halts",()=>{
  const flight=readyToLeave(),{s}=flight;press(s,...PUMP_BUTTONS);startDeparture(s);until(flight,atStage("towing"),900);pass(flight,20);
  toggleTow(s);pass(flight,1);assert.deepEqual(alertsOf(s),["halted"]);toggleTow(s);pass(flight,5);assert.deepEqual(alertsOf(s),[]);
  operate(s,"Lcutoff");assert.deepEqual(alertsOf(s),["engine1Stopped"]);
  returnToStand(s);assert.deepEqual(alertsOf(s),[],"it may run down on the stand");
  const roll=rolling(64000);press(roll.s,...PUMP_BUTTONS);pass(roll,10);assert.deepEqual(alertsOf(roll.s),[]);
  operate(roll.s,"Rcutoff");pass(roll,200);assert.equal(roll.s.motion.phase,"stopped");assert.deepEqual(alertsOf(roll.s),["rejected"]);
});
test("a rejected take-off",()=>{
  const flight=lineUp(),{s}=flight;press(s,...PUMP_BUTTONS);startTakeoff(s);until(flight,atStage("takeoff"),60);pass(flight,10);
  assert.deepEqual(alertsOf(s),[]);rejectTakeoff(s);assert.deepEqual(alertsOf(s),["rejected"]);
  until(flight,atStage("over"),90);assert.deepEqual(alertsOf(s),["rejected"]);returnToStand(s);assert.deepEqual(alertsOf(s),[]);
});
