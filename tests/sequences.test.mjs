// SPDX-License-Identifier: GPL-2.0-only
// Long random sequences of everything a user can do. After every action the state must be possible,
// and from wherever a sequence ends the guide must still lead to two running engines.
import test from "node:test";
import assert from "node:assert/strict";
import {adjustFcu,advance,hasDc,initialState,needsTick,operate,operateDoor,requestService,selectPosition} from "../src/sim.mjs";
import {apuPossible} from "../src/apu-cycle-logic.mjs";
import {APU_START_SECONDS} from "../src/apu-logic.mjs";
import {CONTROLS} from "../src/controls.mjs";
import {DOOR_IDS} from "../src/doors-logic.mjs";
import {engineRunning,engineStarting,engineTurning} from "../src/engine-logic.mjs";
import {FLAP_DEGREES,SLAT_DEGREES,SPOILERS} from "../src/flight-controls-logic.mjs";
import {NORMAL_PSI} from "../src/hydraulic-logic.mjs";
import {SUPPLY_PSI} from "../src/bleed-logic.mjs";
import {TANK_CAPACITY_KG} from "../src/fuel-logic.mjs";
import {placeVehicle} from "../src/ground-layout.mjs";
import {SERVICES} from "../src/ground-services.mjs";
import {nextStep} from "../src/guide.mjs";
import {follow,startEngines} from "./aircraft-kit.mjs";

const SEEDS=Array.from({length:Number(process.env.SEQUENCES)||8},(_,i)=>i+1),ACTIONS=1500;
// mulberry32, public domain
const random=seed=>n=>{
  let x=seed=seed+0x6D2B79F5|0;
  x=Math.imul(x^x>>>15,x|1);x^=x+Math.imul(x^x>>>7,x|61);
  return ((x^x>>>14)>>>0)%n;
};

function act(s,pick){
  const kind=pick(20);
  if(kind<9)return operate(s,CONTROLS[pick(CONTROLS.length)].id,pick(4)?1:-1);
  if(kind<11){const c=CONTROLS.filter(c=>c.positions);const one=c[pick(c.length)];return selectPosition(s,one.id,pick(one.positions.length));}
  if(kind===11)return requestService(s,SERVICES[pick(SERVICES.length)].id);
  if(kind===12)return operateDoor(s,DOOR_IDS[pick(DOOR_IDS.length)]);
  if(kind===13)return adjustFcu(s,["speed","heading","altitude"][pick(3)],[-1,1,1000][pick(3)]);
  // Leaning towards a start, or random switching would hardly ever get an engine to idle.
  if(kind===14){for(let i=0;i<20;i++){const step=nextStep(s);if(!step||step.waiting)break;follow(s,step);}return s.last;}
  if(kind===15&&pick(10)===0){s.fuel.kg[pick(3)]=pick(3);return "油箱幾乎空了";} // hours of running, shortened
  if(kind===15&&pick(10)===0){for(const i of [0,1])if(s.batteries[i])operate(s,"BatteryBtn"+(i+1));if(s.externalPower)operate(s,"ExtPwrBtn");return s.last;}
  advance(s,[.05,.25,1.3,7,30,90][pick(6)]);
  return s.last;
}

const inside=(value,low,high,name)=>assert.ok(Number.isFinite(value)&&value>=low&&value<=high,name+" "+value);
/** Everything that must hold in any state, whatever was pressed. */
function assertPossible(s){
  s.engines.forEach((e,i)=>{
    const name="engine "+(i+1)+" "+e.phase;
    inside(e.n1,0,21,name+" n1");inside(e.n2,0,71,name+" n2");inside(e.egt,15,760,name+" egt");
    inside(e.ff,0,300,name+" ff");inside(e.oilPsi,0,31,name+" oil");inside(e.oilTemp,15,65,name+" oil temperature");
    if(e.phase==="off")assert.deepEqual([e.n1,e.n2,e.ff],[0,0,0],name);
    if(e.phase==="lit"||e.phase==="idle")assert.ok(s.engineMasters[i]&&e.ff>0,name+" burns without ENG MASTER or fuel");
    if(e.phase==="motoring")assert.ok(e.startValve,name);
    if(e.ff)assert.ok(s.engineMasters[i],name+" fuel without ENG MASTER");
    if(e.startValve)assert.ok(engineStarting(s,i),name+" start valve");
    if(e.igniter)assert.ok(e.ff>0&&e.startValve,name+" igniter");
    if(e.fault)assert.ok(s.engineMasters[i]&&!engineStarting(s,i)&&!engineRunning(s,i),name+" fault "+e.fault);
    if(s.manualStarts[i])assert.ok(e.startValve,name+" manual start");
  });
  for(const [colour,psi] of Object.entries(s.hydraulics.psi))inside(psi,0,NORMAL_PSI,colour);
  s.bleedPsi.forEach(psi=>inside(psi,0,SUPPLY_PSI,"bleed"));
  s.fuel.kg.forEach((kg,i)=>inside(kg,0,TANK_CAPACITY_KG[i]+1e-6,"tank"));
  inside(s.slats,0,27,"slats");inside(s.flaps,0,40,"flaps");
  s.spoilers.forEach((degrees,i)=>inside(degrees,0,SPOILERS[i].speedBrake,"spoiler "+(i+1)));
  for(const key of ["speedBrakeLever","aileronDroop","elevatorDroop"])inside(s[key],0,1,key);
  for(const id of DOOR_IDS)inside(s.doors[id],0,1,id);
  if(s.externalPower)assert.ok(s.externalConnected,"EXT PWR without a cable");
  if(s.apuAvailable||s.apuStarting)assert.ok(s.apuMaster&&hasDc(s),"APU without MASTER or DC");
  if(s.apuAvailable)inside(s.apuN,99,100,"APU at AVAIL");
  const {phase}=s.apu;assert.ok(apuPossible(JSON.parse(JSON.stringify(s.apu))),JSON.stringify(s.apu));
  assert.deepEqual([s.apuMaster,s.apuBleed,s.apuN,s.apuAvailable,s.apuStarting],[s.apu.master,s.apu.bleed,s.apu.n,phase==="available",phase==="waiting"||phase==="starting"],"the older fields say the same");
  assert.equal(s.apu.powered,hasDc(s));inside(s.apuSeconds,0,APU_START_SECONDS+1e-6,"seconds of the start");
  assert.equal(typeof s.last,"string");assert.ok(s.last.length>1&&!/undefined|NaN|null|\[object/.test(s.last),s.last);
  for(const c of CONTROLS)if(c.positions)assert.ok(c.positions[c.position(s)],c.id+" position");
}

const LOADERS={cargoFwd:"loaderForward",cargoAft:"loaderAft"},SERVICE_AT={cargoFwd:"loadForward",cargoAft:"loadAft",L1:"stairs",R1:"catering"};
/** Doors never open beside a turning engine and never close onto a vehicle. */
function assertDoorsSafe(before,s){
  const turning=x=>engineTurning(x,0)||engineTurning(x,1);
  for(const id of DOOR_IDS){
    if(turning(before)&&turning(s))assert.ok(s.doorTargets[id]<=before.doorTargets[id],id+" opens although an engine turns");
    const stay=s.ground.services[SERVICE_AT[id]];
    if(LOADERS[id]&&!s.doorTargets[id])assert.equal(placeVehicle(LOADERS[id],stay,{}).docked,0,id+" closes onto the loader");
    if(stay?.docked&&stay.phase==="active")assert.equal(s.doorTargets[id],1,id+" closes while "+SERVICE_AT[id]+" works at it");
  }
}

/** Twenty minutes without touching anything: everything has to arrive somewhere. */
function assertSettles(s){
  for(let i=0;i<20;i++)advance(s,60);
  const steady=()=>JSON.stringify([s.engines.map(e=>e.phase),s.hydraulics,s.bleedPsi,s.slats,s.flaps,s.spoilers,s.doors,s.apuN,s.aileronDroop]);
  const before=steady();advance(s,5);assert.equal(steady(),before,"still changing after twenty minutes");
  for(const e of s.engines)assert.ok(e.phase==="off"||e.phase==="idle"||e.phase==="motoring"&&!e.fuelArmed,e.phase); // a dry crank lasts until it is stopped
  if(s.engines.every(e=>e.phase==="off"))assert.equal(needsTick(s),SERVICES.some(({id})=>s.ground.services[id]?.phase==="waiting"),"clock runs on although nothing changes: "+JSON.stringify(s));
}

function followGuide(s){
  let keep; // as the page does: what is asked for stays until it is done
  for(let i=0;i<3000;i++){
    const step=nextStep(s,keep);
    if(!step){startEngines(s);return;}
    keep=step.index;
    if(step.waiting){advance(s,1);continue;}
    follow(s,step);
  }
  assert.fail("guide does not end: "+JSON.stringify(nextStep(s))+" "+s.last);
}

test("random use never produces an impossible state and never gets stuck",()=>{
  const reached=new Set(),faults=new Set();
  for(const seed of SEEDS){
    const pick=random(seed);let s=initialState();
    for(let i=0;i<ACTIONS;i++){
      const before=structuredClone(s),message=act(s,pick);
      assert.ok(typeof message==="string"&&message.length>1);
      try{assertPossible(s);assertDoorsSafe(before,s);}catch(error){error.message+="\n  seed "+seed+", action "+i+", said: "+s.last+", before: "+before.last;throw error;}
      s.engines.forEach(e=>{reached.add(e.phase);if(e.fault)faults.add(e.fault);});
      if(i%300===299){
        assertSettles(s);assertPossible(s);
        if(Math.min(s.fuel.kg[0],s.fuel.kg[2])<1000)s.fuel.kg=[2000,0,2000]; // the truck is tested elsewhere
        followGuide(s);assert.ok(engineRunning(s,0)&&engineRunning(s,1));
      }
    }
  }
  assert.deepEqual([...reached].sort(),["idle","lit","motoring","off","stopping"]);
  assert.ok(faults.size>=3,"only "+[...faults]);
});
test("nothing moves by itself in a cold aircraft",()=>{
  const s=initialState();assert.equal(needsTick(s),false);
  const before=structuredClone(s);advance(s,600);assert.deepEqual(s,before);
});
test("surfaces only move when their lever asks for it",()=>{
  const pick=random(99),s=initialState();
  for(let i=0;i<4000;i++){
    const slats=s.slats,flaps=s.flaps;act(s,pick);
    const towards=(was,is,target)=>Math.abs(is-target)<=Math.abs(was-target)+1e-9||s.flapLever!==0;
    assert.ok(towards(slats,s.slats,SLAT_DEGREES[s.flapLever])&&towards(flaps,s.flaps,FLAP_DEGREES[s.flapLever]));
  }
});
