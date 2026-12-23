// SPDX-License-Identifier: GPL-2.0-only
// The ear and the eye: what is heard of wheels and struts comes when the picture shows it, and at the same metres.
import test from "node:test";import assert from "node:assert/strict";
import {createAirframeMotion,flightOf} from "../src/airframe-motion-logic.mjs";
import {flightEvents,readFlight,roadHits} from "../src/flight-sounds-logic.mjs";
import {advanceMotion} from "../src/motion-logic.mjs";
import {advance} from "../src/sim.mjs";
import {outsideViews} from "../src/views-outside.mjs";
import {placeNumber} from "../src/audio-samples.mjs";
import {windAt} from "../src/wind-logic.mjs";
import {STEP,landingCourse} from "./landing-course.mjs";
import {rolling} from "./motion-kit.mjs";

/** Reads a ride with both modules, step by step: {eye: events of the movement, ear: of the sound}, each {what, at}. */
function watch(s,step,seconds){
  const motion=createAirframeMotion(),flight={},eye=[],ear=[];let a=readFlight(s),b={};
  for(let t=0;t<seconds;t+=STEP){
    if(step(t)===false)break;
    for(const {kind,wheels,at} of motion.update(flightOf(s,flight),t,windAt("clear",t)).events)eye.push({what:kind+" "+wheels,at});
    readFlight(s,"clear",b);flightEvents(a,b,what=>ear.push({what,at:t}));[a,b]=[b,a];
  }
  return {eye,ear};
}
const only=(list,what)=>{const found=list.filter(e=>e.what===what);assert.equal(found.length,1,what);return found[0].at;};
test("the tyres are heard to touch and to leave when they are seen to",()=>{
  const land=landingCourse({sink:1.2}),down=watch(land.s,()=>land.step(),90);
  assert.ok(Math.abs(only(down.eye,"touchdown main")-only(down.ear,"touchMain"))<=2*STEP);
  const {s}=rolling(64000);let k=0;
  const up=watch(s,()=>{advanceMotion(s,STEP);if(++k%12===0)advance(s,.24);},60);
  assert.ok(Math.abs(only(up.eye,"liftOff main")-only(up.ear,"strutOut"))<=2*STEP);
});
test("a joint is heard where the wheels are seen to cross it",()=>{
  const flight={rolled:100,speed:5,airspeed:5,indicated:5,height:0,sink:0,pitch:0,pitchRate:0,lift:0,spoilers:0,flaps:0,n1:[20,20],heading:90,pavement:"slabs"};
  const motion=createAirframeMotion(),wind=windAt("clear",0),eye=[];
  for(let t=0;t<=12;t+=.02){flight.rolled=100+5*t;for(const {kind,wheels,at} of motion.update(flight,t,wind).events)if(kind==="joint")eye.push([wheels,100+5*at]);}
  const f={down:true,ground:5,runway:false,backwards:false},ear=roadHits(f,100,160).filter(h=>h.sound==="joint").map(({at,wheel})=>[wheel?"main":"nose",at]);
  const sorted=list=>list.sort((x,y)=>x[1]-y[1]);assert.equal(ear.length,eye.length);assert.ok(ear.length>15);sorted(eye);
  sorted(ear).forEach(([wheels,at],i)=>{assert.equal(wheels,eye[i][0]);assert.ok(Math.abs(at-eye[i][1])<.01);});
});
test("every outside view has an ear, and the window of the cabin has that of the cabin",()=>{
  for(const [id,{ear}] of Object.entries(outsideViews))assert.equal(placeNumber(ear),id==="outCabin"?2:1,id);
});
