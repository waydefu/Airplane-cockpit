// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {TIERS,detectTier,pixelRatio,createFrameLimiter,createGovernor,createBenchmark,createBenchmarkRun} from "../src/performance.mjs";
import {views,writePose,createTransition,POSE_SIZE} from "../src/views.mjs";
import {outsideViews} from "../src/views-outside.mjs";
import {choosePick,getName,PICK_SIZE,PICK_RADIUS,STATIC_PART,createPicker,createTapDetector} from "../src/interaction.mjs";
import {controlOfPart} from "../src/controls.mjs";
const run=(governor,frames,ms)=>{const out=[];for(let i=0;i<frames;i++){const s=governor.sample(typeof ms==="function"?ms(i):ms);if(s!==null)out.push(s);}return out;};

test("tier detection knows the target phone, weak phones, desktops and software rendering",()=>{
  const t=(gpuString,mobile,deviceMemory)=>detectTier({gpuString,mobile,deviceMemory});
  assert.equal(t("ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2 V@0676.0)",true,8),"medium");
  assert.equal(t("Adreno (TM) 610",true,4),"low");
  assert.equal(t("Mali-G715-Immortalis MC11",true,8),"medium");
  assert.equal(t("Mali-G57 MC2",true,8),"low");assert.equal(t("Mali-G78",true,8),"medium");
  assert.equal(t("Apple GPU",true),"medium");
  assert.equal(t("",true,8),"medium");assert.equal(t("",true,undefined),"low");
  assert.equal(t("ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)",false,8),"high");
  assert.equal(t("ANGLE (Intel, Intel(R) UHD Graphics 620)",false,8),"medium");
  assert.equal(t("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))",false,8),"low");
  assert.equal(detectTier(),"high");
  for(const [name,v] of Object.entries(TIERS))assert.equal(v.name,name);
});
test("pixel ratio honours the DPR cap, the pixel budget and the governor scale",()=>{
  const poco={tier:"medium",devicePixelRatio:3.5,width:412,height:915};
  const r=pixelRatio(poco);
  assert.ok(r<=TIERS.medium.dprCap&&r>1.9);
  assert.ok(412*915*r*r<=TIERS.medium.maxPixels+1);
  assert.equal(pixelRatio({...poco,scale:.5}),r*.5);
  assert.equal(pixelRatio({...poco,devicePixelRatio:1}),1);
  const big=pixelRatio({tier:"high",devicePixelRatio:2,width:2560,height:1440});
  assert.ok(2560*1440*big*big<=TIERS.high.maxPixels+1);
});
for(const [hz,low,high] of [[60,59.5,60.5],[120,59.5,60.5],[119.88,59.5,60.5],[90,58,61],[144,58,61],[30,29.5,30.5]])
  test("frame limiter on a "+hz+" Hz screen",()=>{
    const limiter=createFrameLimiter(60);let n=0,last=0,shortest=1e9;
    for(let i=0;i<hz*20;i++){
      const t=1000+i*1000/hz+((i*7919)%13-6)/20; // +-0.3 ms of jitter
      if(limiter.accept(t)){n++;if(last)shortest=Math.min(shortest,t-last);last=t;}
    }
    const fps=n/20;assert.ok(fps>=low&&fps<=high,"got "+fps);
    if(hz===120||hz===119.88)assert.ok(shortest>15,"uneven frame of "+shortest+" ms");
  });
test("governor leaves a steady 60 fps alone, single hitches included",()=>{
  const g=createGovernor({tier:"medium"});
  assert.deepEqual(run(g,3600,i=>i%200===199?120:16.7),[]);
  assert.equal(g.scale,1);
});
test("governor drops within a second when the GPU is too slow and stops at the minimum",()=>{
  const g=createGovernor({tier:"medium"});let ms=0,first=null;
  for(let i=0;i<400;i++){const f=30*g.scale*g.scale;const cost=Math.max(16.7,f);ms+=cost;if(g.sample(cost)!==null&&first===null)first=ms;}
  assert.ok(first<1300,"first reaction after "+first);
  assert.ok(g.scale<.8&&g.scale>=TIERS.medium.minScale,"scale "+g.scale);
  assert.ok(Math.max(16.7,30*g.scale**2)<17.8);
});
test("governor settles instead of pumping up and down",()=>{
  // 20 ms at full resolution: full scale never fits, so every climb has to fail and be tried less and less often.
  const g=createGovernor({tier:"medium"});let changes=0,time=0,lateChanges=0;
  while(time<300000){const cost=Math.max(16.7,20*g.scale**2);time+=cost;if(g.sample(cost)!==null){changes++;if(time>150000)lateChanges++;}}
  assert.ok(changes<=20,changes+" changes in five minutes");assert.ok(lateChanges<=6,lateChanges+" late changes");
});
test("governor climbs back after a temporary slowdown",()=>{
  const g=createGovernor({tier:"medium"});
  run(g,200,()=>Math.max(16.7,30*g.scale**2));assert.ok(g.scale<1);
  run(g,60*240,16.7);assert.equal(g.scale,1);
});
test("governor restores sharpness when resolution is not the bottleneck",()=>{
  const g=createGovernor({tier:"medium"}),seen=run(g,300,33.3); // battery saver: 30 fps whatever the scale
  assert.ok(seen.includes(TIERS.medium.minScale)||Math.min(...seen)<=.61);
  assert.equal(g.scale,1);assert.deepEqual(run(g,600,33.3),[],"must not hunt while locked");
});
test("governor keeps the low resolution on a device that is far too slow",()=>{
  const g=createGovernor({tier:"low"});run(g,200,()=>300*g.scale**2+20);
  assert.equal(g.scale,TIERS.low.minScale);
});
test("governor ignores nonsense and long gaps",()=>{
  const g=createGovernor({tier:"low"});
  for(const v of [NaN,0,-5,5000,Infinity])for(let i=0;i<100;i++)assert.equal(g.sample(v),null);
  assert.equal(g.scale,1);
});
test("benchmark reports average, 1% low, p95 and dropped frames",()=>{
  const b=createBenchmark();
  assert.equal(b.result().samples,0);
  for(let i=0;i<198;i++)b.add(1000/60);
  b.add(50);b.add(100/3);b.add(NaN);
  const r=b.result();
  assert.equal(r.samples,200);assert.equal(r.p95ms,16.67);
  assert.ok(Math.abs(r.avgFps-1000*200/(198*1000/60+50+100/3))<.02);
  assert.ok(Math.abs(r.p1Fps-24)<.05,"1% low is the mean of the two worst frames");
  assert.ok(Math.abs(r.droppedPct-100*3/203)<.02);
});

test("view transition ends exactly on the preset and can be redirected or finished at any time",()=>{
  const t=createTransition(),pose=writePose(new Float64Array(POSE_SIZE),"captain"),want=writePose(new Float64Array(POSE_SIZE),"overhead");
  t.start(pose,want,280);
  assert.ok(t.step(1000,pose));assert.ok(t.step(1140,pose));
  assert.ok(pose[1]>views.overhead.p[1]&&pose[1]<views.captain.p[1]);
  const middle=Float64Array.from(pose),fcu=writePose(new Float64Array(POSE_SIZE),"fcu");
  t.start(pose,fcu,280);t.step(1150,pose);pose.forEach((v,i)=>assert.ok(Math.abs(v-middle[i])<1e-12,"redirecting must not jump"));
  assert.ok(t.finish(pose));assert.deepEqual(pose,fcu);assert.equal(t.active,false);
  assert.equal(t.step(1160,pose),false);
  t.start(pose,want,0);t.step(1200,pose);assert.deepEqual(pose,want);
});
test("camera never passes through its own target between any two presets",()=>{
  for(const a of Object.keys(views))for(const b of Object.keys(views)){
    const t=createTransition(),p=writePose(new Float64Array(POSE_SIZE),a);t.start(p,writePose(new Float64Array(POSE_SIZE),b),100);
    for(let i=0;i<=100;i++){t.step(i+1,p);assert.ok(Math.hypot(p[0]-p[3],p[1]-p[4],p[2]-p[5])>.2,a+" -> "+b);}
  }
});

const image=draw=>{const ids=new Uint8Array(PICK_SIZE*PICK_SIZE*4);for(let y=0;y<PICK_SIZE;y++)for(let x=0;x<PICK_SIZE;x++){const id=draw(x-(PICK_SIZE-1)/2,y-(PICK_SIZE-1)/2);const i=(y*PICK_SIZE+x)*4;ids[i]=id&255;ids[i+1]=id>>8;}return ids;};
const parts=[null,{name:STATIC_PART,control:null},{name:"hdg_sel",control:"hdg_sel"},{name:"spd-sel",control:"spd-sel"}];
parts[300]={name:"ap1",control:"ap1"};
test("pick prefers the control under the pointer, then the nearest visible one in reach",()=>{
  assert.equal(choosePick(image(()=>0),parts),null,"looking out of the window");
  assert.equal(choosePick(image(()=>1),parts).name,STATIC_PART);
  assert.equal(choosePick(image((x,y)=>x===0&&y===0?2:3),parts).control,"hdg_sel");
  assert.equal(choosePick(image(x=>x>6?2:x<-4?3:1),parts).control,"spd-sel","5 texels beats 7");
  assert.equal(choosePick(image(x=>x===0?300:1),parts).control,"ap1","ids above 255");
  assert.equal(choosePick(image((x,y)=>x>14&&y>14?2:1),parts).name,STATIC_PART,"corners are outside the circle");
  assert.ok(PICK_RADIUS.touch>PICK_RADIUS.mouse);
});
test("part names resolve to controls, displays and merged structure",()=>{
  assert.equal(controlOfPart("BatteryBtn11F"),"BatteryBtn1");assert.equal(controlOfPart("APUStartBtn2O"),"APUStartBtn");
  assert.equal(controlOfPart("fd_leather"),null);assert.equal(controlOfPart(STATIC_PART),null);
  assert.equal(getName({name:"static:3",userData:{static:true},parent:null}),STATIC_PART);
  assert.equal(getName({name:"x",userData:{},parent:{name:"hdg_sel",userData:{},parent:null}}),"hdg_sel");
});
// Regression: CI once picked fd_leather instead of hdg_sel at identical coordinates. The ray came from
// camera.matrixWorld, which still held the previous view when the click arrived before the next frame.
test("picking uses the camera pose, not a matrixWorld left over from the last frame",()=>{
  const log={};
  class Vec{constructor(){this.v=null;}copy(o){this.v=o.v;return this;}}
  class Camera{constructor(){this.position=new Vec();this.quaternion=new Vec();}setViewOffset(...a){log.offset=a;}updateMatrixWorld(force){log.forced=force;}}
  const THREE={Scene:class{add(){}},PerspectiveCamera:Camera,WebGLRenderTarget:class{dispose(){}},Color:class{},NearestFilter:0};
  const gl=new Proxy({},{get:(_,k)=>typeof k==="string"&&/^[A-Z_]+$/.test(k)?1:()=>({})});
  const renderer={getContext:()=>gl,getClearAlpha:()=>1,getClearColor(){},getRenderTarget:()=>null,setRenderTarget(){},setClearColor(){},clear(){},
    render(_,camera){log.position=camera.position.v;log.quaternion=camera.quaternion.v;}};
  const picker=createPicker({THREE,renderer,model:{traverse(){}}});
  const pose={fov:52,near:.015,far:12,position:{v:"new position"},quaternion:{v:"new rotation"},view:{enabled:true,offsetX:38,offsetY:10}};
  Object.defineProperty(pose,"matrixWorld",{get(){throw new Error("stale matrixWorld was read");}});
  picker.begin(pose,600,400,1280,800,4);
  assert.equal(log.position,"new position");assert.equal(log.quaternion,"new rotation");assert.equal(log.forced,true);
  assert.deepEqual(log.offset,[1280,800,634,406,8,8]);
});
test("the frame-rate test keeps its distance, inside from the seat and outside from the aircraft, and ends in time",()=>{
  for(const [outside,view] of [[false,views.captain],[true,outsideViews.outWing]]){
    const home=writePose(new Float32Array(POSE_SIZE),view),pose=new Float32Array(POSE_SIZE),run=createBenchmarkRun({seconds:2,home,outside});
    const far=p=>Math.hypot(p[0]-p[3],p[1]-p[4],p[2]-p[5]);let turned=0;
    for(let t=1000;t<2990;t+=100){
      assert.equal(run.move(t,pose),true);run.addGap(20);run.addWork(2,t>2000?.8:1);
      assert.ok(Math.abs(far(pose)-far(home))<1e-3);turned=Math.max(turned,Math.hypot(pose[0]-home[0],pose[2]-home[2],pose[3]-home[3],pose[5]-home[5]));
      const still=outside?3:0;for(let k=still;k<still+3;k++)assert.equal(pose[k],home[k]);
    }
    assert.ok(turned>.2);assert.equal(run.move(3000,pose),false);
    const r=run.result();assert.equal(r.jsMs,2);assert.equal(r.minScale,.8);assert.equal(r.seconds,2);
  }
});
test("a short press at one place is a tap; a drag, a long press and a second finger are not",()=>{
  const listeners={},taps=[];
  const element={addEventListener:(n,f)=>{listeners[n]=f;},removeEventListener:n=>{delete listeners[n];},getBoundingClientRect:()=>({left:10,top:20,width:300,height:200})};
  const detector=createTapDetector(element,{onDown:place=>place.x<0?null:"token",onTap:(place,token,shift)=>taps.push([place.x,place.y,token,shift])});
  const send=(name,id,x,y,timeStamp,more)=>listeners[name]({pointerId:id,clientX:x,clientY:y,timeStamp,button:0,pointerType:"touch",shiftKey:false,...more});
  send("pointerdown",1,110,120,0);send("pointerup",1,112,121,90,{shiftKey:true});assert.deepEqual(taps,[[102,101,"token",true]]);
  send("pointerdown",1,110,120,1000);send("pointerup",1,190,120,1090);
  send("pointerdown",1,110,120,2000);send("pointerup",1,110,120,5000);
  send("pointerdown",1,110,120,6000);send("pointerdown",2,150,120,6010);send("pointerup",2,150,120,6050);send("pointerup",1,110,120,6060);
  send("pointerdown",1,5,120,7000);send("pointerup",1,5,120,7050);
  send("pointerdown",1,110,120,8000);send("pointercancel",1,110,120,8010);
  assert.equal(taps.length,1);
  detector.dispose();assert.deepEqual(Object.keys(listeners),[]);
});
