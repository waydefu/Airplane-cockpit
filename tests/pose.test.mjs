// SPDX-License-Identifier: GPL-2.0-only
// The aircraft in the scene: its pose, the frames made from it, and that drawing them costs no memory.
import test from "node:test";
import assert from "node:assert/strict";
import v8 from "node:v8";
import vm from "node:vm";
import {OUTLINE,parkedAt,pointOf} from "../src/aircraft-size-logic.mjs";
import {OUR_STAND} from "../src/airport-logic.mjs";
import {writeAirframe} from "../src/airframe-logic.mjs";
import {STAND,enuToWorld,runwayToEnu} from "../src/environment-logic.mjs";
import {flightData} from "../src/flight-data-logic.mjs";
import {initialMotion} from "../src/motion-logic.mjs";
import {directionIntoShip,followFrame,intoShip,poseBetween,poseMatrix,poseOf,poseQuaternion} from "../src/pose-logic.mjs";
import {MAIN_X,toScene} from "../src/scene-frame-logic.mjs";
import {buildRoute,poseAt} from "../src/tow-route-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {takeoffPlan} from "../src/takeoff-speeds-logic.mjs";

const RAD=Math.PI/180,near=(a,b,most,what)=>assert.ok(Math.abs(a-b)<=most,what+": "+a+" is not "+b);
const level=pose=>({height:0,pitch:0,roll:0,...pose});
const apply=(m,[x,y,z])=>[0,1,2].map(i=>m[i]*x+m[4+i]*y+m[8+i]*z+m[12+i]);
const parked=level(parkedAt(OUR_STAND));
const route=buildRoute(),hold=level(poseAt(route,route.hold,{})),runway=level({u:1105,v:0,heading:2*Math.PI});

test("the runway frame lies in the scene as the scene itself lays it out",()=>{
  for(const [u,v] of [[0,0],[2605,0],[1362.5,300],[266,135]]){
    const want=enuToWorld(...runwayToEnu(u-STAND.runwayLength/2-STAND.along,v-STAND.right),0),got=toScene(u,v,[]);
    near(got[0],want[0],1e-9,"x");near(got[1],want[2],1e-9,"z");
  }
});
test("every corner of the outline stands where the runway frame has it",()=>{
  for(const [name,pose] of Object.entries({parked,hold,runway})){
    const m=poseMatrix(pose,new Float64Array(16));
    for(const [ahead,right] of OUTLINE){
      const got=apply(m,[MAIN_X-ahead,STAND.groundY,-right]),want=toScene(...pointOf(pose,ahead,right),[]);
      near(got[0],want[0],1e-9,name+" x");near(got[1],STAND.groundY,1e-9,name+" y");near(got[2],want[1],1e-9,name+" z");
    }
  }
});
test("parked at stand 88 the flight deck stands at 15.29, 45.37, turned by 32 degrees",()=>{
  const m=poseMatrix(parked,new Float64Array(16));
  const wheels=apply(m,[MAIN_X,STAND.groundY,0]),deck=apply(m,[0,0,0]);
  near(wheels[0],15.29,.005,"main wheels x");near(wheels[2],45.37,.005,"main wheels z");
  near(deck[0],2.28,.005,"x");near(deck[1],0,1e-9,"y");near(deck[2],37.24,.005,"z");
  near(Math.atan2(-m[2],m[0])/RAD,-32,1e-9,"turn");
});
test("nose up lifts the flight deck about the main wheels, a right roll lowers the right wing",()=>{
  const eye=pose=>apply(poseMatrix(pose,new Float64Array(16)),[0,0,0])[1];
  near(eye({...runway,pitch:15*RAD}),3.83,.1,"eye with the nose up");
  const wheels=apply(poseMatrix({...runway,pitch:15*RAD,height:7},new Float64Array(16)),[MAIN_X,STAND.groundY,0]);
  near(wheels[1],STAND.groundY+7,1e-9,"main wheels");
  assert.ok(apply(poseMatrix({...runway,roll:5*RAD},new Float64Array(16)),[MAIN_X,0,-17])[1]<apply(poseMatrix(runway,new Float64Array(16)),[MAIN_X,0,-17])[1]-1);
});
test("the matrix is the plan's order of moves, with any pitch, roll and heading",()=>{
  const turned=(a,b,angle)=>[a*Math.cos(angle)-b*Math.sin(angle),a*Math.sin(angle)+b*Math.cos(angle)];
  /** Main wheels to the origin, roll about x, pitch about z, turn about y, then to the place in the scene. */
  const byHand=(pose,[x,y,z])=>{
    x-=15.34;y+=4;
    [y,z]=turned(y,z,-pose.roll);[x,y]=turned(x,y,-pose.pitch);[z,x]=turned(z,x,58*RAD-pose.heading);
    const place=toScene(pose.u,pose.v,[]);return [x+place[0],y+pose.height-4,z+place[1]];
  };
  for(const pose of [{...runway,pitch:15*RAD},{...runway,pitch:-15*RAD},{...hold,roll:10*RAD},{...hold,roll:-10*RAD},{u:900,v:-40,height:33,heading:-9,pitch:.2,roll:-.3}]){
    const m=poseMatrix(pose,new Float64Array(16).fill(NaN));
    for(const p of [[0,0,0],[30,5,-17],[-4,-4,12]])apply(m,p).forEach((value,i)=>near(value,byHand(pose,p)[i],1e-9,"xyz"[i]+" of "+p));
    assert.deepEqual([3,7,11,15].map(i=>m[i]),[0,0,0,1]);
  }
});
test("the quaternion turns as the matrix does",()=>{
  for(const pose of [parked,hold,level({u:2,v:3,heading:11,pitch:.2,roll:-.1})]){
    const m=poseMatrix(pose,new Float64Array(16)),[x,y,z,w]=poseQuaternion(pose,[]);
    const want=[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y),0,2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x),0,2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)];
    want.forEach((value,i)=>near(m[i],value,1e-12,"element "+i));
  }
});
test("points and directions of the scene come back into the ship",()=>{
  const pose={...hold,height:30,pitch:.2,roll:.05},m=poseMatrix(pose,new Float64Array(16)),p=[1,-2,-17];
  const world=apply(m,p);
  intoShip(pose,world,world).forEach((value,i)=>near(value,p[i],1e-9,"point "+i));
  const d=apply(m,p).map((value,i)=>value-m[12+i]);
  directionIntoShip(pose,d,d).forEach((value,i)=>near(value,p[i],1e-9,"direction "+i));
});
test("a pose is read from the motion and mixed between two steps",()=>{
  const motion={...initialMotion(),height:3,pitch:.1};
  assert.deepEqual(poseOf(motion),{u:motion.u,v:motion.v,height:3,heading:motion.heading,pitch:.1,roll:0});
  const a=level({u:0,v:0,heading:1}),b=level({u:4,v:2,heading:2,height:8}),half=poseBetween(a,b,.5);
  assert.deepEqual(half,level({u:2,v:1,heading:1.5,height:4}));
  assert.deepEqual(poseBetween(a,b,1,a),b,"into one of the two");
  const from={u:8,v:-6,height:4,heading:3,pitch:.5,roll:-.25},to={u:4,v:2,height:12,heading:2,pitch:-.5,roll:.75};
  assert.deepEqual(poseBetween(from,to,.25),{u:7,v:-4,height:6,heading:2.75,pitch:.25,roll:0},"no part begins at nought");
});
test("a heading beyond a full turn never jumps",()=>{
  const at=heading=>level({u:100,v:0,heading});
  for(const [from,to] of [[359*RAD,361*RAD],[359*RAD,1*RAD],[1*RAD,-1*RAD],[719*RAD,1*RAD]]){
    near(Math.cos(poseBetween(at(from),at(to),.5).heading),Math.cos(from+Math.sin(to-from)/2),1e-3,"between "+from+" and "+to);
  }
  let follow=followFrame(null,at(6),0,false),last=follow.heading;
  for(let i=1;i<200;i++){
    const heading=(6+i*.01)%(2*Math.PI);
    follow=followFrame(follow,at(heading),1/60,false,follow);
    near(follow.heading,last,.02,"step "+i);last=follow.heading;
  }
});
test("the follow frame smooths the heading only, and not for who wants less motion",()=>{
  const old=followFrame(null,level({u:0,v:0,heading:0}),0,false);
  const pose={u:5,v:6,height:7,heading:1,pitch:.2,roll:.1};
  const soon=followFrame(old,pose,.1,false);
  assert.deepEqual([soon.u,soon.v,soon.height,soon.pitch,soon.roll],[5,6,7,0,0]);
  assert.ok(soon.heading>.1&&soon.heading<.25,"on its way "+soon.heading);
  assert.ok(followFrame(old,pose,1.5,false).heading>.94);
  assert.equal(followFrame(old,pose,.1,true).heading,1);
  assert.equal(followFrame(null,pose,0,false).heading,1,"after a jump");
});

v8.setFlagsFromString("--expose-gc");
const collect=vm.runInNewContext("gc");
test("no function that a picture needs makes objects of its own, and all together leave next to nothing",()=>{
  const s={...initialState(),motion:{...initialMotion(),phase:"towing",groundSpeed:4,airspeed:5}};
  s.airframe={gear:[1,1,1],compression:[1,1,1],wheelSpeed:[0,0,0],noseWheel:0,stabiliser:0,elevator:[0,0],aileron:[0,0],rudder:0,reverser:[0,0]};
  const before=poseOf(s.motion),now=poseOf(s.motion),mixed=poseOf(s.motion),follow=poseOf(s.motion),data={},m16=new Float64Array(16),q=[0,0,0,0],p=[1,2,3],out=[0,0,0];
  const {wind,modes}=flightData(s,data);
  const move=()=>{s.motion.u+=.001;s.motion.heading+=.0001;mixed.heading+=.0001;};
  const steps={
    writeAirframe:()=>{move();writeAirframe(s.airframe,s,1/60);},
    poseOf:()=>{move();poseOf(s.motion,now);},
    poseBetween:i=>{poseBetween(before,now,(i%10)/10,mixed);},
    poseMatrix:()=>{move();poseMatrix(mixed,m16);},
    poseQuaternion:()=>{move();poseQuaternion(mixed,q);},
    intoShip:()=>{move();intoShip(mixed,p,out);directionIntoShip(mixed,p,out);},
    followFrame:()=>{move();followFrame(follow,mixed,1/60,false,follow);},
    flightData:()=>{move();flightData(s,data);}
  };
  const single={...steps},all=Object.values(steps);
  Object.assign(steps,{
    // In flight, with an engine lost. Numbers that go from one function to the next may take 16 bytes each; no function can avoid that.
    "everything of a picture in the climb":i=>{
      if(!i){Object.assign(s.motion,{phase:"climb",airspeed:80,height:100,liftOff:10,plan:takeoffPlan(64000)});s.engines[0].phase="idle";}
      s.motion.height+=.0001;for(const step of all)step(i);
    }
  });
  for(const [name,step] of Object.entries(steps)){
    for(let i=0;i<100000;i++)step(i);
    collect();
    const start=process.memoryUsage().heapUsed;
    for(let i=0;i<20000;i++)step(i);
    const bytes=(process.memoryUsage().heapUsed-start)/20000;
    assert.ok(bytes<(name in single?16:256),name+": "+bytes+" bytes a call"); // the smallest object takes more than 16
  }
  assert.ok(data.wind===wind&&data.modes===modes,"the same objects again");
});
