// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CONTROLS,controlById} from "../src/controls.mjs";
import {multiPosition} from "../src/controls-kit.mjs";
import {DETENT,KNOB_STEP_PX,POSITION_STEP_PX,createSlide,createWheel,positionsOf,roomOf,slideAxis,turnGrip,withinRoom} from "../src/grip-logic.mjs";
import {initialState,operate,selectPosition,turnControl} from "../src/sim.mjs";

const grips=CONTROLS.filter(c=>c.grip),RIGHT={x:1,y:0};
const powered=()=>{const s=initialState();operate(s,"ExtPwrBtn");return s;};

test("every control is either pressed or selected first, and nothing with more than two positions is pressed",()=>{
  for(const c of CONTROLS){
    if(c.positions?.length>2||c.target||c.light)assert.ok(c.grip,c.id+" has to be selected first");
    if(c.unavailable)assert.equal(c.grip,undefined,c.id);
    if(!c.grip)continue;
    const s=powered();
    if(c.grip.positions){assert.ok(c.grip.positions.length>=2);if(c.positions)assert.equal(c.grip.positions,c.positions);}
    else{
      assert.ok(c.grip.name&&typeof c.grip.value(s)==="string",c.id);
      assert.ok(c.grip.keys.includes(1)&&c.grip.keys.includes(-1)&&c.grip.keys.every(k=>[-10,-1,1,10].includes(k)),c.id);
    }
    if(c.target)assert.match(c.grip.name,/^選定/,"a target must be called one");
  }
});
test("two positions are switched by one tap, only ENG MASTER is selected first; a brightness is a value, not six keys",()=>{
  const switched=CONTROLS.filter(c=>!c.grip&&!c.unavailable&&c.motion.kind!=="button").map(c=>c.id).sort();
  assert.deepEqual(switched,["BeaconLtSwtch","ParkBrk","SeatBeltSwtch","TurnoffLtSwtch","WingLtSwtch"],"besides the push buttons these act at one tap");
  for(const c of CONTROLS.filter(c=>c.motion.kind==="button"))assert.equal(c.grip,undefined,c.id);
  for(const c of CONTROLS.filter(c=>c.positions?.length===2||c.grip?.positions?.length===2))assert.equal(!!c.grip,/^[LR]cutoff$/.test(c.id),c.id);
  for(const id of ["Lcutoff","Rcutoff","FlapsLever","DomeLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","XbleedKnb"])assert.ok(controlById(id).grip?.positions,id);
  const lights=CONTROLS.filter(c=>c.light);assert.equal(lights.length,4);
  for(const c of lights){assert.equal(c.grip.positions,undefined,c.id);assert.deepEqual(c.grip.keys,[-1,1],c.id);assert.match(c.grip.value(powered()),/^\d+%$/);}
});
test("multiPosition() selects first only from three positions on, or when the entry says so",()=>{
  const made=more=>multiPosition({id:"x",positions:["OFF","ON"],position:s=>s.at,select:(s,i)=>{s.at=i;return "→ "+i;},kind:"switch",stops:[0,1],...more});
  assert.equal(made().grip,undefined);assert.ok(made({positions:["A","B","C"]}).grip);assert.ok(made({selectFirst:true}).grip);assert.equal(made({positions:["A","B","C"],selectFirst:false}).grip,undefined);
  const s={at:0,sweep:{}},two=made();two.operate(s,1);assert.equal(s.at,1);two.operate(s,1);assert.equal(s.at,0);
  assert.equal(positionsOf(two),two,"the panel finds its positions without a grip");const three=made({selectFirst:true});assert.equal(positionsOf(three),three.grip);
});
test("sliding reaches every position and the way back, and stops at both ends",()=>{
  for(const {id,grip} of grips.filter(c=>c.grip.positions&&!/cutoff/.test(c.id))){
    const s=powered(),last=grip.positions.length-1,first=grip.position(s);
    turnControl(s,id,-99);assert.equal(grip.position(s),0,id);assert.equal(turnControl(s,id,-1),"已經到底");assert.equal(grip.position(s),0,id+" must not go round");
    for(let i=1;i<=last;i++){turnControl(s,id,1);assert.equal(grip.position(s),i,id);}
    turnControl(s,id,1);assert.equal(grip.position(s),last,id);
    turnControl(s,id,first-last);assert.equal(grip.position(s),first,id);
  }
});
test("dimmers and FCU knobs stop at their ends; the heading goes round",()=>{
  for(const {id,grip} of grips.filter(c=>!c.grip.positions)){
    const s=powered();if(grip.room(s)[0]===Infinity)continue;
    for(const way of [-1,1]){for(let i=0;i<400;i++)turnControl(s,id,way);const end=grip.value(s);assert.equal(roomOf(grip,s)[way<0?0:1],0,id);turnControl(s,id,way*10);assert.equal(grip.value(s),end,id);}
  }
  const s=powered();turnControl(s,"hdg_sel",-1);assert.equal(controlById("hdg_sel").grip.value(s),"359");turnControl(s,"hdg_sel",10);assert.equal(s.heading,9);
  assert.match(turnControl(initialState(),"hdg_sel",1),/無 AC/);
  turnControl(s,"spd-sel",10);assert.equal(s.speed,260);s.altitude=100;turnControl(s,"alt-sel",1);assert.equal(s.altitude,1000);turnControl(s,"alt-sel",-1);assert.equal(s.altitude,100);
});
test("ENG MASTER moves between OFF and ON and asks the ground crew like the button of the panel",()=>{
  for(const id of ["Lcutoff","Rcutoff"]){
    const {grip}=controlById(id),s=powered(),panel=structuredClone(s);
    const on=grip.positions.indexOf("ON"),way=on||-1; // whichever end ON is at
    assert.equal(grip.positions[1-on],"OFF");assert.equal(turnControl(s,id,way),operate(panel,id));assert.deepEqual({...s,sweep:0},{...panel,sweep:0},"the same rule");
    assert.equal(selectPosition(s,id,grip.position(s)),"已在這個位置");
    assert.equal(grip.position(s),on);turnControl(s,id,-way);assert.equal(grip.position(s),1-on);
  }
});
test("the next step is taken after six tenths, and does not flicker back",()=>{
  const slide=createSlide({...RIGHT,pixels:10},0,0),room=[Infinity,Infinity];
  assert.equal(slide.to(5.9,0,room),0);assert.equal(slide.to(6.1,0,room),1);assert.equal(slide.to(5.5,0,room),0);assert.equal(slide.to(4.5,0,room),0,"a small slip while lifting");
  assert.equal(slide.to(3.9,0,room),-1);assert.equal(slide.to(30,0,room),3);assert.equal(slide.to(-30,0,room),-6);
  assert.equal(DETENT,.6);
});
test("past the end nothing is saved up: turning back answers at once",()=>{
  const slide=createSlide({...RIGHT,pixels:10},0,0);
  assert.equal(slide.to(40,0,[0,2]),2);assert.equal(slide.to(500,0,[2,0]),0);assert.equal(slide.to(493,0,[2,0]),-1);
});
test("a knob turns up to the right and upwards, in the direction taken first",()=>{
  const {grip}=controlById("hdg_sel"),selector=controlById("eng_mode").grip;
  assert.deepEqual(slideAxis(grip,null,12,-5),{x:1,y:0,pixels:KNOB_STEP_PX});assert.deepEqual(slideAxis(grip,null,3,-12),{x:0,y:-1,pixels:KNOB_STEP_PX});
  assert.equal(slideAxis(selector,null,12,0).pixels,POSITION_STEP_PX);
  const up=createSlide(slideAxis(grip,null,0,-12),0,0);assert.equal(up.to(200,-28,[9,9]),2);
});
test("a lever follows its own movement on the screen",()=>{
  const {grip}=controlById("FlapsLever");
  assert.deepEqual(slideAxis(grip,{x:0,y:200},12,0),{x:0,y:1,pixels:50});assert.equal(slideAxis(grip,{x:0,y:40},0,0).pixels,POSITION_STEP_PX,"never finer than a finger");
});
test("one notch of the wheel is one step, a touchpad needs some way",()=>{
  const wheel=createWheel(),knob={y:-1},lever={y:1};
  assert.equal(wheel(-100,knob),1);assert.equal(wheel(100,knob),-1);assert.equal(wheel(100,lever),1);
  assert.equal(wheel(20,knob),0);assert.equal(wheel(20,knob),0);assert.equal(wheel(20,knob),-1);
});
test("steps stay within what is left",()=>{
  assert.equal(withinRoom(5,[0,2]),2);assert.equal(withinRoom(-5,[3,2]),-3);
  const s=powered();assert.equal(turnGrip(controlById("FlapsLever").grip,s,-1),"已經到底");
});
