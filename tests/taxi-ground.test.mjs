// SPDX-License-Identifier: GPL-2.0-only
// The ground beside the painted line: pavement, solid things and holding markings, compared with what is drawn.
import test from "node:test";
import assert from "node:assert/strict";
import {noseWheelOf} from "../src/aircraft-size-logic.mjs";
import {layoutPavement,roomAt} from "../src/pavement-logic.mjs";
import {solidPoints} from "./baked-airport-kit.mjs";
import {beyondHolding,clearance,legsOnPavement,onPavement,SOLIDS,solidsNow} from "../src/taxi-ground-logic.mjs";
import {between,directionAt,nearestOnLine,nextTurn,noseLine} from "../src/taxi-line-logic.mjs";
import {ourRoute,poseAt} from "../src/tow-route-logic.mjs";

const {route}=ourRoute();
test("the pavement is the one that is drawn",()=>{
  const layout=layoutPavement();let on=0;
  for(let i=0;i<4000;i++){
    const u=1000+(i*7.31)%640,v=-40+(i*13.77)%600,room=roomAt(layout,u,v);
    if(Math.abs(room)>.01)assert.equal(onPavement(u,v),room>0,u+" "+v);on+=room>0;
  }
  assert.ok(on>500);assert.equal(onPavement(1,0),true);assert.equal(onPavement(500,60),false);
});
test("the whole way of the demonstration is on pavement, clear of everything solid, and stops before the marking",()=>{
  let least=99,where="";
  for(let way=route.pushEnd;way<=route.end;way+=1){
    const pose=poseAt(route,way,{});assert.equal(legsOnPavement(pose),3,"at "+way);
    const {metres,what}=clearance(pose,solidsNow(way));if(metres<least){least=metres;where=what+" at "+way;}
    if(way<=route.hold)assert.equal(beyondHolding(pose),"");
  }
  assert.ok(least>3,least+" "+where);
  assert.equal(beyondHolding(poseAt(route,route.hold+12,{})),"W");assert.equal(beyondHolding({u:1232,v:100,heading:-Math.PI/2}),"CC");
});
test("something solid is met from every side, and nothing is said to be closer than it is",()=>{
  const {line}=SOLIDS.find(({id})=>id==="stand 90"),ahead={u:line[0][0],v:line[0][1]-25,heading:Math.PI/2};
  assert.ok(clearance({...ahead,v:ahead.v+20},solidsNow(route.end)).metres<=0,"inside each other");
  assert.equal(clearance({u:600,v:0,heading:0},solidsNow(route.end),20).metres,20);
  assert.equal(clearance({u:1398,v:236,heading:0},solidsNow(route.end)).metres<=0,true,"the tractor stays where it is drawn");
});
test("the line knows how far off a nose wheel is, on which side, and what comes next",()=>{
  for(const way of [140,345,700,1200,1640,1800,2050]){
    const pose=poseAt(route,way,{}),[u,v]=noseWheelOf(pose),along=directionAt(way);
    for(const off of [-6,0,6]){
      const at=nearestOnLine([u-Math.sin(along)*off,v+Math.cos(along)*off],route.pushEnd,route.end);
      assert.ok(Math.abs(at.way-way)<.6&&Math.abs(at.off-off)<.1,way+" "+off+" "+JSON.stringify(at));
    }
    assert.ok(Math.abs(between(pose.heading+pose.noseWheel,along))<.01);
  }
  assert.ok(noseLine().turns.length>=4&&noseLine().turns.length<=9,JSON.stringify(noseLine().turns));
  assert.equal(nextTurn(route.pushEnd).side,-1,"from N1 to the left into CC");assert.equal(nextTurn(route.end),undefined);
});
test("everything drawn beside the pavement that a wing could reach is in the table of solid things",()=>{
  // From everywhere on the pavement that is not behind the way of the vehicles; what is there cannot be reached.
  const cells=solidPoints({above:1,box:[60,1620,-60,430]}),solids=solidsNow(route.end),missed=[];let looked=0;
  for(const points of cells.values())for(const [u,v] of points){
    const reachable=[-18,0,18].some(a=>[-18,0,18].some(b=>onPavement(u+a,v+b)));if(!reachable)continue;looked++;
    const near=Math.min(...solids.map(({a,b,radius})=>{const du=b[0]-a[0],dv=b[1]-a[1],t=Math.max(0,Math.min(1,((u-a[0])*du+(v-a[1])*dv)/(du*du+dv*dv||1)));return Math.hypot(u-a[0]-t*du,v-a[1]-t*dv)-radius;}));
    // What lies inside a closed line is behind it.
    const inside=SOLIDS.some(({line})=>line.reduce((is,b,i)=>{const a=line[i-1];return a&&(a[1]>v)!==(b[1]>v)&&u<a[0]+(b[0]-a[0])*(v-a[1])/(b[1]-a[1])?!is:is;},false));
    if(near>1.5&&!inside)missed.push([u.toFixed(0),v.toFixed(0)].join());
  }
  assert.ok(looked>200,looked+"");assert.deepEqual([...new Set(missed)].slice(0,20),[]);
});
