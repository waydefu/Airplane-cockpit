// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {CONTROL_LABELS,initialState,operate,advance} from "../src/sim.mjs";
import {ENCODER_BY_TARGET,controlById} from "../src/controls.mjs";
import {CONTROL_MOTION,FCU_PARTS,GLYPHS,KNOWN_LAMPS,SEGMENTS,ownerOf,axisFor,rotationInto,approach,encoderTurn,
  lampOn,fcuDigits,digitPositions,writeDigitUvs,isLampUv,splitLampTriangles,lampLevels} from "../src/feedback-logic.mjs";
import {DEFAULTS,sanitize} from "../src/ui.mjs";
import {HAPTIC_LEVELS,feelOf,levelFrom,patternOf} from "../src/haptics-logic.mjs";
import {setHapticLevel,vibrate} from "../src/haptics.mjs";

const metaUrl=new URL("../public/assets/a320/cockpit.opt.json",import.meta.url);
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,a+" ≉ "+b);

test("every control has a motion and every rotating one a real axis in the shipped metadata",()=>{
  assert.deepEqual(Object.keys(CONTROL_MOTION).sort(),Object.keys(CONTROL_LABELS).sort());
  const meta=JSON.parse(fs.readFileSync(metaUrl,"utf8"));
  for(const [id,m] of Object.entries(CONTROL_MOTION)){
    if(controlById(id).awaitsModel)continue; // verify-assets.sh checks that the mark matches the shipped model
    const axis=axisFor(id,meta);assert.ok(axis,id);near(Math.hypot(...axis.direction),1);
    if(m.kind==="button")near(Math.hypot(...m.push),1,1e-4);
    else assert.equal(axis.fallback,false,id);
  }
});
test("missing axis falls back to box centre and a unit panel normal",()=>{
  const a=axisFor("BeaconLtSwtch",{parts:[{name:"BeaconLtSwtch",min:[0,.9,0],max:[.2,1.1,.4]}]});
  assert.equal(a.fallback,true);near(a.pivot[1],1);near(Math.hypot(...a.direction),1);
  assert.equal(axisFor("BeaconLtSwtch",{}),null);
  assert.equal(axisFor("BeaconLtSwtch",{axes:{BeaconLtSwtch:{pivot:[0,0,NaN],direction:[0,1,0]}}}),null);
});
test("subparts resolve to their own control only",()=>{
  assert.equal(ownerOf("BatteryBtn11F"),"BatteryBtn1");assert.equal(ownerOf("BatteryBtn22O"),"BatteryBtn2");
  assert.equal(ownerOf("IR1ModeKnb.mark"),"IR1ModeKnb");assert.equal(ownerOf("fd1_led"),"fd1");
  assert.equal(ownerOf("alt-sel-mode"),null);assert.equal(ownerOf("ACPack1Btn1F"),"ACPack1Btn");assert.equal(ownerOf("RamAirBtn2O"),null);
});
test("rotation is right-handed and keeps length",()=>{
  const r=rotationInto(new Float32Array(9),[0,0,1],90);
  near(r[0],0);near(r[3],1);near(r[1],-1);near(r[8],1);
});
test("selector angles match the panel printing and never move for unimplemented controls",()=>{
  const s=initialState();
  assert.equal(CONTROL_MOTION.IR1ModeKnb.angle(s),-35);operate(s,"ExtPwrBtn");operate(s,"IR1ModeKnb");assert.equal(CONTROL_MOTION.IR1ModeKnb.angle(s),0);
  assert.equal(CONTROL_MOTION.ParkBrk.angle(s),-90);operate(s,"ParkBrk");near(CONTROL_MOTION.ParkBrk.angle(s),0);
  const off=CONTROL_MOTION.BeaconLtSwtch.angle(s);operate(s,"BeaconLtSwtch");assert.equal(CONTROL_MOTION.BeaconLtSwtch.angle(s),-off);
  assert.equal(CONTROL_MOTION.integ_lt.angle({lights:{panel:0}}),-125);assert.equal(CONTROL_MOTION.integ_lt.angle({lights:{panel:1}}),125);
  assert.equal(CONTROL_MOTION.eng_mode.angle(s),0);operate(s,"eng_mode");assert.equal(CONTROL_MOTION.eng_mode.angle(s),53);
  for(const id of ["thr_l_body","thr_r_body"]){operate(s,id);assert.equal(CONTROL_MOTION[id].angle(s),0);assert.equal(CONTROL_MOTION[id].denied,true);}
});
test("encoder turns follow the selected target, take the short way round north and are capped",()=>{
  assert.equal(encoderTurn("speed",250,251),11.25);assert.equal(encoderTurn("heading",359,0),11.25);assert.equal(encoderTurn("heading",0,359),-11.25);
  assert.equal(encoderTurn("altitude",1000,2000),11.25);assert.equal(encoderTurn("speed",100,399),180);
  assert.deepEqual(Object.keys(ENCODER_BY_TARGET),["speed","heading","altitude"]);
});
test("animation settles exactly and does not depend on frame rate",()=>{
  let a=0,b=0;for(let i=0;i<6;i++)a=approach(a,1,1/60,.05,1e-9);for(let i=0;i<12;i++)b=approach(b,1,1/120,.05,1e-9);near(a,b,1e-9);
  let n=0,v=0;while(v!==1&&n++<200)v=approach(v,1,1/60,.05,.01);assert.ok(n<30);
});
test("cold and dark shows only the external power AVAIL light",()=>{
  const s=initialState();
  assert.deepEqual([...KNOWN_LAMPS,...FCU_PARTS].filter(n=>lampOn(n,s)),["ExtPwrBtn1A"]);
  s.externalConnected=false;assert.equal(lampOn("ExtPwrBtn1A",s),false);
});
test("legends follow the simulated systems",()=>{
  const s=initialState();operate(s,"BatteryBtn1");
  assert.equal(lampOn("BatteryBtn12O",s),false);assert.equal(lampOn("BatteryBtn22O",s),true);assert.equal(lampOn("BatteryBtn11F",s),false);
  operate(s,"APUMasterBtn");assert.equal(lampOn("APUMasterBtn2O",s),true);
  operate(s,"APUStartBtn");assert.equal(lampOn("APUStartBtn2O",s),true);assert.equal(lampOn("APUStartBtn1A",s),false);
  advance(s,65.75);assert.equal(lampOn("APUStartBtn2O",s),true);assert.equal(lampOn("APUStartBtn1A",s),false);
  advance(s,.25);assert.equal(lampOn("APUStartBtn2O",s),false);assert.equal(lampOn("APUStartBtn1A",s),true);
  operate(s,"APUBleedBtn");assert.equal(lampOn("APUBleedBtn2O",s),true);
  const cooling=structuredClone(s);operate(cooling,"APUMasterBtn");assert.equal(cooling.apuN,99);
  for(const lamp of ["APUMasterBtn2O","APUStartBtn1A","APUStartBtn2O","APUBleedBtn2O"])assert.equal(lampOn(lamp,cooling),false,"cooling down: "+lamp);
  operate(s,"fd1");assert.equal(lampOn("fd1_led",s),true);assert.equal(lampOn("fd2_led",s),false);assert.equal(lampOn("ap1_led",s),false);
  operate(s,"APUGenBtn");assert.equal(lampOn("APUGenBtn2O",s),true);assert.equal(lampOn("fd1_led",s),false);
  operate(s,"ExtPwrBtn");assert.equal(lampOn("ExtPwrBtn2O",s),true);assert.equal(lampOn("ExtPwrBtn1A",s),false);
});
test("annunciator test lights unsimulated legends, but only with power",()=>{
  const s=initialState();operate(s,"AnnunciatorLtSwtch");
  assert.equal(lampOn("master_warning_on",s),false);operate(s,"BatteryBtn1");
  assert.equal(lampOn("master_warning_on",s),true);assert.equal(lampOn("mach.ind",s),false,"FCU has no AC");
  operate(s,"ExtPwrBtn");assert.equal(lampOn("mach.ind",s),true);assert.equal(fcuDigits(s),"88888888888");
});
test("FCU digits show selected targets and go dark without AC",()=>{
  const s=initialState();assert.equal(fcuDigits(s).trim(),"");assert.equal(fcuDigits(s).length,11);
  operate(s,"ExtPwrBtn");operate(s,"hdg_sel");assert.equal(fcuDigits(s),"25000101000");
  assert.equal(lampOn("spd.fmgc",s),false,"managed dots are not simulated");assert.equal(lampOn("spd.ind",s),true);
});
test("digit geometry and UVs",()=>{
  const p=digitPositions();assert.equal(p.length,132);
  assert.ok(p[2]>p[5],"captain's left is +z");assert.ok(p[1]>p[7],"top above bottom");
  const uv=new Float32Array(88);
  assert.equal(writeDigitUvs(uv,"25000101000"),true);assert.equal(writeDigitUvs(uv,"25000101000"),false);assert.equal(writeDigitUvs(uv,"25100101000"),true);
  near(uv[16],GLYPHS.indexOf("1")/GLYPHS.length);
  assert.equal(Object.keys(SEGMENTS).length,GLYPHS.length);assert.equal(new Set(Object.values(SEGMENTS)).size,GLYPHS.length-1,"only the two empty ones are alike");
});
test("lamp triangles are split from a merged index without losing any",()=>{
  assert.equal(isLampUv(30/1024,80/1024),true);assert.equal(isLampUv(30/1024,160/1024),false);assert.equal(isLampUv(96/1024,160/1024),false);
  const uvs=[[10,80],[60,80],[60,97],[10,500],[60,500],[60,520]];
  const {lamp,rest}=splitLampTriangles([0,1,2,3,4,5,0,1,3],(i,o)=>{o[0]=uvs[i][0]/1024;o[1]=uvs[i][1]/1024;});
  assert.deepEqual(lamp,[0,1,2]);assert.deepEqual(rest,[3,4,5,0,1,3]);
});
test("lighting needs power, is weaker by day and accepts a UI override",()=>{
  const s=initialState();assert.equal(lampLevels(s,{isNight:true,panel:1,flood:1}).panel,0);
  operate(s,"BatteryBtn1");const dc=lampLevels(s,{isNight:true,panel:1,flood:1});assert.equal(dc.panel,0);assert.equal(dc.flood,1);
  operate(s,"ExtPwrBtn");const night=lampLevels(s,{isNight:true}),day=lampLevels(s);
  near(night.panel,.6);assert.ok(day.panel<night.panel);assert.equal(lampLevels(s,{isNight:true,panel:.2}).panel,.2);
});
test("haptic patterns are short; unavailable functions feel different",()=>{
  const levels=HAPTIC_LEVELS.slice(1).map(({id})=>id),pulses=pattern=>[].concat(pattern).filter((_,i)=>i%2===0),sum=pattern=>[].concat(pattern).reduce((a,b)=>a+b);
  assert.equal(feelOf("BatteryBtn1"),"push");assert.equal(feelOf("ap1"),"refused");assert.equal(feelOf("nope"),null);
  assert.equal(feelOf("eng_mode"),"detent");
  for(const id of ["Eng1ManStartBtn","Eng2ManStartBtn","BlueElecPump"])assert.equal(feelOf(id),"push",id+" has a guard in the real aircraft, but it does work here");
  for(const level of levels){
    for(const feel of ["push","detent"])assert.ok(sum(patternOf(feel,level))<=60,"one short pulse: "+level+" "+feel);
    assert.ok(sum(patternOf("refused",level))<=110,"two knocks and a pause: "+level);assert.equal(patternOf("refused",level).length,3);
    for(const feel of ["push","detent","refused"])for(const pulse of pulses(patternOf(feel,level)))assert.ok(pulse>=30,"a phone in the hand needs some 30 ms: "+level+" "+feel);
    assert.ok(patternOf("push",level)/patternOf("detent",level)>=1.25,"a button feels longer than a detent: "+level);
  }
  for(const feel of ["push","detent"])for(const [weak,strong] of [["light","middle"],["middle","strong"]])assert.ok(patternOf(feel,strong)-patternOf(feel,weak)>=6,feel+" "+strong);
  assert.equal(patternOf("push","off"),null);assert.equal(patternOf(null,"middle"),null);
});
test("a vibration is never cut short by the next one, and a pause that can be felt lies between two",t=>{
  const felt=[];let now=1e6;t.mock.method(performance,"now",()=>now);navigator.vibrate=pattern=>felt.push([now,pattern]);t.after(()=>{delete navigator.vibrate;setHapticLevel("off");});
  for(const {id} of HAPTIC_LEVELS.slice(1))for(const feel of ["refused","push","detent"]){
    setHapticLevel(id);now+=1000;felt.length=0;vibrate(feel);
    for(let i=0;i<400&&felt.length<2;i++){now++;vibrate("detent");}
    const [[start,pattern],[next]]=felt,pause=next-start-[].concat(pattern).reduce((a,b)=>a+b);assert.ok(pause>=40&&pause<=60,id+" "+feel+": "+pause);
  }
});
test("a refusal that comes right after another vibration is felt after it, and only once",t=>{
  const felt=[];let now=2e6;t.mock.timers.enable({apis:["setTimeout"]});t.mock.method(performance,"now",()=>now);navigator.vibrate=pattern=>felt.push([now,pattern]);t.after(()=>{delete navigator.vibrate;setHapticLevel("off");});
  const pass=ms=>{for(let i=0;i<ms;i++){now++;t.mock.timers.tick(1);}};
  for(const {id} of HAPTIC_LEVELS.slice(1))for(const after of [1,40,80]){
    setHapticLevel(id);pass(1000);felt.length=0;vibrate("detent");const start=now;pass(after);vibrate("refused");vibrate("refused");vibrate("detent");pass(1000);
    assert.deepEqual(felt.map(([,pattern])=>pattern),[patternOf("detent",id),patternOf("refused",id)],id+" "+after);
    const pause=felt[1][0]-start-patternOf("detent",id);assert.ok(pause>=40&&pause<=60,"not cut short, and soon: "+pause);
  }
  setHapticLevel("light");pass(1000);felt.length=0;vibrate("detent");vibrate("refused");setHapticLevel("off");pass(1000);assert.equal(felt.length,1,"switched off meanwhile");
});
test("the strength of the vibration: what was on or off before the choice came is carried over",()=>{
  assert.equal(DEFAULTS.haptic,"middle");assert.deepEqual(HAPTIC_LEVELS.map(({label})=>label),["關","輕","中","強"]);
  for(const [stored,level] of [[true,"middle"],[false,"off"],["light","light"],["strong","strong"],["off","off"],[undefined,"middle"],["loud","middle"],[3,"middle"]])
    assert.equal(sanitize({haptic:stored}).haptic,level,String(stored));
  assert.equal(levelFrom(false,"strong"),"off");
});
