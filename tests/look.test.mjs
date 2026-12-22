// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {LOOK_LIMITS,readDirection,turnPose,zoomPose,radiansPerPixel,angleBetween} from "../src/look-logic.mjs";
import {project} from "../src/aim-logic.mjs";
import {views,writePose,createTransition,POSE_SIZE} from "../src/views.mjs";
import {setup as setupPointer} from "./pointer-kit.mjs";
const setup=(still,grab)=>setupPointer({still,grab});
const poseOf=id=>writePose(new Float64Array(POSE_SIZE),id);
const near=(a,b,limit=1e-9)=>assert.ok(Math.abs(a-b)<limit,a+" vs "+b);
let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;

test("no gesture ever moves the eye, in any view",()=>{
  for(const id of Object.keys(views)){
    const pose=poseOf(id),eye=[...pose.slice(0,3)];
    for(let i=0;i<2000;i++){
      if(random()<.5)turnPose(pose,(random()-.5)*4,(random()-.5)*4);
      else zoomPose(pose,.3+random()*3,(random()-.5)*400,(random()-.5)*800,800);
      const d=readDirection(pose);
      assert.ok(d.pitch<=LOOK_LIMITS.pitchUp+1e-9&&d.pitch>=LOOK_LIMITS.pitchDown-1e-9);
      assert.ok(pose[6]>=LOOK_LIMITS.fovMin&&pose[6]<=LOOK_LIMITS.fovMax);
      assert.ok(pose.every(Number.isFinite));
    }
    assert.deepEqual([...pose.slice(0,3)],eye,id);
  }
});
test("turning right by a full circle comes back to the same picture",()=>{
  const pose=poseOf("captain"),start=Float64Array.from(pose);
  for(let i=0;i<36;i++)turnPose(pose,Math.PI/18,0);
  pose.forEach((v,i)=>near(v,start[i]));
});
test("zooming keeps the point under the fingers in place",()=>{
  // A point of the world that shows at x, y from the middle must show there afterwards, also straight overhead.
  const size={width:400,height:800};let steepest=0;
  for(const id of Object.keys(views))for(const [x,y] of [[120,0],[-150,200],[90,-300]])for(const factor of [2.5,1.1,.9]){
    const pose=poseOf(id),scale=radiansPerPixel(pose[6],size.height),{yaw,pitch}=readDirection(pose),right=x*scale,up=-y*scale;
    const level=Math.cos(pitch)-up*Math.sin(pitch),point=[pose[0]+Math.cos(yaw)*level-Math.sin(yaw)*right,pose[1]+Math.sin(pitch)+up*Math.cos(pitch),pose[2]+Math.sin(yaw)*level+Math.cos(yaw)*right];
    let at=project(pose,point,size);near(at.x,200+x,1e-6);near(at.y,400+y,1e-6);
    zoomPose(pose,factor,x,y,size.height);assert.equal(pose[6]<views[id].f,factor>1);
    if(Math.abs(readDirection(pose).pitch)>=LOOK_LIMITS.pitchUp-1e-9)continue; // the head turns no farther
    at=project(pose,point,size);near(at.x,200+x,1e-6);near(at.y,400+y,1e-6);steepest=Math.max(steepest,Math.abs(pitch));
  }
  assert.ok(steepest>1,"no steep view was tried");
});
test("angles take the short way round",()=>{near(angleBetween(3,-3),2*Math.PI-6);near(angleBetween(-3,3),6-2*Math.PI);});
test("a view change from looking backwards turns the head and never collapses",()=>{
  const pose=poseOf("captain"),t=createTransition();turnPose(pose,Math.PI,0);t.start(pose,poseOf("captain"),100);t.step(0,pose);
  for(let ms=0;ms<=100;ms+=5){t.step(ms,pose);assert.ok(readDirection(pose).distance>.3);}
  assert.deepEqual([...pose],[...poseOf("captain")]);
});

const right=pose=>{const [x,,z]=[pose[3]-pose[0],0,pose[5]-pose[2]];return -Math.atan2(z,-x);};
test("one finger points where to look; the setting drags the picture along instead",()=>{
  const {element,pose,look}=setup(),start=[...pose],yaw=right(pose),pitch=readDirection(pose).pitch;
  element.fire("pointerdown",1,200,400);element.fire("pointermove",1,212,406,8);element.fire("pointermove",1,260,430,16);
  assert.ok(right(pose)>yaw,"drag right, look right");assert.ok(readDirection(pose).pitch<pitch,"drag down, look down");
  look.grab=true;element.fire("pointermove",1,200,400,32);element.fire("pointermove",1,140,370,48);
  assert.ok(right(pose)>yaw,"grabbed: drag left, look right");assert.ok(readDirection(pose).pitch<pitch,"grabbed: drag up, look down");
  element.fire("pointerup",1,140,370,400);assert.deepEqual([...pose.slice(0,3)],start.slice(0,3));
});
test("two fingers moving together turn the head only when the picture is dragged along",()=>{
  for(const grab of [false,true]){
    const {element,pose}=setup(true,grab),yaw=right(pose);
    element.fire("pointerdown",1,100,400);element.fire("pointerdown",2,300,400);
    for(const [id,x] of [[1,140],[2,340]])element.fire("pointermove",id,x,400,16);
    if(grab)assert.ok(right(pose)<yaw-.01);
    else assert.ok(Math.abs(right(pose)-yaw)<.05,"a pinch must not swing the view");
  }
});
test("a flick glides on and ends; reduced motion and a rested finger do not glide",()=>{
  for(const [still,pause,glides] of [[false,5,true],[true,5,false],[false,300,false]]){
    const {element,pose,look,changes}=setup(still);
    element.fire("pointerdown",1,200,400,0);element.fire("pointermove",1,212,400,8);element.fire("pointermove",1,220,400,16);element.fire("pointermove",1,240,400,32);element.fire("pointerup",1,240,400,32+pause);
    const before=changes();look.update(1/60);assert.equal(changes()>before,glides);
    for(let i=0;i<600;i++)look.update(1/60);
    const end=changes();look.update(1/60);assert.equal(changes(),end,"must come to rest so that no frames are drawn");
    assert.ok(pose.every(Number.isFinite));
  }
});
test("pinching zooms, lifting one finger does not jump",()=>{
  const {element,pose}=setup();
  element.fire("pointerdown",1,150,400);element.fire("pointerdown",2,250,400);
  element.fire("pointermove",2,350,400,16);assert.ok(pose[6]<views.captain.f);
  element.fire("pointerup",1,150,400,20);const held=[...pose];element.fire("pointermove",2,350,400,30);
  pose.forEach((v,i)=>near(v,held[i]));
});
test("the wheel zooms both ways, a picture in use by the frame-rate test ignores everything",()=>{
  const {element,pose,world}=setup();
  element.fire("wheel",0,200,400,0,{deltaY:-300,deltaMode:0});const closer=pose[6];assert.ok(closer<views.captain.f);
  element.fire("wheel",0,200,400,0,{deltaY:600,deltaMode:0});assert.ok(pose[6]>closer);
  world.usable=false;const held=[...pose];element.fire("pointerdown",1,0,0);element.fire("pointermove",1,90,90,16);element.fire("pointermove",1,190,90,32);element.fire("wheel",0,0,0,0,{deltaY:-300,deltaMode:0});
  assert.deepEqual([...pose],held);
});
test("the first ten pixels do not move the picture, and it starts without a jump",()=>{
  const {element,pose,changes}=setup(),held=[...pose];
  element.fire("pointerdown",1,200,400,0);element.fire("pointermove",1,209,400,10);element.fire("pointermove",1,211,400,20);
  assert.deepEqual([...pose],held);assert.equal(changes(),0);
  element.fire("pointermove",1,212,400,30);assert.ok(Math.abs(right(pose)-right(held))<radiansPerPixel(pose[6],800)*1.2);
});
