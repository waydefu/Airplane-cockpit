// SPDX-License-Identifier: GPL-2.0-only
// The user steers to the runway: what the aircraft does, what the page says, and what a save keeps.
import test from "node:test";
import assert from "node:assert/strict";
import {OUTER_WHEEL,TURNING_RADII} from "../src/aircraft-size-logic.mjs";
import {haltTaxi,initialDeparture,resumeTaxi,setWeather,startTakeoff,returnToStand} from "../src/departure-logic.mjs";
import {restoreDeparture} from "../src/departure-save-logic.mjs";
import {departureProcedures,needsFrames,timeLimits} from "../src/departure-time-logic.mjs";
import {departureView} from "../src/departure-view-logic.mjs";
import {initialMotion} from "../src/motion-logic.mjs";
import {operate} from "../src/sim.mjs";
import {askByHand,chooseHand,chooseProgram,mayChoose,towBack} from "../src/taxi-control-logic.mjs";
import {beyondHolding,clearance,legsOnPavement} from "../src/taxi-ground-logic.mjs";
import {TAXI_ANSWERS} from "../src/taxi-texts.mjs";
import {roll} from "../src/taxi-hand-logic.mjs";
import {atStage,follower,moving,until,wait} from "./motion-kit.mjs";
import {byHand,driver,first,off,place,route} from "./taxi-kit.mjs";

test("who does not choose sees the demonstration exactly as before",()=>{
  const {s}=first;assert.equal(s.motion.driver,"route");assert.equal(initialDeparture().byHand,false);
  const view=departureView(s);assert.match(view.who,/^示範程式操作$/);assert.deepEqual([view.main.does,view.third.label],["halt","手動滑行"]);
  assert.equal(askByHand(s,{power:1}),false,"the controls do nothing before that");
});
test("who steers keeps one button on the way: stop, and it does stop; the choice that was made is folded away",()=>{
  const keys=s=>{const v=departureView(s);return [v.main,v.second,v.third].map(b=>b?.does||"").join()+"/"+v.more.map(b=>b.does).join();};
  const led=byHand(700),{s:auto}=led;led.user=null;chooseProgram(auto);wait(led,20);assert.equal(keys(auto),"halt,,byHand/");
  assert.equal(chooseHand(auto),TAXI_ANSWERS.soon);assert.equal(keys(auto),"halt,,/byProgram","chosen, the demonstration still steers");
  const flight=byHand(700,{speed:4}),{s}=flight;askByHand(s,{power:1});wait(flight,2);assert.equal(keys(s),"halt,,/byProgram");
  haltTaxi(s);assert.equal(keys(s),"resumeTaxi,,/byProgram");wait(flight,20);assert.equal(s.motion.groundSpeed,0,"with the thrust still asked for");assert.equal(keys(s),"resumeTaxi,,/stand,byProgram");
  resumeTaxi(s);wait(flight,15);assert.ok(s.motion.groundSpeed>1);
  askByHand(s,{brake:1});wait(flight,8);assert.equal(keys(s),",,/stand,byProgram","braked to a stop there is nothing to stop");
  chooseProgram(s);assert.equal(keys(s),"halt,,byHand/");haltTaxi(s);wait(flight,20);assert.equal(keys(s),"resumeTaxi,,byHand/stand");
  const stuck=byHand(700,{speed:7});askByHand(stuck.s,{steer:.6});wait(stuck,1);haltTaxi(stuck.s);wait(stuck,30);
  Object.assign(stuck.s.motion,{trouble:"grass",groundSpeed:0});assert.equal(keys(stuck.s),"towBack,,/stand,byProgram","going on does not help there");
});
test("who has pressed stop on the runway is not taken off with: only a press begins the take-off",()=>{
  const flight=byHand(),{s}=flight,follow=flight.user;let pressed=false;
  flight.user=(x,seconds)=>{follow(x,seconds);if(x.motion.driver==="hand"&&mayChoose(x)&&!pressed)driver(x);if(x.departure.stage==="liningUp"&&!pressed&&x.motion.u>70&&Math.cos(x.motion.heading)>.9995&&Math.abs(x.motion.v)<1){pressed=true;haltTaxi(x);askByHand(x,{steer:0,power:0});}};
  until(flight,atStage("liningUp"),1200);wait(flight,400);assert.ok(pressed);
  assert.equal(s.departure.stage,"lineUp");assert.deepEqual([s.departure.held,s.departure.stoppedByUser],[true,false]);
  assert.deepEqual([s.motion.groundSpeed,departureView(s).main.does,departureView(s).second],[0,"lineUp",null]);
  startTakeoff(s);assert.equal(s.departure.stage,"takeoff");
});
test("stopped while it is turned the wrong way: going on comes before the tow, after a reload as well",()=>{
  const flight=byHand(700),{s}=flight;s.motion.heading+=Math.PI;
  assert.equal(departureView(s).main.does,"towBack","nobody has pressed stop");haltTaxi(s);
  const shown=departureView(s);assert.equal(shown.main.does,"resumeTaxi");assert.doesNotMatch(shown.detail,/拖回黃線/,"it names no button that is not there");
  const next=moving(structuredClone(s));restoreDeparture(next.s,JSON.parse(JSON.stringify(s)),[]);assert.equal(next.s.departure.byHand,true);
  assert.ok(Math.cos(next.s.motion.heading-s.motion.heading)>.99,"it is still turned");assert.equal(departureView(next.s).main.does,"resumeTaxi");
  resumeTaxi(next.s);askByHand(next.s,{power:1});wait(next,15);assert.ok(next.s.motion.groundSpeed>1,"it can go on turning");
});
test("stopped beside something solid: going on comes before the tow where it can be steered away, and only there",()=>{
  const {s}=byHand(700);haltTaxi(s);
  for(const what of ["aircraft","fence","building","thing","stand","people","vehicles","tug"]){
    s.motion.trouble=what;const shown=departureView(s);assert.equal(shown.main.does,"resumeTaxi",what);assert.match(shown.title,/太靠近/);assert.match(shown.detail,/繼續滑行.*另一邊/);assert.doesNotMatch(shown.detail,/拖回黃線/);
  }
  for(const what of ["grass","CC","runway","astray"]){s.motion.trouble=what;assert.equal(departureView(s).main.does,"towBack",what);}
  s.motion.trouble="fence";resumeTaxi(s);assert.equal(departureView(s).main.does,"towBack","who may roll has the tow as before");
  haltTaxi(s);s.motion.driver="join";assert.notEqual(departureView(s).main?.does,"resumeTaxi","the demonstration does not get out of there");
});
test("while it still rolls it brakes, and has not stopped",()=>{
  const {s}=byHand(700,{speed:9});haltTaxi(s);assert.match(departureView(s).title,/煞車中/);assert.doesNotMatch(departureView(s).title,/已停下/);
  s.motion.groundSpeed=0;assert.match(departureView(s).title,/已停下/);
});
test("a whole way to the runway by hand: holding position, clearance, line-up and take-off",()=>{
  const flight=byHand(),{s}=flight,follow=flight.user;let widest=0;
  flight.user=(x,seconds)=>{follow(x,seconds);if(x.motion.driver==="hand"&&mayChoose(x)){driver(x);widest=Math.max(widest,Math.abs(off(x.motion)));}};
  until(flight,atStage("holding"),900);assert.equal(beyondHolding(s.motion),"");assert.equal(s.motion.overran,false);
  const waits=place(s.motion);wait(flight,3);assert.deepEqual(place(s.motion),waits,"nothing moves before the clearance");
  until(flight,atStage("liningUp"),60);until(flight,atStage("lineUp"),400);assert.ok(widest<4,"off the line "+widest);
  assert.ok(Math.abs(s.motion.v)<1.5);assert.equal(s.departure.byHand,false);
  startTakeoff(s);const v=s.motion.v;wait(flight,1);assert.ok(Math.abs(s.motion.v-v)<.02,"standing it does not slide sideways");
  until(flight,x=>x.motion.height>100,120);assert.ok(Math.abs(s.motion.v)<.01);
});
test("thrust comes from the engines, brakes stop, and idle alone does not set it moving",()=>{
  const flight=byHand(),{s}=flight;wait(flight,5);assert.equal(s.motion.groundSpeed,0);
  askByHand(s,{power:1});wait(flight,1);assert.equal(s.motion.groundSpeed,0,"the engines have to speed up first");
  wait(flight,14);const fast=s.motion.groundSpeed;assert.ok(fast>1.5&&s.engines[0].n1>35&&s.engines[0].n1<=40.1,fast+" "+s.engines[0].n1);
  askByHand(s,{power:0});wait(flight,6);assert.ok(s.motion.groundSpeed>1.5,"it rolls on");
  askByHand(s,{brake:1});wait(flight,3);assert.deepEqual([s.motion.groundSpeed,s.motion.phase],[0,"standing"]);
});
test("turns are as wide as published for the angle of the nose wheel, and wider when it is too fast",()=>{
  for(const [degrees,,left] of [TURNING_RADII[0],TURNING_RADII[5],TURNING_RADII.at(-1)]){
    const m={u:0,v:0,heading:0,noseWheel:degrees*Math.PI/180};for(let i=0;i<20000&&m.heading<Math.PI;i++)roll(m,.01,1,false);
    assert.ok(Math.abs(m.v/2-(left-OUTER_WHEEL))<.15,degrees+": "+m.v/2+" "+left);
  }
  const turn=(speed,wet)=>{const m={u:0,v:0,heading:0,noseWheel:.9},slides=roll(m,1,speed,wet);return [m.heading,slides];};
  assert.equal(turn(3,false)[1],false);assert.equal(turn(8,false)[1],true);assert.ok(turn(8,false)[0]<turn(3,false)[0]/1.5&&turn(8,true)[0]<turn(8,false)[0]);
});
test("off the pavement it gets stuck and says so; towing it back is a jump that is announced",()=>{
  const flight=byHand(700,{speed:7}),{s}=flight;askByHand(s,{steer:.6});until(flight,x=>x.motion.groundSpeed===0,30);
  assert.equal(s.motion.trouble,"grass");assert.ok(legsOnPavement(s.motion)<3);assert.ok(Math.abs(off(s.motion))<40);
  askByHand(s,{steer:0,power:1});const stuck=place(s.motion);wait(flight,20);assert.deepEqual(place(s.motion),stuck);
  assert.match(chooseProgram(s),/接不回黃線.*鋪面.*拖回黃線/);assert.equal(s.motion.driver,"hand","nothing has changed");
  const view=departureView(s);assert.match(view.title,/離開鋪面/);assert.deepEqual([view.main.does,view.second,view.more.map(b=>b.does)],["towBack",null,["stand","byProgram"]]);
  assert.match(towBack(s),/省略/);assert.deepEqual([s.motion.trouble,s.motion.groundSpeed,legsOnPavement(s.motion)],["",0,3]);assert.ok(Math.abs(off(s.motion))<.1);
  askByHand(s,{power:1});wait(flight,15);assert.ok(s.motion.groundSpeed>1);
  assert.equal(chooseProgram(s),TAXI_ANSWERS.givenJoin);until(flight,atStage("holding"),900);
});
test("parking brake, a stopped engine and going on work as before; time is real; standing hands off need no pictures",()=>{
  const flight=byHand(700,{speed:4}),{s}=flight;assert.deepEqual(timeLimits(s),[{most:1,why:"hand"}]);assert.deepEqual(departureProcedures(s),[]);assert.equal(needsFrames(s),true);
  operate(s,"ParkBrk");wait(flight,12);assert.equal(s.motion.groundSpeed,0);askByHand(s,{power:1});wait(flight,10);assert.equal(s.motion.groundSpeed,0);
  askByHand(s,{power:0});operate(s,"ParkBrk");wait(flight,20);assert.equal(needsFrames(s),false);askByHand(s,{power:.8});assert.equal(needsFrames(s),true);wait(flight,12);assert.ok(s.motion.groundSpeed>1);
  returnToStand(s);assert.deepEqual(s.motion,initialMotion());assert.equal(s.departure.byHand,false);
});
test("wet pavement holds less",()=>{
  const wide=wet=>{const flight=byHand(700,{speed:7}),{s}=flight;if(wet)setWeather(s.departure,"rain");askByHand(s,{brake:.6});wait(flight,1.5);return s.motion.groundSpeed;};
  assert.ok(wide(true)>wide(false)+.3);
});
test("a save keeps the place beside the line and who steers, and believes no place where it could not stand",()=>{
  const flight=byHand(700,{speed:3}),{s}=flight;askByHand(s,{steer:.25});wait(flight,2);askByHand(s,{steer:0,brake:.6});wait(flight,8);
  assert.ok(Math.abs(off(s.motion))>.5&&legsOnPavement(s.motion)===3);
  const load=change=>{const raw=JSON.parse(JSON.stringify(s)),dropped=[];change?.(raw);const next=moving(structuredClone(s));restoreDeparture(next.s,raw,dropped);next.user=follower();return {next,x:next.s,dropped};};
  const {next,x,dropped}=load();assert.deepEqual(dropped,[]);assert.ok(Math.hypot(x.motion.u-s.motion.u,x.motion.v-s.motion.v)<1e-6);
  assert.deepEqual([x.motion.driver,x.departure.byHand,x.departure.stoppedByUser],["hand",true,true]);
  askByHand(x,{power:1});wait(next,15);assert.equal(x.motion.groundSpeed,0);resumeTaxi(x);askByHand(x,{power:1});wait(next,15);assert.ok(x.motion.groundSpeed>1);
  for(const bad of [{u:NaN},{u:9e9},{v:-300},{heading:"x"},{u:1303,v:262},{u:200,v:60}]){
    const r=load(raw=>Object.assign(raw.motion,bad));assert.deepEqual(r.dropped,[".motion.place"],JSON.stringify(bad));assert.ok(Math.abs(off(r.x.motion))<.1);
  }
  const auto=load(raw=>{raw.departure.byHand=false;});assert.equal(auto.x.motion.driver,"join");resumeTaxi(auto.x);until(auto.next,atStage("holding"),900);
});
