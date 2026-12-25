// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {initialState,operate,advance,selectPosition,requestService} from "../src/sim.mjs";
import {IDLE_N1,IDLE_N2,LIGHT_OFF_N2,advanceEngine,engineRunning,engineStarting,engineTurning,toggleEngineMaster,toggleManualStart} from "../src/engine-logic.mjs";
import {busSources,hasAc} from "../src/electrical-logic.mjs";
import {newApu} from "../src/apu-cycle-logic.mjs";
import {giveApu,onGroundPower,press,run,withApuBleed,withBothEngines,withEngine2} from "./aircraft-kit.mjs";

test("automatic start goes through starter, light-off and idle in about a minute",()=>{
  const s=withApuBleed();press(s,"eng_mode");
  assert.match(operate(s,"Rcutoff"),/開始自動啟動/);
  const e=s.engines[1],seen=[];let seconds=0,peakEgt=0,fuelAt=0,starterOff=0;
  while(!engineRunning(s,1)&&seconds<120){
    advance(s,.25);seconds+=.25;
    if(seen.at(-1)!==e.phase)seen.push(e.phase);
    if(!fuelAt&&e.ff>0)fuelAt=e.n2;
    if(!starterOff&&!e.startValve)starterOff=e.n2;
    peakEgt=Math.max(peakEgt,e.egt);
  }
  assert.deepEqual(seen,["motoring","lit","idle"]);
  assert.ok(seconds>45&&seconds<65,"took "+seconds+" s");
  assert.ok(fuelAt>=20&&fuelAt<LIGHT_OFF_N2,"fuel before light-off, at "+fuelAt);
  assert.ok(starterOff>=50&&starterOff<51,"starter off at "+starterOff);
  assert.ok(peakEgt>600&&peakEgt<750,"start peak "+peakEgt);
  assert.deepEqual([e.n1,e.n2,e.startValve,e.igniter,e.fault],[IDLE_N1,IDLE_N2,false,"",""]);
  assert.equal(engineTurning(s,0),false,"the other engine stays off");
});
test("the igniters take turns",()=>{
  const s=withEngine2(),e=s.engines[1],used=[];
  for(let i=0;i<2;i++){
    press(s,"Rcutoff");run(s,60);press(s,"Rcutoff");
    while(!e.igniter)advance(s,.25);
    used.push(e.igniter);run(s,60);
  }
  assert.deepEqual(used,["B","A"]);
});
test("both engines supply the aircraft without ground power and APU",()=>{
  const s=withBothEngines();
  assert.deepEqual(busSources(s),{ac1:"GEN1",ac2:"GEN2"});
  press(s,"Gen1Btn");assert.deepEqual(busSources(s),{ac1:"GEN2",ac2:"GEN2"});
  press(s,"BusTieBtn");assert.deepEqual(busSources(s),{ac1:"",ac2:"GEN2"});
  press(s,"Rcutoff");run(s,5);assert.equal(hasAc(s),false);
  assert.equal(engineRunning(s,0),true,"a running engine does not need the aircraft's electricity");
});
test("typical mistakes end in a sentence and can be put right",()=>{
  // Each row: prepare, then what must have happened after 20 seconds.
  const cases=[
    ["mode NORM",()=>{const s=withApuBleed();return [s,operate(s,"Rcutoff")];},/轉到 IGN/,s=>s.engines[1].phase==="off"&&!s.engines[1].fault],
    ["no air",()=>{const s=onGroundPower();press(s,"eng_mode");return [s,operate(s,"Rcutoff")];},/開始自動啟動/,s=>s.engines[1].fault==="NO_AIR"],
    ["cross-bleed shut",()=>{const s=withApuBleed();press(s,"eng_mode");selectPosition(s,"XbleedKnb",0);run(s,3);return [s,operate(s,"Rcutoff")];},/開始/,s=>s.engines[1].fault==="NO_AIR"],
    ["no electricity",()=>{const s=initialState();press(s,"eng_mode");return [s,operate(s,"Rcutoff")];},/沒有供電/,s=>s.engines[1].fault==="NO_POWER"],
    ["no fuel",()=>{const s=withApuBleed();s.fuel.kg[2]=0;press(s,"eng_mode");return [s,operate(s,"Rcutoff")];},/開始/,s=>s.engines[1].fault==="NO_FUEL"]
  ];
  for(const [name,prepare,said,then] of cases){
    const [s,message]=prepare();assert.match(message,said,name);
    run(s,20);assert.ok(then(s),name);
    assert.match(operate(s,"Rcutoff"),/OFF/,name);
    assert.equal(s.engines[1].fault,"",name+": MASTER OFF clears the fault");
    run(s,60);assert.equal(s.engines[1].phase,"off",name);
  }
});
test("losing air or electricity during the start stops it",()=>{
  const air=withApuBleed();press(air,"eng_mode","Rcutoff");run(air,8);press(air,"APUBleedBtn");
  assert.ok(run(air,3).some(m=>/失去引氣/.test(m)));assert.equal(air.engines[1].fault,"AIR_LOST");
  const dc=withApuBleed();press(dc,"eng_mode","Rcutoff");run(dc,8);press(dc,"ExtPwrBtn","BatteryBtn1","BatteryBtn2","APUGenBtn");run(dc,1);
  assert.equal(dc.engines[1].phase,"stopping");assert.ok(["NO_POWER","AIR_LOST"].includes(dc.engines[1].fault));
});
test("turning the mode selector does not abort a start; ENG MASTER does",()=>{
  const s=withApuBleed();press(s,"eng_mode","Rcutoff");run(s,10);selectPosition(s,"eng_mode",1);run(s,60);
  assert.equal(engineRunning(s,1),true);
  press(s,"Rcutoff");assert.equal(s.engines[1].ff,0);assert.match(operate(s,"Rcutoff"),/仍在停轉/);
  run(s,60);assert.equal(s.engines[1].phase,"off");
});
test("one running engine can start the other through the cross-bleed valve",()=>{
  const s=withEngine2();press(s,"APUBleedBtn");run(s,3);
  assert.deepEqual(s.bleedPsi.map(Math.round),[0,40],"AUTO closes without the APU");
  selectPosition(s,"XbleedKnb",2);run(s,3);press(s,"Lcutoff");run(s,60);assert.equal(engineRunning(s,0),true);
});
test("dry crank turns the engine without fuel; manual start adds fuel with ENG MASTER",()=>{
  const s=withApuBleed();
  assert.match(operate(s,"Eng2ManStartBtn"),/CRANK 或 IGN/);
  selectPosition(s,"eng_mode",0);press(s,"Eng2ManStartBtn");run(s,30);
  assert.deepEqual([s.engines[1].ff,s.engines[1].igniter,s.engines[1].phase],[0,"","motoring"]);assert.ok(s.engines[1].n2>25);
  press(s,"Eng2ManStartBtn");run(s,60);assert.equal(s.engines[1].phase,"off");
  selectPosition(s,"eng_mode",2);press(s,"Eng2ManStartBtn");run(s,10);assert.equal(s.engines[1].ff,0);
  press(s,"Rcutoff");run(s,6);assert.equal(s.engines[1].igniter,"AB");run(s,50);
  assert.equal(engineRunning(s,1),true);assert.deepEqual(s.manualStarts,[false,false],"the button comes out by itself");
});
test("nobody may stand near an engine that starts",()=>{
  const s=withApuBleed();press(s,"eng_mode");s.load.aboard.bagsForward=0;requestService(s,"loadForward");run(s,1);
  assert.match(operate(s,"Rcutoff"),/未淨空/);assert.equal(s.engineMasters[1],false);
  assert.match(operate(s,"Eng2ManStartBtn"),/未淨空/);assert.equal(engineStarting(s,1),false);
  assert.match(operate(withApuBleed(),"Rcutoff"),/轉到 IGN/);
});
test("the step length hardly matters",()=>{ // phases begin on a step, so a quarter second of difference remains
  const fine=withApuBleed(),coarse=structuredClone(fine);
  for(const [s,dt] of [[fine,.05],[coarse,.25]]){press(s,"eng_mode","Rcutoff");for(let i=0;i<45/dt;i++)advance(s,dt);}
  for(const key of ["n1","n2","egt","ff","oilTemp"])assert.ok(Math.abs(fine.engines[1][key]-coarse.engines[1][key])<=Math.max(1,.03*coarse.engines[1][key]),key+" "+fine.engines[1][key]+" "+coarse.engines[1][key]);
});
test("ENG MASTER right after a power failure ends a dry crank instead of leaving the starter on",()=>{
  const s=withApuBleed();press(s,"eng_mode");
  toggleManualStart(s,1);run(s,5);assert.equal(s.engines[1].phase,"motoring");
  // Everything fails at once, before the clock ticks again.
  s.batteries=[false,false];s.externalPower=false;giveApu(s,newApu());
  assert.match(toggleEngineMaster(s,1),/沒有供電/);
  assert.equal(s.engines[1].fault,"NO_POWER");assert.equal(engineStarting(s,1),false);
  assert.equal(s.engines[1].startValve,false);assert.equal(s.manualStarts[1],false);
});
test("the starter needs 20 PSI, and stops when the pressure falls below that",()=>{
  const s=withApuBleed();press(s,"eng_mode","Rcutoff");run(s,6);assert.ok(s.engines[1].starterTurning);
  const only=psi=>{const copy=structuredClone(s);copy.bleedPsi=[psi,psi];return advanceEngine(copy,1,.25);};
  assert.equal(only(20),"");assert.match(only(19.5),/氣/);
});
test("during a start the temperature rises to a peak above idle and stays below the limit; oil pressure follows N2",()=>{
  const s=withApuBleed();press(s,"eng_mode","Rcutoff");let peak=0;
  for(let i=0;i<360;i++){advance(s,.25);const e=s.engines[1];peak=Math.max(peak,e.egt);assert.ok(e.n2===0||Math.abs(e.oilPsi/e.n2-s.engines[1].oilPsi/s.engines[1].n2)<1e-9);}
  const idle=s.engines[1].egt;assert.ok(peak>idle+20&&peak<750,"peak "+peak+", idle "+idle); // 750 degrees: type data sheet of the LEAP-1A
  assert.ok(s.engines[1].oilPsi>=17.4); // the least pressure at idle, same source
});
