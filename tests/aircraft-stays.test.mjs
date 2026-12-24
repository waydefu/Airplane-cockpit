// SPDX-License-Identifier: GPL-2.0-only
// How close the folding stays of the main landing gear come to the leg on the whole way, measured on the source model.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {loadObjects} from "../scripts/aircraft/model.mjs";
import {AIRCRAFT_PARTS,placesOf} from "../src/aircraft-parts.mjs";
import {add,cross,dot,length,moved,sub,unit} from "../src/aircraft-linkage-logic.mjs";
import {travelTo} from "../src/aircraft-moves-logic.mjs";
import {initialState} from "../src/sim.mjs";

const temp=fs.mkdtempSync(path.join(os.tmpdir(),"a320-stays-")),inside="vendor/flightgear-a320/Models/Fuselage/res/";
test.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
execFileSync("tar",["-xzf",fileURLToPath(new URL("../public/assets/a320/flightgear-source.tar.gz",import.meta.url)),"-C",temp,...["A320-216.ac","CFMLEAP1A.ac"].map(f=>inside+f)],{stdio:"ignore"});
const objects=loadObjects(path.join(temp,inside));

/** Points on all edges of an object, 4 cm apart at most, and its triangles, with the ball around each and around all. */
function shapeOf(name){
  const o=objects.find(o=>o.name===name),points=new Map(),triangles=[];
  for(const f of o.faces){
    const q=f.refs.map(r=>o.verts[r[0]]);
    q.forEach((a,i)=>{const way=sub(q[(i+1)%q.length],a),n=Math.max(1,Math.ceil(length(way)/.04));for(let k=0;k<n;k++){const p=add(a,way,k/n);points.set(p.map(x=>Math.round(x*200)).join(),p);}});
    for(let i=1;i+1<q.length;i++){const t=[q[0],q[i],q[i+1]],middle=t[0].map((_,k)=>(t[0][k]+t[1][k]+t[2][k])/3);triangles.push({t,middle,reach:Math.max(...t.map(p=>length(sub(p,middle))))});}
  }
  const list=[...points.values()],middle=[0,1,2].map(k=>list.reduce((n,p)=>n+p[k],0)/list.length);
  return {points:list,triangles,middle,reach:Math.max(...list.map(p=>length(sub(p,middle))))};
}
function toTriangle(p,[a,b,c]){
  const onEdge=(u,v)=>{const w=sub(v,u),k=Math.min(1,Math.max(0,dot(sub(p,u),w)/(dot(w,w)||1)));return length(sub(p,add(u,w,k)));};
  const n=cross(sub(b,a),sub(c,a)),within=[[a,b],[b,c],[c,a]].every(([u,v])=>dot(cross(sub(v,u),sub(p,u)),n)>=0),size=length(n);
  return within&&size>1e-12?Math.abs(dot(sub(p,a),n))/size:Math.min(onEdge(a,b),onEdge(b,c),onEdge(c,a));
}
const back=(m,p)=>{const d=[p[0]-m[3],p[1]-m[7],p[2]-m[11]];return [0,1,2].map(i=>m[i]*d[0]+m[4+i]*d[1]+m[8+i]*d[2]);};
/** Smallest distance in metres of two posed shapes, `most` if they are farther apart; near a shared pin nothing counts. */
function gap([one,m1],[leg,m2],pins,most=.06){
  let best=most;
  for(const [from,mFrom,to,mTo,own] of [[one,m1,leg,m2,false],[leg,m2,one,m1,true]])for(const point of from.points){
    const world=moved(mFrom,point),onLeg=own?point:back(m2,world);if(pins.some(q=>length(sub(onLeg,q))<.17))continue;
    const p=back(mTo,world);if(length(sub(p,to.middle))>to.reach+best)continue;
    for(const {t,middle,reach} of to.triangles){const d=sub(p,middle),far=best+reach;if(d[0]*d[0]+d[1]*d[1]+d[2]*d[2]<far*far)best=Math.min(best,toTriangle(p,t));}
  }
  return best;
}
test("the measure itself: a corner beside, above and on a triangle",()=>{
  const t=[[0,0,0],[1,0,0],[0,0,1]];
  assert.ok(Math.abs(toTriangle([.2,.3,.2],t)-.3)<1e-12);assert.ok(Math.abs(toTriangle([-3,4,0],t)-5)<1e-12);assert.equal(toTriangle([.25,0,.25],t),0);
  assert.ok(Math.abs(length(unit([3,4,0]))-1)<1e-12);
});
// Down is 1, up is 0. The leg moves between .8 and .2. What the knee of the side stay touches is a known fault, written down
// in src/aircraft-gear.mjs: this test keeps it from growing and holds everything else clear of the leg.
test("the lock stay and its actuator fold clear of the leg; the side stay touches it on the middle of the way only",()=>{
  const part=id=>AIRCRAFT_PARTS.find(p=>p.id===id),touching={L:0,R:0};
  for(const side of "LR"){
    const leg="MLGFitting"+side,shape=shapeOf(leg),names=["SideStay"+side+"1","SideStay"+side+"2","MLGLockStay"+side+"1","MLGLockStay"+side+"2","MLGLockstayActuator"+side+"1","MLGLockstayActuator"+side+"2"];
    const shapes=names.map(shapeOf),pins=[part("SideStay"+side+"2").to[1],part("MLGLockStay"+side+"1").to[1]];
    for(let i=0;i<=40;i++){
      const s=initialState();travelTo(s,"compression",0);travelTo(s,"gear",i/40);
      const map=placesOf(s,{fan:[0,0],disc:[0,0],blur:[1,1],wiper:[0,0],wheel:[0,0,0]}),[upper,lower,lockLeg,lockStay,body,rod]=shapes.map((x,k)=>gap([x,map.get(names[k])],[shape,map.get(leg)],pins));
      const say=what=>`${what} ${side} at ${i/40}`;
      assert.ok(lockLeg>.05,say("lower lock stay "+lockLeg));assert.ok(Math.min(body,rod)>.025,say("actuator"));
      if(i/40>=.55)assert.ok(Math.min(upper,lower)>.008,say("side stay "+Math.min(upper,lower)));
      if(i/40<=.2)assert.ok(Math.min(upper,lower)>.005,say("side stay "+Math.min(upper,lower)));
      if(i/40>=.5||i/40<=.33)assert.ok(lockStay>.02,say("upper lock stay "+lockStay));
      if(Math.min(upper,lower,lockStay)<.002)touching[side]++;
    }
  }
  assert.ok(touching.L<=11&&touching.R<=11,JSON.stringify(touching));
});
