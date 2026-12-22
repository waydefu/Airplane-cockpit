// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {newApu,setApuMaster,pressApuStart,canStartApu,setApuBleed,stepApu,apuProcesses} from "../src/apu-cycle-logic.mjs";
import {random,uneven,run,close} from "./timing-kit.mjs";

const wait=(a,s,powered=true)=>stepApu(a,s,powered);
const off=a=>setApuMaster(a,false,true),on=a=>setApuMaster(a,true,true),start=a=>pressApuStart(a,true);
const begun=()=>start(on(newApu()));
const available=()=>wait(begun(),67); // one second past AVAIL, the speed is at 100 %
const withBleed=(s=30)=>wait(setApuBleed(available(),true),s);
const process=(a,id)=>apuProcesses(a).find(p=>p.id===id);

test("MASTER and START together: flap 20 s, then 46 s to AVAIL, 66 s in all",()=>{
  let a=begun();
  assert.equal(a.phase,"waiting");
  close(process(a,"start"),{id:"start",share:0,remaining:66});close(process(a,"flapOpen"),{id:"flapOpen",share:0,remaining:20});
  a=wait(a,19.99);assert.equal(a.phase,"waiting");assert.equal(a.n,0);
  a=wait(a,.01);assert.equal(a.phase,"starting");assert.equal(a.flap,1);assert.equal(process(a,"flapOpen"),undefined);
  assert.equal(wait(a,1.5).n,0,"ignition first");
  close(wait(a,11.5).n,29);close(wait(a,44.5).n,96);close(wait(a,46).n,99);
  assert.equal(wait(a,45.99).phase,"starting");assert.equal(wait(a,46).phase,"available");
  assert.equal(wait(a,46.5).n,100);assert.equal(wait(a,1e12).n,100);
  close(process(wait(begun(),33),"start"),{id:"start",share:.5,remaining:33});
  assert.deepEqual(apuProcesses(available()),[]);
});
test("START after the flap is open takes 46 s",()=>{
  const a=start(wait(on(newApu()),20));
  assert.equal(a.phase,"starting");close(process(a,"start").remaining,46);
  assert.equal(wait(a,46).phase,"available");
  close(process(start(wait(on(newApu()),5)),"start").remaining,61);
});
test("refusals leave the state as it is",()=>{
  const cold=newApu();
  assert.equal(setApuMaster(cold,true,false),cold);assert.equal(start(cold),cold);assert.equal(setApuBleed(cold,true),cold);
  const master=on(cold);assert.equal(pressApuStart(master,false),master);assert.equal(on(master),master);
  for(const a of [begun(),wait(begun(),30),available()])assert.equal(start(a),a);
  const starting=wait(begun(),30);assert.equal(setApuBleed(starting,true),starting);
});
test("without bleed use MASTER OFF stops at once",()=>{
  const a=off(available());
  assert.equal(a.phase,"stopping");close(process(a,"spoolDown"),{id:"spoolDown",share:0,remaining:50});
  close(wait(a,5).n,32);close(wait(a,23).n,8-.4*3);
  assert.equal(wait(a,49.99).phase,"stopping");assert.equal(wait(a,50).phase,"off");assert.equal(wait(a,50).n,0);
  assert.equal(wait(a,22).flap,1,"the flap stays open above 7 %");
  close(process(wait(a,32.5),"flapClose"),{id:"flapClose",share:.5,remaining:10});
  assert.equal(wait(a,42.5).flap,0);
});
test("after bleed use the cool-down runs 120 s from the moment the bleed closed",()=>{
  const a=off(withBleed());
  assert.equal(a.phase,"cooling");assert.equal(a.bleed,false);assert.equal(a.n,100);
  close(process(a,"cooldown"),{id:"cooldown",share:0,remaining:120});
  assert.equal(wait(a,119.99).phase,"cooling");assert.equal(wait(a,120).phase,"stopping");assert.equal(wait(a,120).n,100);
  assert.equal(wait(a,170).phase,"off");
  const earlier=off(wait(setApuBleed(withBleed(),false),100));
  close(process(earlier,"cooldown").remaining,20);
  assert.equal(off(wait(setApuBleed(withBleed(),false),120)).phase,"stopping","cooled already");
  assert.equal(off(setApuBleed(available(),true)).phase,"cooling","however short the use");
});
test("a new start after MASTER OFF with bleed use is possible after about 143 s",()=>{
  let a=on(wait(off(withBleed()),120));
  assert.equal(canStartApu(a,true),false);
  let seconds=120;
  while(!canStartApu(a,true)&&seconds<200){a=wait(a,.1);seconds+=.1;}
  assert.ok(seconds>142&&seconds<143.5,String(seconds));
  assert.equal(start(a).phase,"starting","the flap did not close with MASTER ON");
});
test("the APU self test holds the starter for 3 s when the flap is already open",()=>{
  const onAgain=on(wait(off(available()),23)); // just below 7 %, the flap has barely begun to close
  assert.ok(onAgain.flap>.9&&onAgain.n<7);
  const powerBack=wait(wait(available(),30,false),0); // long enough to run down, too short to matter for the flap
  assert.ok(powerBack.flap===1&&powerBack.n<7);
  for(const ready of [onAgain,powerBack]){
    const a=start(ready);
    assert.equal(a.phase,"waiting");close(process(a,"start").remaining,49);
    assert.equal(wait(a,2.99).phase,"waiting");assert.equal(wait(a,3).phase,"starting");
    assert.equal(wait(a,48.99).phase,"starting");assert.equal(wait(a,49).phase,"available");
  }
  close(process(start(wait(onAgain,.2)),"start").remaining,48.8);
});
test("a restart during the run-down does not make the speed jump",()=>{
  const stopping=wait(off(available()),25),ready=on(stopping);
  let a=start(ready);
  close(a.n,ready.n);assert.ok(a.n>5&&a.n<7);
  for(let s=0,last=a.n;s<500;s++){
    a=wait(a,.1);
    assert.ok(Math.abs(a.n-last)<.8,s+" "+last+" "+a.n);last=a.n;
  }
  assert.equal(a.phase,"available");assert.equal(a.n,100);
  close(wait(start(ready),3).n,4.8); // still falling: 28 s into the run-down
});
test("MASTER OFF just after AVAIL, then ON again, keeps the speed rising",()=>{
  const early=setApuBleed(wait(start(wait(on(newApu()),20)),46.1),true);
  const cooling=wait(off(early),60),again=wait(on(cooling),.05);
  assert.equal(cooling.n,100);assert.equal(again.phase,"available");assert.equal(again.n,100);
  const soon=wait(off(early),.1);
  assert.ok(soon.n>early.n&&wait(on(soon),.01).n>=soon.n);
});
test("MASTER ON during the cool-down keeps the APU running",()=>{
  const a=on(wait(off(withBleed()),60));
  assert.equal(a.phase,"available");assert.equal(wait(a,500).phase,"available");
  close(process(off(wait(a,30)),"cooldown").remaining,30);
});
test("MASTER OFF at any moment of a start ends in off with the flap shut",()=>{
  for(let moment=0;moment<=66;moment+=.5){
    const a=off(wait(begun(),moment));
    assert.ok(["off","stopping"].includes(a.phase),moment+" "+a.phase);
    const end=wait(a,90);assert.deepEqual([end.phase,end.n,end.flap,apuProcesses(end).length],["off",0,0,0],String(moment));
  }
});
test("loss of power at any moment stops the APU, and it does not come back by itself",()=>{
  const cases=[...Array(133).keys()].map(i=>wait(begun(),i*.5));
  for(let s=0;s<=170;s+=5)cases.push(wait(off(withBleed()),s),wait(off(available()),s),withBleed(s));
  for(const before of cases){
    const lost=wait(before,0,false);
    assert.ok(["off","stopping"].includes(lost.phase),before.phase);assert.equal(lost.bleed,false);
    close(lost.n,before.n);
    assert.ok(apuProcesses(lost).every(p=>p.id==="spoolDown"),"the flap does not move without power");
    const dark=wait(lost,900,false);assert.deepEqual([dark.phase,dark.n,dark.flap],["off",0,before.flap]);
    const back=wait(dark,900);assert.equal(back.phase,"off");assert.equal(back.flap,back.master?1:0);
  }
});
test("zero, huge and odd steps",()=>{
  for(const bad of [0,-1,NaN,Infinity,undefined])close(wait(begun(),bad),begun());
  assert.equal(wait(begun(),900).phase,"available");
  assert.equal(wait(off(withBleed()),900).phase,"off");
  assert.equal(wait(begun(),1e12).phase,"available");
  close(run(begun(),Array(660).fill(.1),wait),wait(begun(),66));
});
test("one long step equals many small ones from every kind of state",()=>{
  const next=random(3);
  const states=[start(on(wait(off(available()),25))),begun(),wait(begun(),30),available(),withBleed(),off(available()),off(withBleed()),
    off(wait(begun(),7)),wait(off(available()),30),on(wait(off(available()),3))];
  for(let round=0;round<450;round++){
    const state=states[round%states.length],total=next()*300,powered=round%5!==0;
    const step=(a,s)=>wait(a,s,powered);
    // The empty step applies the loss of power, so that both ways start alike.
    close(run(step(state,0),uneven(total,next),step),step(state,total),"round "+round);
  }
});
test("random operation keeps the state possible (fixed seed)",()=>{
  const next=random(20261222);
  let a=newApu(),powered=true,reached=new Set();
  const actions=[
    a=>setApuMaster(a,true,powered),a=>setApuMaster(a,false,powered),a=>pressApuStart(a,powered),a=>setApuBleed(a,true),a=>setApuBleed(a,false),
    a=>a,a=>a
  ];
  for(let i=0;i<20000;i++){
    if(next()<.03)powered=!powered;
    const pick=Math.floor(next()*actions.length);
    a=actions[pick===1&&next()<.6?5:pick](a);
    a=stepApu(a,next()<.05?next()*900:next()*8,powered);
    reached.add(a.phase);
    const where="step "+i+" "+JSON.stringify(a);
    assert.ok(a.n>=0&&a.n<=100&&a.flap>=0&&a.flap<=1&&a.test>=0&&a.test<=3,where);
    assert.ok(!a.bleed||(a.phase==="available"&&a.master&&powered),where);
    assert.ok(powered||["off","stopping"].includes(a.phase),where);
    assert.ok(a.phase!=="off"||a.n===0,where);
    assert.ok(!["starting","available","cooling"].includes(a.phase)||a.flap===1,where);
    assert.ok(a.phase!=="cooling"||(!a.master&&a.sinceBleed<120),where);
    assert.ok(a.sinceBleed===null||(a.sinceBleed>=0&&a.sinceBleed<=120),where);
    for(const p of apuProcesses(a))assert.ok(p.share>=0&&p.share<=1&&p.remaining>=0&&p.remaining<=170,where+" "+JSON.stringify(p));
  }
  assert.deepEqual([...reached].sort(),["available","cooling","off","starting","stopping","waiting"]);
});
