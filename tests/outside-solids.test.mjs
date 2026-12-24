// SPDX-License-Identifier: GPL-2.0-only
// The outside camera and what stands along the way of the aircraft: buildings and parked aircraft, as they are really drawn.
import test from "node:test";
import assert from "node:assert/strict";
import {clampFollowing,fitPose,GROUND_LEVEL,HULL} from "../src/outside-logic.mjs";
import {BUILDINGS,PARKED_AIRCRAFT} from "../src/outside-solids-logic.mjs";
import {outsideViews} from "../src/views-outside.mjs";
import {poseMatrix,poseOf} from "../src/pose-logic.mjs";
import {routeGoal,standingAt} from "../src/motion-logic.mjs";
import {fromScene,solidPoints} from "./baked-airport-kit.mjs";
import {BUILDINGS as DRAWN} from "../scripts/airport-plan.mjs";

const REACH=60,CENTRE=[15,0,0],END=routeGoal("lineUp"),FENCE=2.75; // the fence, 2.7 m of wire, is no building
const apply=(m,p)=>[0,1,2].map(i=>m[i]*p[0]+m[i+4]*p[1]+m[i+8]*p[2]+m[i+12]);
/** The other way round: the matrices only turn and move. */
const back=m=>{const o=[m[12],m[13],m[14]],r=[m[0],m[4],m[8],0,m[1],m[5],m[9],0,m[2],m[6],m[10],0];return [...r,...[0,1,2].map(i=>-(r[i]*o[0]+r[i+4]*o[1]+r[i+8]*o[2])),1];};
const shipAt=way=>{const m=[...poseMatrix(poseOf(standingAt(way,END)),new Float64Array(16))];return {toScene:{elements:m},toShip:{elements:back(m)},toFrame:{elements:back(m)}};};
const toHull=p=>Math.min(...HULL.map(([a,b,radius])=>{
  const d=b.map((x,i)=>x-a[i]),k=Math.max(0,Math.min(1,p.reduce((s,x,i)=>s+(x-a[i])*d[i],0)/d.reduce((s,x)=>s+x*x,0)));
  return Math.hypot(...p.map((x,i)=>x-a[i]-d[i]*k))-radius;
}));
/** Inside an outline [[u, v], …]. */
const within=(line,[u,v])=>line.reduce((is,[a,b],i)=>{const [c,d]=line[(i+1)%line.length];return (b>v)!==(d>v)&&u<a+(c-a)*(v-b)/(d-b)?!is:is;},false);
/** The name of what a place of the scene lies in, or "". */
function inside(p){
  const [u,v,h]=fromScene(...p),house=DRAWN.find(b=>h<b.height&&within(b.outline,[u,v]));
  return house?house.id:PARKED_AIRCRAFT.some(a=>toHull(apply(a.toShip.elements,p))<-.02)?"a parked aircraft":"";
}
let seed=11;const random=()=>(seed=seed*16807%2147483647)/2147483647;
/** A place the user can turn or pull the camera to, in the frame of the aircraft. */
function anywhere(){
  const a=random()*2*Math.PI,e=random()*.5,r=REACH*Math.sqrt(random());
  return [CENTRE[0]+Math.cos(a)*Math.cos(e)*r,Math.sin(e)*r-2,Math.sin(a)*Math.cos(e)*r];
}

test("nowhere on the way does the outside camera get into a building or a parked aircraft",()=>{
  const led=new Set();
  for(let way=0;way<=END;way+=5){
    const ship=shipAt(way);
    for(let i=0;i<500;i++){
      const p=anywhere(),was=inside(apply(ship.toScene.elements,p));if(was)led.add(was);
      clampFollowing(p,[],ship,ship);const now=apply(ship.toScene.elements,p);
      assert.equal(inside(now),"",`at ${way} m, before in: ${was||"nothing"}`);
      assert.ok(toHull(p)>-.02,"in our own aircraft at "+way);assert.ok(now[1]>=GROUND_LEVEL+.79,"too low at "+way);
      assert.ok(Math.hypot(...p.map((x,k)=>x-CENTRE[k]))<=REACH+.6,"too far at "+way);
    }
  }
  assert.ok(led.size>=5,"the places tried do not lead into anything any more: "+[...led]);
});
test("everything drawn that the camera can come near is in the table",()=>{
  const missed=[],wheels=[];for(let way=0;way<=END;way+=5)wheels.push(standingAt(way,END));
  const all=k=>wheels.map(m=>m[k]),cells=solidPoints({above:FENCE,box:[Math.min(...all("u"))-REACH,Math.max(...all("u"))+REACH,Math.min(...all("v"))-REACH,Math.max(...all("v"))+REACH]});
  for(const p of [...cells.values()].flat()){
    if(!wheels.some(m=>Math.hypot(p[0]-m.u,p[1]-m.v)<REACH))continue;
    const house=BUILDINGS.some(b=>{const l=Math.hypot(b.to[0]-b.from[0],b.to[1]-b.from[1]),c=(b.to[0]-b.from[0])/l,s=(b.to[1]-b.from[1])/l,x=p[0]-b.from[0],y=p[1]-b.from[1];
      return x*c+y*s>-.6&&x*c+y*s<l+.6&&y*c-x*s>-.6&&y*c-x*s<b.depth+.6&&p[2]<b.height+.6;});
    if(!house&&!PARKED_AIRCRAFT.some(a=>Math.hypot(p[0]-a.u,p[1]-a.v)<24))missed.push(p.map(x=>x.toFixed(1)));
  }
  assert.deepEqual(missed.slice(0,8),[]);
});
test("the usual views are left alone all along the way, on phones and wide screens",()=>{
  for(let way=0;way<=END;way+=5){
    const ship=shipAt(way);
    for(const [id,view] of Object.entries(outsideViews))for(const aspect of [393/851,1.6]){
      const p=fitPose(view,aspect,[]).slice(0,3),before=[...p];clampFollowing(p,[],ship,ship);
      assert.ok(Math.hypot(...p.map((x,i)=>x-before[i]))<.01,id+" at "+way);
    }
  }
});
test("while the aircraft rolls past a building the camera is pushed along, it does not jump",()=>{
  let pushed=0;
  for(const start of [[-30,2,40],[10,1,58],[40,6,50],[-35,4,-30],[20,3,-57],[60,3,30]]){
    const p=[...start];clampFollowing(p,[],shipAt(0),shipAt(0));
    for(let way=0;way<=END;way+=.25){
      const before=[...p],ship=shipAt(way);clampFollowing(p,[],ship,ship);
      const moved=Math.hypot(...p.map((x,i)=>x-before[i]));if(moved>.001)pushed++;assert.ok(moved<2.5,`${moved.toFixed(1)} m at ${way} from ${start}`);
    }
  }
  assert.ok(pushed>20,"nothing was in the way: "+pushed);
});
