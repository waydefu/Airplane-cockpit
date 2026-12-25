// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {CROWDED_PX,aimAt,clearOf,createPlaces,project,slides} from "../src/aim-logic.mjs";
import {CONTROLS,controlById} from "../src/controls.mjs";
import {LOOK_LIMITS,dragPose,radiansPerPixel,readDirection,zoomPose} from "../src/look-logic.mjs";
import {initialState,selectPosition} from "../src/sim.mjs";
import {STEPS} from "../src/guide.mjs";
import {PUMP_BUTTONS} from "../src/controls-fuel.mjs";
import {asideOf,tagPlace} from "../src/grip-panel.mjs";
import {views,writePose,POSE_SIZE} from "../src/views.mjs";

const places=createPlaces(JSON.parse(fs.readFileSync(new URL("../public/assets/a320/cockpit.opt.json",import.meta.url),"utf8")));
const UPRIGHT={width:412,height:780},ACROSS={width:870,height:380},cold=initialState();
const poseOf=(id,offsetX=0,offsetY=0)=>{const pose=writePose(new Float64Array(POSE_SIZE),id);pose[7]=offsetX;pose[8]=offsetY;return pose;};
const near=(a,b,limit,what)=>assert.ok(Math.abs(a-b)<limit,what+": "+a+" instead of "+b);
const visible=(p,size)=>p.depth>0&&p.x>=0&&p.y>=0&&p.x<=size.width&&p.y<=size.height;
/** Everything that is pressed at once and shows in its first view: [control, pose, its place]. */
const pressed=size=>places.operable.map(controlById).filter(c=>!c.grip).map(c=>{const pose=poseOf(c.views[0]);return [c,pose,project(pose,places.centre(c.id,cold),size)];}).filter(([,,p])=>visible(p,size));

test("points land where the camera of three.js 0.186.1 shows them",()=>{
  // width, height, shift of the picture, view, point, x, y: written down from THREE.PerspectiveCamera.
  for(const [width,height,ox,oy,view,point,x,y] of [
    [412,780,0,32,"power",[.11337,1.00809,.01979],169.52,262.94],[412,780,0,32,"fcu",[-.35913,.47336,.0489],146.47,366.3],
    [412,780,0,32,"pedestal",[.04551,-.1181,-.08005],310.53,479.53],[412,780,0,32,"pedestal",[-.37561,-.06749,.05105],137.26,228.87],
    [870,380,38,0,"power",[.11337,1.00809,.01979],379.23,143.69],[870,380,38,0,"fcu",[-.35913,.47336,.0489],368,194.04],
    [870,380,38,0,"pedestal",[.04551,-.1181,-.08005],447.92,249.21],[870,380,38,0,"pedestal",[-.37561,-.06749,.05105],363.51,127.09]]){
    const p=project(poseOf(view,ox,oy),point,{width,height});near(p.x,x,.05,view);near(p.y,y,.05,view);
  }
  assert.ok(project(poseOf("captain"),[5,.6,.5],UPRIGHT).depth<0,"behind the eye");
});
test("the head turns so that a control comes to any spot, also straight overhead",()=>{
  let turned=0;
  for(const size of [UPRIGHT,ACROSS])for(const c of places.operable.map(controlById)){
    const pose=poseOf(c.views[0],20,10),eye=[...pose.slice(0,3)],point=places.centre(c.id,cold);
    for(const [x,y] of [[.5,.5],[.3,.4],[.65,.6]]){
      aimAt(pose,point,x*size.width,y*size.height,size);const p=project(pose,point,size);
      if(Math.hypot(p.x-x*size.width,p.y-y*size.height)<.01){turned++;continue;}
      // Out of reach: the head would have to turn past its limits, or to tilt, for a point so near the zenith.
      const {pitch}=readDirection(pose),scale=radiansPerPixel(pose[6],size.height),right=(x*size.width-size.width/2+20)*scale,up=(size.height/2-y*size.height-10)*scale;
      const d=point.map((v,i)=>v-pose[i]),steep=Math.abs(d[1])/Math.hypot(...d)*Math.hypot(right,up,1)>Math.hypot(up,1);
      assert.ok(steep||pitch<=LOOK_LIMITS.pitchDown+1e-9||pitch>=LOOK_LIMITS.pitchUp-1e-9,c.id);
    }
    assert.deepEqual([...pose.slice(0,3)],eye);
  }
  assert.ok(turned>places.operable.length*6*.8,turned+" of "+places.operable.length*6);
});
test("crowded buttons come closer once, stay under the finger, and can then be pressed",()=>{
  for(const size of [UPRIGHT,ACROSS])for(const [c,pose,p] of pressed(size)){
    const x=p.x+6,y=p.y-5,closer=places.closer(c.id,cold,pose,size,x,y),spacing=places.spacing(c.id,cold,pose,size);
    if(!closer){assert.ok(spacing>=CROWDED_PX,c.id);continue;}
    assert.ok(spacing<CROWDED_PX,c.id);
    const now=project(closer,places.centre(c.id,cold),size);assert.ok(Math.hypot(now.x-x,now.y-y)<1,c.id);
    assert.equal(places.closer(c.id,cold,closer,size,x,y),null,c.id+" must be pressed by the second tap");
    // Only the ECAM keys are so small that the narrowest field of view still leaves them close together.
    assert.ok(places.spacing(c.id,cold,closer,size)>=(c.group==="ecam"?30:48),c.id);
  }
});
test("which buttons ask for a second tap on the phone",()=>{
  const crowded=size=>new Set(pressed(size).filter(([c,pose,p])=>places.closer(c.id,cold,pose,size,p.x,p.y)).map(([c])=>c.id));
  const upright=crowded(UPRIGHT),across=crowded(ACROSS);
  for(const id of ["BatteryBtn1","ExtPwrBtn","APUMasterBtn","LFuelTank1Btn"])assert.ok(!upright.has(id),id);
  for(const id of ["BatteryBtn1","BatteryBtn2","BeaconLtSwtch","WingLtSwtch","LFuelTank1Btn","ecam_eng"])assert.ok(across.has(id),id);
  for(const id of ["ExtPwrBtn","APUMasterBtn","APUStartBtn","APUBleedBtn"])assert.ok(!across.has(id),id);
  for(const id of upright)assert.ok(["irs","ecam"].includes(controlById(id).group),id);
});
test("a neighbour without a function does not count",()=>{
  const pose=poseOf("fcu"),own=project(pose,places.centre("fd1",cold),ACROSS);let least=Infinity;
  for(const id of places.operable){if(id==="fd1")continue;const p=project(pose,places.centre(id,cold),ACROSS);if(p.depth>0)least=Math.min(least,Math.hypot(p.x-own.x,p.y-own.y));}
  near(places.spacing("fd1",cold,pose,ACROSS),least,1e-9,"fd1");assert.ok(!places.operable.includes("ap1"));
  assert.equal(places.operable.length,CONTROLS.filter(c=>!c.unavailable).length);
});
test("levers follow the finger: flaps down for more, masters and overhead switches up for ON",()=>{
  for(const size of [UPRIGHT,ACROSS])for(const at of [0,2,4]){
    const s=initialState();selectPosition(s,"FlapsLever",at);
    const way=places.travel("FlapsLever",s,poseOf("pedestal"),size);assert.ok(way.y>30&&Math.abs(way.x)<way.y,"flaps, from "+at);
  }
  for(const id of ["Lcutoff","Rcutoff"])assert.ok(places.travel(id,cold,poseOf("aftPedestal"),UPRIGHT).y*(controlById(id).grip.positions[1]==="ON"?1:-1)<-20,id);
  assert.ok(places.travel("StrobeLtSwtch",cold,poseOf("apu"),UPRIGHT).y<-20);
  for(const id of ["hdg_sel","eng_mode","BatteryBtn1"])assert.equal(places.travel(id,cold,poseOf("fcu"),UPRIGHT),null,id);
});
test("the ring encloses the part, is never too small for a finger, and follows the lever",()=>{
  for(const c of places.operable.map(controlById)){
    const ring=places.ring(c.id,cold,poseOf(c.views[0]),ACROSS);assert.ok(ring.radius>=18&&ring.radius*2>=ring.part+12-1e-9,c.id);
  }
  const s=initialState(),pose=poseOf("pedestal"),before=places.ring("FlapsLever",s,pose,UPRIGHT).y;
  selectPosition(s,"FlapsLever",4);assert.ok(places.ring("FlapsLever",s,pose,UPRIGHT).y>before+20);
});
test("the bar never lies over the selected control, and the zoom stays",()=>{
  for(const [size,box] of [[UPRIGHT,{left:36,right:376,top:560,bottom:690}],[ACROSS,{left:440,right:780,top:150,bottom:280}]])for(const c of places.operable.map(controlById).filter(c=>c.grip)){
    const pose=poseOf(c.views[0]),point=places.centre(c.id,cold),ring=places.ring(c.id,cold,pose,size);
    if(!visible(ring,size))continue;
    const next=clearOf(box,ring,point,pose,size),now=places.ring(c.id,cold,next||pose,size);
    assert.equal((next||pose)[6],pose[6]);assert.ok(now.x+18<box.left||now.x-18>box.right||now.y+18<box.top||now.y-18>box.bottom,c.id+" at "+now.x+", "+now.y);
    assert.ok(visible(now,size),c.id+" must stay in the picture");
  }
});
test("a lever stays in front of the bar in every position it can take",()=>{
  const box={left:26,right:366,top:548,bottom:674},size={width:393,height:787},s=initialState(),pose=poseOf("pedestal",0,32); // upright, with the guide on
  const now=places.clear("FlapsLever",s,box,pose,size),last=controlById("FlapsLever").grip.positions.length-1;assert.ok(now);
  for(let i=0;i<=last;i++){
    selectPosition(s,"FlapsLever",i);const r=places.ring("FlapsLever",s,now,size);
    assert.ok(r.y+r.radius<=box.top||r.x+r.radius<=box.left,"at "+i);assert.ok(visible(r,size));
  }
  assert.equal(places.clear("FlapsLever",initialState(),box,now,size),null,"once is enough");
});
/** The free part of a picture beside the dock or a panel, for a pose with that shift. */
const framed=(ring,pose,size)=>ring.depth>0&&ring.x>=ring.radius&&ring.y>=ring.radius&&ring.x+ring.radius<=size.width-2*pose[7]&&ring.y+ring.radius<=size.height-2*pose[8];
test("a selected control stays in the picture when the phone is turned, wherever the user was looking",()=>{
  const phone={upright:{width:393,height:851},across:{width:851,height:393}},bars={upright:{left:26,right:366,top:640,bottom:770},across:{left:440,right:780,top:190,bottom:320}};
  const lost=[];
  for(const [from,to] of [["across","upright"],["upright","across"]])for(const view of Object.keys(views))for(const c of places.operable.map(controlById).filter(c=>c.grip)){
    const pose=from==="across"?poseOf(view,38,0):poseOf(view,0,32);if(!framed(places.ring(c.id,cold,pose,phone[from]),pose,phone[from]))continue;
    [pose[7],pose[8]]=to==="across"?[38,0]:[0,32];const size=phone[to],box=bars[to];
    if(!visible(project(pose,places.centre(c.id,cold),size),size))lost.push(c.id+" in "+view);
    const next=places.clear(c.id,cold,box,pose,size)||pose,now=places.ring(c.id,cold,next,size),where=c.id+" in "+view+" "+to+": "+Math.round(now.x)+", "+Math.round(now.y);
    assert.ok(framed(now,next,size),where);assert.ok(now.x+now.radius<=box.left||now.y+now.radius<=box.top||now.x-now.radius>=box.right||now.y-now.radius>=box.bottom,where);
    assert.deepEqual([...next.slice(0,3),...next.slice(6)],[...pose.slice(0,3),...pose.slice(6)],"only the head turns");
  }
  for(const one of ["alt-sel in captain","alt-sel in firstOfficer"])assert.ok(lost.includes(one),one+" is no longer an example");
  // Looking straight away from it: behind the eye, screen positions are mirrored and may seem to be in the picture.
  const away=poseOf("fcu",0,32),point=places.centre("hdg_sel",cold);for(let i=0;i<3;i++)away[3+i]=2*away[i]-point[i];
  assert.ok(project(away,point,phone.upright).depth<0);const back=places.clear("hdg_sel",cold,bars.upright,away,phone.upright);assert.ok(framed(places.ring("hdg_sel",cold,back,phone.upright),back,phone.upright));
});
test("what the guide leads to is in the picture, beside the open panel and after closing it",()=>{
  const ids=new Set([...STEPS.map(step=>step.id),...PUMP_BUTTONS,"BeaconLtSwtch"].filter(Boolean)),turned=[];
  for(const [size,[x,y],[panelX,panelY]] of [[{width:393,height:851},[0,32],[0,230]],[{width:360,height:780},[0,32],[0,215]],[{width:851,height:393},[38,0],[210,0]]])for(const id of ids){
    const pose=poseOf(controlById(id).views[0],panelX,panelY),next=places.clear(id,cold,null,pose,size);
    if(next){turned.push(id);pose.set(next);}
    assert.ok(framed(places.ring(id,cold,pose,size),pose,size),id+" beside the panel");
    pose[7]=x;pose[8]=y;assert.ok(framed(places.ring(id,cold,pose,size),pose,size),id+" without the panel");
  }
  for(const id of ["LFuelTank1Btn","RFuelTank2Btn","BeaconLtSwtch"])assert.ok(turned.includes(id),id);
  assert.equal(places.clear("ExtPwrBtn",cold,null,poseOf("power",0,32),{width:393,height:851}),null,"the head does not turn without need");
});
test("dragging sideways moves the picture as far as the finger in every view, in both settings",()=>{
  for(const size of [UPRIGHT,ACROSS])for(const [id,view] of Object.entries(views))for(const way of [1,-1]){ // 1: look where the finger goes; -1: lookGrab
    const pose=poseOf(id),before=project(pose,view.t,size);
    for(let i=0;i<8;i++)dragPose(pose,way*5,0,size.height);
    const moved=project(pose,view.t,size).x-before.x;assert.equal(Math.sign(moved),-way,id);near(Math.abs(moved),40,4,id);
  }
});
test("two fingers keep any control under them, however steeply one looks at it",()=>{
  for(const size of [UPRIGHT,ACROSS])for(const c of places.operable.map(controlById))for(const id of c.views){
    const pose=poseOf(id,20,10),point=places.centre(c.id,cold),before=project(pose,point,size);if(!visible(before,size))continue;
    for(let i=0;i<12;i++)zoomPose(pose,2.5**(1/12),before.x-size.width/2+20,before.y-size.height/2+10,size.height);
    const now=project(pose,point,size);assert.ok(Math.hypot(now.x-before.x,now.y-before.y)<.01,c.id+" in "+id+" went to "+now.x+", "+now.y+" from "+before.x+", "+before.y);
  }
});
test("only switches and levers are slid along their own way; whatever else has positions is turned",()=>{
  for(const id of ["eng_mode","XbleedKnb","FlapsLever","StrobeLtSwtch"]){
    const {grip,motion,views}=controlById(id);assert.equal(!!places.travel(id,cold,poseOf(views[0]),UPRIGHT),slides({grip,motion}),id);
    for(const kind of ["switch","lever","knob","dimmer","handle","encoder"])assert.equal(slides({grip,motion:{...motion,kind}}),kind==="switch"||kind==="lever",kind);
  }
});
test("the key that leads back leaves room for a second tap at the same spot, and stays in the page",()=>{
  for(const [box,room] of [[{left:148,right:245,top:627,bottom:675},{left:10,right:383}],[{left:733,right:829,top:300,bottom:348},{left:10,right:829}]])
    for(let x=0;x<=900;x+=7)for(let y=250;y<=720;y+=9){
      const by=asideOf({x,y},box,room),left=box.left+by,right=box.right+by;
      const dx=Math.max(left-x,x-right),dy=Math.max(box.top-y,y-box.bottom);
      assert.ok(Math.max(dx,dy)>=36,"at "+x+", "+y+" the key is moved by "+by);
      if(by)assert.ok(left>=room.left&&right<=room.right,"it leaves the page for "+x+", "+y);else assert.equal(by,0);
    }
  assert.equal(asideOf({x:196,y:400},{left:148,right:245,top:627,bottom:675},{left:10,right:383}),0,"out of the way already");
});
test("the name tag is above the finger, inside the picture, and beside the finger at the top",()=>{
  const tag={width:120,height:36};
  assert.deepEqual(tagPlace(200,400,tag,UPRIGHT),{left:140,top:308});
  assert.equal(tagPlace(5,400,tag,UPRIGHT).left,8);assert.equal(tagPlace(410,400,tag,UPRIGHT).left,412-120-8);
  for(const [x,y] of [[60,40],[380,40],[380,0]]){
    const at=tagPlace(x,y,tag,UPRIGHT);assert.ok(at.left>=8&&at.left+120<=404&&at.top>=8);assert.ok(x<at.left||x>at.left+120,"not under the finger");
  }
});
