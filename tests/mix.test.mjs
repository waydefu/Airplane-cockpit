// SPDX-License-Identifier: GPL-2.0-only
// The mix without Web Audio: limiter, background during speech, the airframe, distance and direction.
// The rendered result, with real nodes, is measured by tests/browser-sound.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import {CEILING,DUCK,FIRST_EAR,LIMITER,SOURCES,ceiling,duckPlan,hull,levelAt,makeUp,openness,wayTo} from "../src/mix-logic.mjs";
import {ENGINE,VEHICLES} from "../src/ground-layout.mjs";
import {outsideViews,writeOutsidePose} from "../src/views-outside.mjs";
import {initialState,advance,operateDoor} from "../src/sim.mjs";
const db=v=>20*Math.log10(v);

test("the ceiling leaves quiet sound alone, never bends back and never reaches full scale",()=>{
  for(const x of [0,1e-6,.1,-.4,CEILING.from])assert.equal(ceiling(x),x);
  let last=-Infinity;for(let x=-CEILING.range;x<=CEILING.range;x+=.01){const y=ceiling(x);assert.ok(y>=last);assert.ok(Math.abs(y)<=CEILING.to&&CEILING.to<1);last=y;}
  assert.equal(ceiling(-2),-ceiling(2));
});
test("the gain that the compressor adds by itself is known",()=>{
  assert.equal(LIMITER.knee,0,"with a knee the curve and its make-up gain would be others");
  assert.ok(Math.abs(db(makeUp({threshold:-8,ratio:12}))-4.4)<.01);assert.ok(Math.abs(db(makeUp())-1.1)<.01);assert.equal(makeUp({threshold:0,ratio:12}),1);
});
test("one voice at the peak of its file passes the limiter as it is",()=>{
  const loudest=10**(-1.4/20); // the highest peak of public/audio/atc and chatter; most are at -2 dBFS
  assert.ok(db(loudest)-LIMITER.threshold<=.6+1e-9);assert.ok(Math.abs(db(ceiling(loudest)/loudest))<.2);
});
test("the background steps back while somebody speaks and returns gently",()=>{
  assert.equal(levelAt([],5),1,"nobody speaks: nothing changes");assert.deepEqual(duckPlan([],5,5),[],"a stop without speech changes nothing");
  const plan=duckPlan([],10,14);
  assert.equal(levelAt(plan,10),1);assert.equal(levelAt(plan,10+DUCK.down),DUCK.level);assert.equal(levelAt(plan,14.7),DUCK.level);assert.equal(levelAt(plan,17),1);
  for(let t=9;t<17;t+=.05)assert.ok(levelAt(plan,t+.05)-levelAt(plan,t)<.03,"no jump up");
  // The next line begins in the pause: the level stays down.
  const next=duckPlan(plan,14.5,18);for(let t=14.5;t<18.7;t+=.1)assert.ok(Math.abs(levelAt(next,t)-DUCK.level)<1e-9);
  // Stopped in the middle, and while it was still going down.
  for(const at of [12,10.05]){const stop=duckPlan(plan,at,at);assert.equal(levelAt(stop,at),levelAt(plan,at));assert.equal(levelAt(stop,at+DUCK.hold+DUCK.up+.01),1);}
  // Again while it returns: goes on from where it is.
  assert.ok(Math.abs(levelAt(duckPlan(plan,15.4,20),15.4)-levelAt(plan,15.4))<1e-9);
});
test("the airframe muffles, and lets in as much as the doors are really open",()=>{
  const s=initialState();assert.equal(openness(s),0);assert.equal(openness(null),0);
  assert.ok(Math.abs(db(hull(0).gain)+14)<.01);assert.equal(hull(0).cutoff,900);
  operateDoor(s,"L1");let last=0,lastWay=hull(0);
  for(let i=0;i<30&&s.doors.L1<1;i++){
    advance(s,.25);const o=openness(s),way=hull(o);assert.equal(o,s.doors.L1);
    assert.ok(o>last&&way.gain>lastWay.gain&&way.cutoff>lastWay.cutoff);last=o;lastWay=way;
  }
  assert.equal(last,1);assert.ok(Math.abs(hull(1).cutoff-4000)<1e-6);assert.ok(hull(1).gain<1,"still quieter than outside");
  const far=initialState();far.doors.R4=1;assert.ok(openness(far)>.2&&openness(far)<.6,"the rear doors are far from the flight deck");
  const hold=initialState();hold.doors.cargoFwd=1;assert.equal(openness(hold),0);
  assert.equal(openness({...initialState(),cockpitWindows:[0,.7]}),.7,"a window counts as soon as somebody adds one");
});
test("inside, only what is outside goes through the airframe",()=>{
  for(const name of Object.keys(SOURCES)){
    const shut=wayTo(name,null,0),open=wayTo(name,null,1);
    if(SOURCES[name].hull)assert.ok(shut.gain<.25&&shut.cutoff<1000&&open.gain>shut.gain,name);
    else{assert.equal(shut.gain,1,name);assert.deepEqual(shut,open,name);}
  }
  assert.ok(wayTo("engine1",null).pan<0&&wayTo("engine2",null).pan>0,"engine 1 is on the left");
});
test("the sources are where the pictures show them",()=>{
  for(const i of [0,1]){
    const side=i?-1:1;assert.deepEqual([SOURCES["engine"+(i+1)].at[0],SOURCES["engine"+(i+1)].at[2]],[ENGINE.inletX,side*ENGINE.z]);
    assert.deepEqual([SOURCES["jet"+(i+1)].at[0],SOURCES["jet"+(i+1)].at[2]],[ENGINE.nozzleX,side*ENGINE.z]);
  }
  const [x,z]=VEHICLES.gpu.path[0];assert.deepEqual([SOURCES.gpu.at[0],SOURCES.gpu.at[2]],[x,z]);
  const {p,t}=outsideViews.outFrontLeft;assert.deepEqual(FIRST_EAR,[...p,...t]);
});
test("the outside views sound different, by distance and direction",()=>{
  for(const aspect of [2,.46]){ // a phone on its side and upright
    const heard={};for(const id of Object.keys(outsideViews).filter(id=>outsideViews[id].ear==="outside")){const ear=[];writeOutsidePose(ear,id,aspect);heard[id]=Object.fromEntries(Object.keys(SOURCES).map(n=>[n,wayTo(n,ear.slice(0,6))]));}
    const loudest=name=>Object.keys(heard).sort((a,b)=>heard[b][name].gain-heard[a][name].gain)[0];
    assert.equal(loudest("engine1"),"outEngine");assert.equal(loudest("apu"),"outTail");assert.equal(loudest("gpu"),"outFront");
    assert.ok(heard.outTail.jet1.gain>heard.outTail.engine1.gain,"behind the aircraft the jet is louder than the fan");
    assert.ok(heard.outTail.jet1.cutoff>heard.outFront.jet1.cutoff,"and brighter than from the front");
    assert.ok(heard.outTerminal.engine2.gain>heard.outTerminal.engine1.gain,"the terminal is on the right");
    // Seen from the front, the left engine is on the right of the picture; from behind it is on the left.
    assert.ok(heard.outFront.engine1.pan>heard.outFront.engine2.pan);assert.ok(heard.outTail.jet1.pan<heard.outTail.jet2.pan);
    const ids=Object.keys(heard);
    // Both wing views look at the same wing from the same side, so they may sound alike.
    for(const a of ids)for(const b of ids)if(a<b&&!(a==="outWing"&&b==="outWingTip"))
      assert.ok(Object.keys(SOURCES).some(n=>Math.abs(db(heard[a][n].gain/heard[b][n].gain))>2||Math.abs(heard[a][n].pan-heard[b][n].pan)>.3),a+" and "+b);
    for(const ways of Object.values(heard))for(const {gain,cutoff,pan} of Object.values(ways)){assert.ok(gain>.05&&gain<4);assert.ok(cutoff>=2000&&cutoff<=20000);assert.ok(Math.abs(pan)<=.8);}
  }
});
test("in the first outside view of an upright phone the machines are not lost",()=>{
  const ear=[];writeOutsidePose(ear,"outFrontLeft",.46);
  for(const name of ["engine1","engine2","jet1","jet2"])assert.ok(db(wayTo(name,ear.slice(0,6)).gain)>-5,name);
  const apu=wayTo("apu",ear.slice(0,6));assert.ok(apu.gain>1&&apu.cutoff>5000,"the APU is 72 m away and still louder than in the table");
});
test("a listener right at a source gets no infinite level",()=>{
  for(const name of Object.keys(SOURCES)){const at=SOURCES[name].at||[0,0,0],way=wayTo(name,[...at,...at]);for(const v of Object.values(way))assert.ok(Number.isFinite(v)&&Math.abs(v)<=20000);assert.ok(way.gain<8);}
});
