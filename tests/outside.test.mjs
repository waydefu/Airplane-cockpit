// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {clampOutside,clampTarget,fitPose,HULL,GROUND_LEVEL} from "../src/outside-logic.mjs";
import {outsideViews,writeOutsidePose} from "../src/views-outside.mjs";
import {views} from "../src/views.mjs";
import {VEHICLES,placeVehicle} from "../src/ground-layout.mjs";
import {CREW} from "../src/ground-crew-logic.mjs";

/** Where a pose shows a point: function to [x, y], -1 to 1 inside the picture. Same matrices as three.js' camera. */
function project([ex,ey,ez,tx,ty,tz,fov],aspect){
  const unit=v=>v.map(x=>x/Math.hypot(...v)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
  const back=unit([ex-tx,ey-ty,ez-tz]),right=unit(cross([0,1,0],back)),up=cross(back,right),tan=Math.tan(fov*Math.PI/360);
  return p=>{const d=[p[0]-ex,p[1]-ey,p[2]-ez],depth=-dot(d,back);assert.ok(depth>0);return [dot(d,right)/depth/tan/aspect,dot(d,up)/depth/tan];};
}

const insideHull=p=>HULL.some(([a,b,radius])=>{
  const d=b.map((x,i)=>x-a[i]),k=Math.max(0,Math.min(1,p.reduce((s,x,i)=>s+(x-a[i])*d[i],0)/d.reduce((s,x)=>s+x*x,0)));
  return Math.hypot(...p.map((x,i)=>x-a[i]-d[i]*k))<radius-.02;
});
test("an outside camera never ends up in the aircraft, in the apron or out of reach",()=>{
  let seed=7;const random=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<20000;i++){
    const p=[random()*180-75,random()*60-20,random()*160-80];clampOutside(p);
    assert.ok(!insideHull(p),"inside the aircraft: "+p);
    assert.ok(p[1]>=GROUND_LEVEL+.79,"too low: "+p);
    assert.ok(Math.hypot(p[0]-15,p[1],p[2])<=60.01,"too far: "+p);
  }
});
test("a free position stays exactly where it is",()=>{
  const p=[-14,-1.2,13];assert.equal(clampOutside(p),false);assert.deepEqual(p,[-14,-1.2,13]);
});
test("every outside view starts in the open, within its own orbit limits, on wide and narrow screens",()=>{
  assert.ok(Object.keys(outsideViews).length>=6);
  for(const [id,view] of Object.entries(outsideViews)){
    assert.ok(!(id in views),id+" is also an inside view");
    assert.equal(view.place,"outside");assert.ok(view.title&&view.f>20&&view.f<90);
    assert.equal(clampOutside([...view.p]),false,id);
    for(const aspect of [1280/800,1,393/780]){
      const p=fitPose(view,aspect,[]).slice(0,3),t=aspect<1&&view.tall?view.tall.t:view.t,d=Math.hypot(...p.map((x,i)=>x-t[i]));
      assert.ok(d>=view.orbit.min-.01&&d<=view.orbit.max+.01,id+" at "+aspect+": "+d);
      assert.ok(!insideHull(p),id);
    }
  }
});
test("on a turned phone a place the user has walked to stays; only the field of view follows the shape",()=>{
  const own=[30,2,-18,15,0,1],near=(a,b)=>a.slice(0,7).every((v,i)=>Math.abs(v-b[i])<1e-9);
  for(const id of Object.keys(outsideViews)){
    const usual=shape=>{const out=new Float64Array(9);writeOutsidePose(out,id,shape);return out;},out=new Float64Array(9);out.set(own);
    for(const shape of [851/393,393/851]){
      assert.deepEqual(writeOutsidePose(out,id,shape,{own:true}),outsideViews[id].orbit);
      assert.deepEqual([...out.slice(0,6)],own);assert.equal(out[6],usual(shape)[6],"the lens of the usual picture");
    }
    writeOutsidePose(out,id,1);assert.ok(near(out,usual(1)),"chosen again, the view starts afresh");
  }
});
test("a narrow screen keeps the subject in the picture",()=>{
  for(const [id,view] of Object.entries(outsideViews)){
    if(!view.radius)continue;
    const aspect=393/780,p=fitPose(view,aspect,[]),d=Math.hypot(...view.t.map((x,i)=>p[i]-x)),half=Math.atan(Math.tan(p[6]*Math.PI/360)*aspect);
    assert.ok(Math.sin(half)*d>=view.radius*.999||d>=view.orbit.max-.5,id);
  }
});
test("a phone held upright shows the whole aircraft from the front and from the terminal",()=>{
  const outermost={nose:[-2.33,-.4,0],fin:[34.9,7.9,0],tail:[35.2,1.2,0],leftTip:[19.4,2.4,17.9],rightTip:[19.4,2.4,-17.9],leftWheels:[15.4,-4,4.5]};
  for(const id of ["outFrontLeft","outTerminal"])for(const [width,height] of [[393,851],[360,640],[430,932]]){
    const p=fitPose(outsideViews[id],width/height,[]);assert.ok(p[6]<=70.01,"fish eye");
    const seen=project(p,width/height);
    for(const [name,point] of Object.entries(outermost)){const [x,y]=seen(point);assert.ok(Math.abs(x)<1&&Math.abs(y)<1,`${id} ${width}x${height}: ${name} at ${x.toFixed(2)},${y.toFixed(2)}`);}
    assert.ok(Math.abs(seen(outermost.leftTip)[0]-seen(outermost.rightTip)[0])>.8||Math.abs(seen(outermost.nose)[0]-seen(outermost.tail)[0])>.8,id+" is needlessly far away");
  }
});
test("from the front the marshaller is in the picture on every screen, and so are both engines",()=>{
  const [x,z]=CREW.find(c=>c.id==="marshaller").path[0];
  for(const [width,height] of [[393,851],[360,640],[430,932],[851,393],[1280,800]]){
    const seen=project(fitPose(outsideViews.outFront,width/height,[]),width/height);
    for(const point of [[x,GROUND_LEVEL+.1,z],[x,GROUND_LEVEL+1.8,z],[x,-2.7,z+.45],[9.7,-2.3,5.6],[9.7,-2.3,-5.6]]){const [a,b]=seen(point);assert.ok(Math.abs(a)<.97&&Math.abs(b)<1,`${width}x${height}: ${point} at ${a.toFixed(2)},${b.toFixed(2)}`);}
  }
});
test("the camera goes around vehicles, whichever is at the stand",()=>{
  const place=placeVehicle("catering",{phase:"active",progress:.5,docked:true},{}),{size,raisedBy}=VEHICLES.catering,boxes=[{place,size,raisedBy}];
  const inside=p=>{const h=place.heading*Math.PI/180,x=p[0]-place.x,z=p[2]-place.z;
    return Math.abs(x*Math.cos(h)+z*Math.sin(h))<size[0]/2+.3&&Math.abs(z*Math.cos(h)-x*Math.sin(h))<size[1]/2+.3&&p[1]<GROUND_LEVEL+size[2]+raisedBy;};
  // Zooming from the terminal side to the nose led through the truck, and so did lines from everywhere around it.
  let through=0;
  for(const from of [[-7.6,.6,-16.8],[2,3,-27],[14,-2,-20],[2.7,8,-12],[-9,-3,-8]])for(let k=0;k<=1;k+=.01){
    const to=[6,-1.2,0],p=from.map((x,i)=>x+(to[i]-x)*k);if(inside(p))through++;
    clampOutside(p,boxes);assert.ok(!inside(p),"in the truck: "+p.map(x=>x.toFixed(2)));assert.ok(!insideHull(p),"in the aircraft: "+p);assert.ok(p[1]>=GROUND_LEVEL+.79);
  }
  assert.ok(through>20,"the lines do not lead through the truck any more");
});
test("the point the camera turns around stays near the aircraft, and the camera moves along with it",()=>{
  const target={x:500,y:-50,z:0},camera={x:520,y:-40,z:9};
  assert.equal(clampTarget(target,camera),true);
  assert.deepEqual([camera.x-target.x,camera.y-target.y,camera.z-target.z],[20,10,9]);
  assert.ok(target.x<60&&target.y>=GROUND_LEVEL);
  assert.equal(clampTarget(target,camera),false);
});
