// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {setup} from "./pointer-kit.mjs";
import {initialState} from "../src/sim.mjs";

const at=id=>({hit:()=>id});
const tap=({element},x,y,time=0,more)=>{element.fire("pointerdown",1,x,y,time,more);element.fire("pointerup",1,x,y,time+60,more);};
const rest=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test("a press at one place acts once, also a long one; a drag, a second finger and a lost finger do not",()=>{
  const h=setup({...at("BatteryBtn1"),canvas:{left:10,top:20,width:300,height:200}});let asked=null;
  h.element.fire("pointerdown",1,110,120,0);h.element.fire("pointerup",1,112,121,90,{shiftKey:true});assert.deepEqual(h.log,[["act","BatteryBtn1"]],"Shift changes nothing");h.names();
  h.element.fire("pointerdown",1,110,120,2000);h.element.fire("pointerup",1,110,120,7000);assert.equal(h.names(),"act");
  h.element.fire("pointerdown",1,110,120,1000);h.element.fire("pointerup",1,190,120,1090);
  h.element.fire("pointerdown",1,110,120,8000);h.element.fire("pointerdown",2,150,120,8010);h.element.fire("pointerup",2,150,120,8050);h.element.fire("pointerup",1,110,120,8060);
  h.element.fire("pointerdown",1,110,120,9000);h.element.fire("pointercancel",1,110,120,9010);
  h.element.fire("pointerdown",1,110,120,9100,{pointerType:"mouse",button:2});h.element.fire("pointerup",1,110,120,9150,{pointerType:"mouse",button:2});
  h.world.usable=false;tap(h,110,120,9500);
  assert.equal(h.names(),"");asked=h.asked();assert.ok(asked>=5);
  h.pointer.dispose();assert.deepEqual(Object.keys(h.element.handlers),[]);assert.deepEqual(Object.keys(h.element.page),[]);
});
test("a resting finger shows the name and holds the button down; it comes up when the finger leaves",async()=>{
  const h=setup(at("BatteryBtn1"));h.element.fire("pointerdown",1,100,200,0);assert.equal(h.names(),"");await rest(130);
  assert.deepEqual(h.log,[["tag","BAT 1",100,200],["hold","BatteryBtn1",true]]);h.names();
  h.element.fire("pointermove",1,130,200,300);assert.deepEqual(h.log,[["hold","BatteryBtn1",false]]);h.names();
  h.element.fire("pointerup",1,100,200,400);assert.equal(h.names(),"","moving back does not press");
  h.element.fire("pointerdown",1,100,200,500);await rest(130);h.names();h.element.fire("pointerup",1,100,200,900);
  assert.equal(h.names(),"act","operating it lets it come up, once");
});
test("a crowded button names itself but stays up, comes closer first, and a mouse need not wait",async()=>{
  const near={places:{closer:(id,s,pose,size,x,y)=>[id,x,y]}},h=setup({...at("BatteryBtn1"),...near});
  h.element.fire("pointerdown",1,100,200,0);await rest(130);assert.equal(h.names(),"tag");h.element.fire("pointerup",1,100,200,150);
  assert.deepEqual(h.log,[["closer",["BatteryBtn1",100,200],{x:100,y:200}],["notify","已拉近，再點一次操作"]]);h.names();
  tap(h,100,200,900,{pointerType:"mouse"});assert.equal(h.names(),"act");
  const lever=setup({...at("FlapsLever"),...near});tap(lever,100,200);assert.equal(lever.names(),"ring buzz select","choosing a lever by mistake does no harm");
});
test("a lever is only selected by a tap; then the ring slides it and everything else looks around",()=>{
  const state=initialState(),h=setup({...at("FlapsLever"),state,places:{travel:()=>({x:0,y:200})}});
  tap(h,200,400);assert.equal(h.names(),"ring buzz select");tap(h,200,400,500);assert.equal(h.names(),"","again changes nothing");
  const pose=[...h.pose];
  h.element.fire("pointerdown",1,205,405,1000);h.element.fire("pointermove",1,205,420,1010);h.element.fire("pointermove",1,205,455,1030);
  assert.deepEqual(h.log,[["turn","FlapsLever",1]]);state.flapLever=1;
  h.element.fire("pointermove",1,205,905,1040);assert.deepEqual(h.log.at(-1),["turn","FlapsLever",3],"not past FULL");h.element.fire("pointerup",1,205,905,1050);
  assert.deepEqual([...h.pose],pose,"the picture stands still");h.names();
  h.element.fire("pointerdown",1,230,400,2000);h.element.fire("pointermove",1,250,400,2010);h.element.fire("pointermove",1,300,400,2020);h.element.fire("pointerup",1,300,400,2300);
  assert.equal(h.names(),"");assert.notDeepEqual([...h.pose],pose,"outside the ring the head turns, and the lever stays selected");
});
test("a control that is not selected never moves under a drag, however long the finger rested",async()=>{
  for(const id of ["FlapsLever","hdg_sel","BatteryBtn1","ParkBrk"])for(const wait of [0,130]){
    const h=setup({...at(id),state:initialState()});h.element.fire("pointerdown",1,200,400,0);if(wait)await rest(wait);
    h.element.fire("pointermove",1,230,400,wait+10);h.element.fire("pointermove",1,290,400,wait+20);h.element.fire("pointerup",1,290,400,wait+30);
    assert.ok(!/act|turn|select/.test(h.names()),id);
  }
});
test("tapping elsewhere first puts the bar away, then shows what can be operated, and twice returns to the start",()=>{
  let id="hdg_sel";const h=setup({hit:()=>id,state:initialState()});tap(h,200,400);h.names();id="";
  tap(h,50,50,1000);assert.deepEqual(h.log,[["ring",null],["select",null]]);h.names();
  tap(h,50,50,2000);assert.equal(h.names(),"marks notify");tap(h,60,50,2200);assert.equal(h.names(),"home");tap(h,60,50,2400);assert.equal(h.names(),"marks notify");
  id=null;tap(h,60,50,4000);assert.equal(h.names(),"marks","out of the window there is no part to name");
  id="BatteryBtn1";tap(h,60,50,6000);tap(h,60,50,6150);assert.equal(h.names(),"act act","two taps on a button are two presses");
});
test("the click that browsers send after a touch never comes: the bar may lie under the finger by then",()=>{
  for(const outside of [false,true]){
    const h=setup({...at("hdg_sel"),state:initialState(),outside});let stopped=0;
    for(const cancelable of [true,false])h.element.handlers.touchend({cancelable,preventDefault(){assert.ok(cancelable);stopped++;}});
    assert.equal(stopped,1);
  }
});
test("a part that answers a tap itself keeps the bar and the rings out of it",()=>{
  let id="hdg_sel",answers=true;const asked=[],h=setup({hit:()=>id,state:initialState(),part:(...v)=>{asked.push(v);return answers;}});
  tap(h,200,400);assert.equal(h.names(),"ring buzz select");assert.deepEqual(asked,[],"a control is not asked about");id="";
  tap(h,50,60,1000);tap(h,50,60,1150);tap(h,50,60,1300);assert.equal(h.names(),"","nothing is put away, marked or reset");
  assert.deepEqual(asked,[["結構",50,60],["結構",50,60],["結構",50,60]]);
  for(const [i,sentence] of ["","ISIS：沒有電力"].entries()){ // it only has something to say: the tap goes on like one beside the controls
    const start=3000+i*3000;answers=sentence;tap(h,50,60,start);
    if(!i)assert.equal(h.names(),"ring select");else assert.deepEqual(h.log.splice(0),[["marks",1500],["notify",sentence]]);
    tap(h,50,60,start+1000);assert.match(h.log.at(-1)[1],sentence?/^ISIS/:/僅供檢視/);assert.equal(h.names(),"marks notify");tap(h,50,60,start+1150);assert.equal(h.names(),"home");
  }
  h.pointer.select("hdg_sel");h.names();tap(h,50,60,8000);assert.deepEqual(h.log,[["ring",null],["select",null],["notify","ISIS：沒有電力"]]);h.names();
  id=null;asked.length=0;tap(h,50,60,9000);assert.deepEqual(asked,[],"out of the window there is no part");
});
test("a finger that stops a moving picture presses nothing, but may drag on",()=>{
  const h=setup(at("BatteryBtn1"));h.world.transition=true;tap(h,100,100);assert.equal(h.names(),"");assert.equal(h.world.transition,false);
  tap(h,100,100,500);assert.equal(h.names(),"act");
  const flick=(dx,start)=>{h.element.fire("pointerdown",1,200,400,start);h.element.fire("pointermove",1,215,400,start+16);h.element.fire("pointermove",1,215+dx,400,start+32);h.element.fire("pointerup",1,215+dx,400,start+34);};
  flick(30,1000);assert.ok(h.look.speed>60);tap(h,100,100,1100);assert.equal(h.names(),"","gliding");tap(h,100,100,1300);assert.equal(h.names(),"act");
  flick(30,2000);for(let i=0;i<30;i++)h.look.update(1/60);assert.ok(h.look.speed>0&&h.look.speed<60);tap(h,100,100,2600);assert.equal(h.names(),"act","nearly still counts as still");
  h.world.transition=true;const yaw=h.pose[5];h.element.fire("pointerdown",1,100,100,4000);h.element.fire("pointermove",1,130,100,4010);h.element.fire("pointermove",1,160,100,4020);assert.notEqual(h.pose[5],yaw);
});
test("the wheel turns the selected control inside its ring and zooms everywhere else",()=>{
  const h=setup({...at("hdg_sel"),state:initialState()});tap(h,200,400);h.names();const fov=h.pose[6];
  h.element.fire("wheel",0,205,400,10,{deltaY:-100,deltaMode:0});assert.deepEqual(h.log,[["turn","hdg_sel",1]]);assert.equal(h.pose[6],fov);
  h.element.fire("wheel",0,300,400,20,{deltaY:-100,deltaMode:0});assert.ok(h.pose[6]<fov);
});
test("a hidden page and another view let go of everything",()=>{
  const h=setup({...at("hdg_sel"),state:initialState()});tap(h,200,400);h.names();
  h.element.fire("pointerdown",1,200,400,900);h.element.page.visibilitychange();h.element.fire("pointerup",1,200,400,950);assert.equal(h.names(),"");
  h.element.fire("pointerdown",1,200,400,1000);h.pointer.leave();assert.deepEqual(h.log,[["ring",null],["select",null]]);h.names();h.element.fire("pointerup",1,200,400,1050);assert.equal(h.names(),"");
});
test("outside only taps are read; the picture is moved by OrbitControls",()=>{
  const h=setup({...at("BatteryBtn1"),outside:true}),pose=[...h.pose];tap(h,100,200);assert.deepEqual(h.log,[["outside",100,200]]);h.names();
  h.element.fire("pointerdown",1,100,200,500);h.element.fire("pointermove",1,150,200,510);h.element.fire("pointermove",1,250,200,520);h.element.fire("pointerup",1,250,200,530);
  h.element.fire("wheel",0,100,200,540,{deltaY:300,deltaMode:0});assert.equal(h.names(),"");assert.deepEqual([...h.pose],pose);assert.equal(h.asked(),0);
  h.element.fire("pointerdown",1,100,200,900);h.world.outside=false;h.element.fire("pointerup",1,100,200,950);assert.equal(h.names(),"","the place has changed in between");
});
test("the head turns away when the selected control lies behind the bar",()=>{
  const h=setup({...at("hdg_sel"),state:initialState(),canvas:{top:50},places:{clear:(id,s,[bar,strip],p,size,free)=>bar.top<500?[id,bar.top,strip.top,free]:null}}),bar=top=>({left:0,right:400,top,bottom:top+150}),strip={left:0,right:400,top:750,bottom:850},cover={right:0,bottom:60};
  h.pointer.keepClear([bar(350),strip],cover);assert.equal(h.names(),"","nothing is selected");
  tap(h,200,400);h.names();h.pointer.keepClear([bar(600),strip],cover);assert.equal(h.names(),"");
  h.pointer.keepClear([bar(350),null,strip],cover);assert.deepEqual(h.log,[["turnTo",["hdg_sel",300,700,{left:0,top:0,right:400,bottom:740}]]],"measured on the canvas; what is hidden covers nothing");
  const goal=h.world.goal=Float64Array.from(h.pose),seen=setup({...at("hdg_sel"),state:initialState(),places:{clear:(id,s,box,pose)=>[pose===seen.world.goal]}});
  tap(seen,200,400);seen.names();seen.world.goal=goal;seen.pointer.keepClear([bar(350)],cover);
  assert.deepEqual(seen.log,[["turnTo",[true]]],"while the picture still moves, what counts is where it will be");
});
test("the head turns to a control that somebody is led to, and not without need",()=>{
  const h=setup({places:{clear:(id,s,box,pose,size,free)=>id==="BeaconLtSwtch"?[id,box,pose===h.pose,free]:null}}),free={left:0,top:50,right:400,bottom:300};
  h.pointer.bringIn("BatteryBtn1",free);assert.equal(h.names(),"");h.pointer.bringIn("BeaconLtSwtch",free);assert.deepEqual(h.log,[["turnTo",["BeaconLtSwtch",null,true,free]]],"nothing gets selected");
});
test("the picture is in hand while a finger is down and while a control is selected",()=>{
  const h=setup({...at("hdg_sel"),state:initialState()});assert.equal(h.pointer.inHand,false);
  h.element.fire("pointerdown",1,200,400,0);assert.equal(h.pointer.inHand,true,"a finger is down");
  h.element.fire("pointerup",1,200,400,50);assert.equal(h.pointer.inHand,true,"the control is selected");
  h.pointer.select(null);assert.equal(h.pointer.inHand,false);
  h.element.fire("pointerdown",1,100,100,900);h.element.fire("pointermove",1,180,100,950);assert.equal(h.pointer.inHand,true,"looking around");
  h.element.fire("pointerup",1,180,100,1000);assert.equal(h.pointer.inHand,false);
});
