// SPDX-License-Identifier: GPL-2.0-only
// The ring around the control the guide points to: where it is, and that nothing of the interface covers it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {clearShift,cornersOf,gapBetween,isClear,isRoomy,ringAround,squareView} from "../src/guide-mark-logic.mjs";
import {CONTROLS,controlById} from "../src/controls.mjs";
import {STEPS} from "../src/guide.mjs";
import {initialState} from "../src/sim.mjs";
import {LOOK_LIMITS} from "../src/look-logic.mjs";
import {POSE_SIZE,views,writePose} from "../src/views.mjs";
const meta=JSON.parse(fs.readFileSync(new URL("../public/assets/a320/cockpit.opt.json",import.meta.url)));
const partOf=id=>meta.parts.find(p=>p.name===id);

test("a point in the line of sight is in the middle, to the captain's side is left when looking ahead",()=>{
  const pose=[0,0,0,-1,0,0,60],size={width:400,height:800},at=(...p)=>ringAround(pose,[p],size);
  assert.ok(Math.hypot(at(-2,0,0).x-200,at(-2,0,0).y-400)<1e-6);
  assert.ok(at(-2,0,.2).x<200);assert.ok(at(-2,.2,0).y<400);assert.equal(at(1,0,0),null);
  // Half the field of view is half the height.
  assert.ok(Math.abs(at(-1,Math.tan(Math.PI/6),0).y)<1e-6);
});
const state=initialState(),pose=new Float64Array(POSE_SIZE),cornersFor=id=>cornersOf(partOf(id),meta.axes[id]||meta.axes[id+".axis"],controlById(id).motion.angle?.(state));
/** The picture the guide chooses for a control, as guide-mark.mjs does it: {view, ring, gap, next}. */
function pictureOf(id,size){
  const all=CONTROLS.filter(c=>c.id!==id&&partOf(c.id)).map(c=>c.id),at=(other,view,gap)=>{writePose(pose,view);return ringAround(pose,cornersFor(other),size,gap);};
  const gapIn=view=>gapBetween(at(id,view),all.map(o=>at(o,view))),corners=cornersFor(id),middle=corners[0].map((_,k)=>corners.reduce((sum,c)=>sum+c[k],0)/8);
  const view=squareView(views[controlById(id).views[0]],middle,gapIn),gap=gapIn(view);
  return {view,gap,ring:at(id,view,gap),others:all.map(o=>at(o,view)).filter(Boolean)};
}
const GUIDED=[...new Set(STEPS.filter(step=>step.id).map(step=>step.id))];
test("the ring of the guide is around one control only, on every phone, also on its side",()=>{
  for(const [width,height] of [[360,740],[360,640],[412,915],[740,360],[780,304],[851,393],[915,412]])for(const id of GUIDED){
    const {view,ring,gap,others}=pictureOf(id,{width,height}),where=id+" at "+width+"x"+height;
    assert.ok(isRoomy(gap),where+": the next control is "+Math.round(gap)+" px away");
    for(const o of others)assert.ok(Math.abs(o.x-ring.x)>ring.width/2||Math.abs(o.y-ring.y)>ring.height/2,where+": the ring reaches the middle of another control");
    // Straight before it, so that what is level stands level, with room for the head between the seats and below the panel.
    const [x,y]=views[controlById(id).views[0]].p;assert.deepEqual(view.p,[x,y,view.t[2]]);assert.ok(Math.abs(view.p[2])<.3,where);
    assert.ok(Math.hypot(...view.p.map((v,k)=>v-view.t[k]))>.3,where);assert.ok(view.t[0]<x&&Math.abs(Math.atan2(view.t[1]-y,x-view.t[0]))<LOOK_LIMITS.pitchUp,where);
    const whole=ringAround(writePose(pose,view),[view.t],{width,height});assert.ok(Math.hypot(whole.x-width/2,whole.y-height/2)<1e-6,where+": not in the middle");
  }
});
test("the picture comes closer only where a control stands in a crowd",()=>{
  const view=views.apu;assert.equal(squareView(view,[0,0,0],()=>50).f,view.f);assert.ok(squareView(view,[0,0,0],()=>20).f<view.f/2);
});
test("a lever is looked for where it stands",()=>{
  const box={min:[0,0,0],max:[1,1,0]},turned=cornersOf(box,{pivot:[0,0,0],direction:[0,0,2]},90);
  const close=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-9);
  assert.ok(turned.some(p=>close(p,[0,1,0]))&&turned.some(p=>close(p,[-1,0,0])),"x turns to y, y to -x");
});
test("every control of the guide is in the free part of the picture, on every phone, with and without the panel",()=>{
  for(const [width,height] of [[360,740],[393,851],[412,915],[740,360],[851,393],[915,412]])for(const open of [false,true]){
    const upright=height>width,panel=Math.max(Math.min(.49*height,400),Math.min(352,.62*height));
    const free=upright?{left:0,right:width,top:open?56:108,bottom:height-64-(open?panel:0)-106}
      :{left:0,right:width-76-(open?Math.min(360,.46*width):0),top:open?52:108,bottom:height-106};
    for(const {id} of STEPS.filter(step=>step.id)){
      const {ring}=pictureOf(id,{width,height});
      const shift=clearShift(ring,free,{x:(width-free.right)/2,y:(height-free.bottom)/2}),where=id+" at "+width+"x"+height+(open?" with the panel":"");
      assert.ok(isClear(ring,shift,free),where);
      assert.ok(ring.width>=40&&ring.width<width*.7&&ring.height<height*.6,where+" "+Math.round(ring.width)+"x"+Math.round(ring.height));
    }
  }
});
test("the picture is left alone where the control is free already",()=>{
  const free={left:0,top:100,right:400,bottom:600},ring={x:200,y:350,width:50,height:50};
  assert.deepEqual(clearShift(ring,free,{x:0,y:30}),{x:0,y:30});
  assert.equal(isClear(ring,{x:0,y:30},free),true);assert.equal(isClear({...ring,y:90},{x:0,y:0},free),false);
});
