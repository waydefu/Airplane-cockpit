// SPDX-License-Identifier: GPL-2.0-only
// The ground that is ours: enough of it, in time, and not more than needed.
import test from "node:test";
import assert from "node:assert/strict";
import {OUTLINE} from "../src/aircraft-size-logic.mjs";
import {RUNWAY} from "../src/airport-logic.mjs";
import {haltTaxi,returnToStand,startDeparture} from "../src/departure-logic.mjs";
import {routeGoal} from "../src/motion-logic.mjs";
import {isReserved,newReservation,ownReservation} from "../src/reservation-logic.mjs";
import {ourRoute,poseAt} from "../src/tow-route-logic.mjs";
import {atStage,readyToLeave,until,wait} from "./motion-kit.mjs";

const at=(way,out={})=>poseAt(ourRoute().route,way,out);
/** The outline of the aircraft in this pose, 15 m wider. */
const outlineOf=({u,v,heading})=>OUTLINE.map(([ahead,right])=>{
  const far=1+14.9/Math.hypot(ahead,right),x=ahead*far,y=right*far;return [u+x*Math.cos(heading)-y*Math.sin(heading),v+x*Math.sin(heading)+y*Math.cos(heading)];
});
test("the outline with 15 m around it lies on our ground all the way, before the aircraft gets there",()=>{
  const flight=readyToLeave(),{s}=flight,out=newReservation();
  assert.ok([...OUTLINE].every(([ahead,right])=>Math.hypot(ahead,right)+15<=out.radius+1e-9));assert.ok(out.radius<45,"radius "+out.radius);
  startDeparture(s);let looked=0;
  until(flight,atStage("lineUp"),1800,()=>{
    if(looked++%25)return;
    ownReservation(s,out);for(const [u,v] of outlineOf(s.motion))assert.ok(isReserved(out,u,v),s.departure.stage+" at "+s.motion.way);
  });
});
test("the whole part up to the next stop is ours from the moment it is asked for, and free again behind the aircraft",()=>{
  const flight=readyToLeave(),{s}=flight,out=newReservation(),has=way=>{const p=at(way);return isReserved(ownReservation(s,out),p.u,p.v);};
  const [end,hold,line]=["pushEnd","hold","lineUp"].map(routeGoal);
  assert.equal(ownReservation(s,out).count,1,"on the stand only its own place");assert.equal(has(end),false);assert.equal(out.runway,false);
  startDeparture(s);
  for(const id of ["clearing","cabinReady","coupling","askPushback","confirmPush","chocks","brakesOff","pushback"]){until(flight,atStage(id),400);assert.ok(has(end/2)&&has(end),id);assert.equal(has(end+200),false,id);}
  until(flight,atStage("afterStart"),400);assert.equal(has(end+200),false);
  until(flight,atStage("askTaxi"),60);assert.ok(has(end+20)&&has((end+hold)/2)&&has(hold));assert.equal(out.runway,false,"not the runway");
  until(flight,atStage("taxi"),60);wait(flight,150);haltTaxi(s);wait(flight,20);
  assert.equal(has(end+100),false,"behind it is free");assert.ok(has(hold),"a stop gives nothing away");
  flight.s.departure.stoppedByUser=false;until(flight,atStage("askLineUp"),400);
  assert.equal(ownReservation(s,out).count,1);assert.equal(isReserved(out,1300,0),false);
  until(flight,atStage("liningUp"),60);assert.ok(has((hold+line)/2)&&has(line));
  for(const u of [0,1300,RUNWAY.length])assert.ok(isReserved(out,u,0)&&isReserved(out,u,25)&&!isReserved(out,u,-60),"the whole runway");
  assert.equal(isReserved(out,1300,60),false);assert.equal(isReserved(out,1300,60,30),true,"whoever needs more room");
  returnToStand(s);assert.equal(ownReservation(s,out).count,1);assert.equal(isReserved(out,1300,0),false);
});
test("the same lists are filled again, and a reservation is a small thing",()=>{
  const flight=readyToLeave(),{s}=flight,out=newReservation(),{u,v}=out;startDeparture(s);until(flight,atStage("taxi"),900);
  ownReservation(s,out);assert.equal(out.u,u);assert.equal(out.v,v);assert.ok(out.count>250&&out.count<350,"points "+out.count);
  const before=out.count;wait(flight,100);assert.ok(ownReservation(s,out).count<before);
});
