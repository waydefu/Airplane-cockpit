// SPDX-License-Identifier: GPL-2.0-only
// What an independent review found after the first version of taxiing by hand: each of these really happened.
import test from "node:test";
import assert from "node:assert/strict";
import {noseWheelOf,parkedAt,pointOf} from "../src/aircraft-size-logic.mjs";
import {OUR_STAND,RUNWAY} from "../src/airport-logic.mjs";
import {haltTaxi,resumeTaxi,setWeather} from "../src/departure-logic.mjs";
import {restoreDeparture} from "../src/departure-save-logic.mjs";
import {departureView} from "../src/departure-view-logic.mjs";
import {CREW,placePerson} from "../src/ground-crew-logic.mjs";
import {VEHICLE_IDS,placeVehicle} from "../src/ground-layout.mjs";
import {MAIN_X} from "../src/scene-frame-logic.mjs";
import {askByHand,chooseHand,chooseProgram} from "../src/taxi-control-logic.mjs";
import {clearance,legsOnPavement,solidsNow} from "../src/taxi-ground-logic.mjs";
import {nearestOnLine} from "../src/taxi-line-logic.mjs";
import {TAXI_ANSWERS} from "../src/taxi-texts.mjs";
import {poseAt} from "../src/tow-route-logic.mjs";
import {newPersonPlace,TUG_CREW} from "../src/tug-crew-logic.mjs";
import {newTugPlace,tugPlan} from "../src/tug-logic.mjs";
import {TAKEN_OVER} from "../src/tug-people-logic.mjs";
import {wait} from "./motion-kit.mjs";
import {HOLD,byHand,first,off,route} from "./taxi-kit.mjs";

const at=(u,v,heading,noseWheel=0)=>{const flight=byHand(600,{u,v,heading,noseWheel});flight.s.motion.furthest=600;flight.user=null;return flight;};
/** The demonstration steers for so long: at every step on pavement, and never near anything solid. */
function goesWell(flight,seconds,least=1.5){
  let i=0;wait(flight,seconds,({motion:m})=>{
    if(++i%5)return;assert.equal(legsOnPavement(m),3,"off the pavement at "+[m.u,m.v].map(Math.round));
    const {metres,what}=clearance(m,solidsNow(m.furthest),3);assert.ok(metres>=least,metres.toFixed(2)+" m to "+what);
  });
}

test("what the demonstration has tried out is what it then does: a refusal, or a way that is clear and on pavement",()=>{
  for(const from of [[1424.978,331.876,1.88513],[1247.601,291.379,-1.92144,.34686],[1245.346,277.921,-2.39614,-.12822],[1386.537,367.145,-1.64822,1.01181]]){
    const flight=at(...from);chooseProgram(flight.s);if(flight.s.motion.driver==="join")goesWell(flight,70,2);
  }
});
test("the demonstration too stops before it touches anything or leaves the pavement for good, says so, and there is a way on",()=>{
  // Turned round under way, as no trial has foreseen it: it steers straight at a parked aircraft.
  const flight=byHand(300),{s}=flight;flight.user=null;assert.equal(chooseProgram(s),TAXI_ANSWERS.givenJoin);
  Object.assign(s.motion,{u:1306,v:223,heading:Math.PI/2,noseWheel:0,groundSpeed:2});assert.ok(clearance(s.motion,solidsNow(300),9).metres>2);
  let least=99;wait(flight,40,x=>{least=Math.min(least,clearance(x.motion,solidsNow(x.motion.furthest),9).metres);});
  assert.ok(least>=.5,least+"");
  assert.equal(s.motion.trouble,"aircraft");assert.equal(s.motion.groundSpeed,0);const view=departureView(s);assert.match(view.title,/太靠近/);assert.match(view.detail,/手動滑行/);assert.equal(view.main.does,"towBack");
  assert.equal(chooseHand(s),TAXI_ANSWERS.taken);assert.equal(s.motion.trouble,"");
  const grass=byHand(700),m=grass.s.motion;grass.user=null;chooseProgram(grass.s);Object.assign(m,{v:m.v-30,groundSpeed:3});
  wait(grass,10);assert.equal(m.trouble,"grass");assert.equal(m.groundSpeed,0);assert.equal(departureView(grass.s).main.does,"towBack");
});
test("a stop and a save on the way back to the line change nothing about that",()=>{
  for(const [way,side,turned] of [[250,-4,-.3],[700,-5,.4],[1300,5,-.3]]){
    const pose=poseAt(route,way,{}),flight=byHand(way,{u:pose.u-Math.sin(pose.heading)*side,v:pose.v+Math.cos(pose.heading)*side,heading:pose.heading+turned}),{s}=flight;flight.user=null;
    chooseProgram(s);assert.equal(s.motion.driver,"join");goesWell(flight,14);haltTaxi(s);goesWell(flight,8);resumeTaxi(s);goesWell(flight,6);
    const raw=JSON.parse(JSON.stringify(s)),dropped=[];restoreDeparture(s,raw,dropped);setWeather(s.departure,"clear");resumeTaxi(s);assert.deepEqual(dropped,[]);goesWell(flight,30);assert.ok(Math.abs(off(s.motion))<.5);
  }
});
test("everything that is drawn at the stand we have left is solid: vehicles, people, tractor and bar",()=>{
  const stand=parkedAt(OUR_STAND),here=(x,z)=>pointOf(stand,MAIN_X-x,-z),plan=tugPlan(OUR_STAND),things=[];
  for(const id of VEHICLE_IDS)if(id!=="tug"){const {x,z}=placeVehicle(id,null,{});things.push([id,...here(x,z)]);}
  CREW.forEach(({id},i)=>{if(TAKEN_OVER.includes(id))return;const p={};placePerson(i,first.s,0,p);if(p.visible)things.push([id,...here(p.x,p.z)]);});
  for(const who of TUG_CREW){const p=newPersonPlace();plan.placeCrew(who,"taxi",300,450,0,p);assert.ok(!p.gone);things.push([who,p.u,p.v]);}
  const tug=plan.place("taxi",0,1000,newTugPlace("bar"));things.push(["tractor",tug.u,tug.v],["bar",tug.bar.u,tug.bar.v]);
  assert.ok(things.length>=20);
  // The people of the push-back go away in the end, see tug-crew-leaves-logic.mjs.
  for(const way of [450,1000,HOLD])for(const [id,u,v] of things)if(way===450||!TUG_CREW.includes(id))assert.ok(clearance({u,v:v-1,heading:0},solidsNow(way)).metres<=0,id+" at "+way);
});
test("back to the stand we came from: stopped before the people and the tractor that wait there, not through them",()=>{
  const plan=tugPlan(OUR_STAND),tug=plan.place("taxi",0,1000,newTugPlace("bar")),man=newPersonPlace();plan.placeCrew("rightWatcher","taxi",300,330,0,man);
  // Towards the person along the taxiway, the wing would take him; towards the tractor from the other side, behind the people.
  for(const [from,[u,v],what,furthest] of [[[1330,man.v-12,0],[man.u,man.v],"people",330],[[1440,233,Math.PI],[tug.bar.u,tug.bar.v],"tug",1000]]){
    const flight=at(...from),{s}=flight;s.motion.furthest=furthest;assert.equal(legsOnPavement(s.motion),3);askByHand(s,{power:.8});
    wait(flight,60);assert.equal(s.motion.trouble,what);assert.equal(s.motion.groundSpeed,0);assert.ok(clearance({...s.motion},[{a:[u,v],b:[u,v],radius:0,what}],9).metres>1);assert.match(departureView(s).title,/推機人員|航機拖車/);
  }
});
test("facing the way it came from, it is told so, and left and right are those of the pilot",()=>{
  const pose=poseAt(route,1300,{}),flight=byHand(1300,{u:pose.u-Math.sin(pose.heading)*6,v:pose.v+Math.cos(pose.heading)*6,heading:pose.heading+Math.PI,speed:2}),{s}=flight;flight.user=null;
  const view=departureView(s);assert.match(view.title,/反方向/);assert.doesNotMatch(view.title,/修正/);assert.doesNotMatch(view.moving,/還有/);assert.match(view.moving,/偏左 6 公尺/);
  s.motion.groundSpeed=0;assert.equal(departureView(s).main.does,"towBack");
});
test("“back to the line” is only said until it is there",()=>{
  const pose=poseAt(route,400,{}),flight=byHand(400,{u:pose.u+3,v:pose.v,speed:2}),{s}=flight;flight.user=null;chooseProgram(s);
  assert.match(departureView(s).who,/開回黃線/);wait(flight,60);assert.ok(Math.abs(off(s.motion))<.3);assert.equal(departureView(s).who,"示範程式操作");
});
test("however fast it comes, in the rain too, no wheel gets onto the runway without a clearance",()=>{
  for(const wet of [false,true])for(const [u,v,speed] of [[1232.5,190,16],[1232.5,130,16],[1232.5,200,20]]){
    const flight=byHand(300,{u,v,heading:-Math.PI/2,speed}),{s}=flight;flight.user=null;if(wet)setWeather(s.departure,"rain");askByHand(s,{power:1});
    let least=999;wait(flight,60,x=>{least=Math.min(least,noseWheelOf(x.motion)[1]);});
    assert.equal(s.motion.groundSpeed,0);assert.ok(least>RUNWAY.width/2,(wet?"wet ":"dry ")+speed+": "+least);
  }
});
test("a save keeps how far it has been, so the tractor stays away, and the demonstration looks again whether it can go on",()=>{
  const flight=at(1232.5,230,-Math.PI/2),{s}=flight;s.motion.furthest=700;
  const again=structuredClone(s),dropped=[];restoreDeparture(again,JSON.parse(JSON.stringify(s)),dropped);assert.deepEqual(dropped,[]);assert.equal(again.motion.furthest,700);
  // Saved while the demonstration steered, at a place from where there is no way back to the line: put on the line, and told.
  const raw=JSON.parse(JSON.stringify(byHand(1300,{heading:poseAt(route,1300,{}).heading+Math.PI}).s));raw.motion.driver="join";raw.departure.byHand=false;
  const lost=[];restoreDeparture(again,raw,lost);assert.deepEqual(lost,[".motion.place"]);assert.ok(Math.abs(nearestOnLine(noseWheelOf(again.motion),route.pushEnd,HOLD).off)<.01);
  for(const furthest of [NaN,-5,1e9,"x"]){raw.motion.furthest=furthest;restoreDeparture(again,raw,[]);assert.ok(again.motion.furthest>=again.motion.way&&again.motion.furthest<=again.motion.goal,furthest+"");}
});
