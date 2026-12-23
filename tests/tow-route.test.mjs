// SPDX-License-Identifier: GPL-2.0-only
// The way from the stand to the runway: wheels on the pavement, wings clear of everything, turns that the aircraft can make.
import test from "node:test";
import assert from "node:assert/strict";
import {HOLDING_POSITION,OBSTACLES,OUR_STAND,POINTS,RUNWAY,STANDS,TAXIWAY_WIDTH} from "../src/airport-logic.mjs";
import {MAX_STEERING,MAX_TAKEOFF_MASS,NOSE_OVERHANG,OUTER_WHEEL,OUTLINE,SPAN,WHEELBASE,noseWheelOf,parkedAt,pointOf} from "../src/aircraft-size-logic.mjs";
import {SHEAR_PIN,TAXI_SPEEDS,TOW_SPEEDS,TURNING,buildRoute,drawbarPull,largestTurn,ourRoute,poseAt,reachIn,speedLimits} from "../src/tow-route-logic.mjs";

const route=buildRoute(),limits=speedLimits(route),DEGREE=Math.PI/180;
const poses=Array.from({length:route.count},(_,i)=>({s:route.s[i],u:route.u[i],v:route.v[i],heading:route.heading[i],noseWheel:route.noseWheel[i]}));
const pushed=poses.filter(p=>p.s<=route.pushEnd),towed=poses.filter(p=>p.s>route.pushEnd);

function toSegment([u,v],[u0,v0],[u1,v1]){
  const du=u1-u0,dv=v1-v0,t=Math.max(0,Math.min(1,((u-u0)*du+(v-v0)*dv)/(du*du+dv*dv||1)));
  return Math.hypot(u-u0-t*du,v-v0-t*dv);
}
const outlineOf=pose=>OUTLINE.map(([ahead,right])=>pointOf(pose,ahead,right));
const edges=points=>points.map((p,i)=>[p,points[(i+1)%points.length]]);
/** Least distance between two outlines that do not cross. */
const between=(a,b)=>Math.min(...a.flatMap(p=>edges(b).map(e=>toSegment(p,...e))),...b.flatMap(p=>edges(a).map(e=>toSegment(p,...e))));

test("the route begins on stand 88 and ends in line with runway 10",()=>{
  const first=poseAt(route,0,{}),last=poseAt(route,route.end,{}),stand=parkedAt(OUR_STAND);
  assert.ok(Math.hypot(first.u-stand.u,first.v-stand.v)<1e-6&&Math.abs(first.heading-stand.heading)<1e-9);
  assert.ok(Math.abs(last.v)<.1&&Math.abs(last.heading-2*Math.PI)<.1*DEGREE&&last.u<RUNWAY.length*.06,JSON.stringify(last));
  assert.deepEqual(buildRoute(),route,"always the same");
});
test("the position never jumps and the main wheels never slip sideways",()=>{
  for(let i=1;i<poses.length;i++){
    const a=poses[i-1],b=poses[i],du=b.u-a.u,dv=b.v-a.v,heading=(a.heading+b.heading)/2;
    assert.ok(Math.hypot(du,dv)<.6,"jump at "+a.s);
    assert.ok(Math.abs(b.heading-a.heading)<2.5*DEGREE,"heading at "+a.s);
    assert.ok(Math.abs(-du*Math.sin(heading)+dv*Math.cos(heading))<.01,"slip at "+a.s);
  }
  const speedy=route.count-2,p=poseAt(route,(route.s[speedy]+route.s[speedy+1])/2,{});
  assert.ok(Math.abs(p.u-(route.u[speedy]+route.u[speedy+1])/2)<1e-9);
});
test("the nose wheel stays far below its limit",()=>{
  const most=list=>Math.max(...list.map(p=>Math.abs(p.noseWheel)));
  assert.ok(most(pushed)<30*DEGREE&&most(towed)<30*DEGREE&&MAX_STEERING>70*DEGREE);
  // At most about ten degrees of steering each second at the speed of that place.
  for(let i=1;i<pushed.length;i++)assert.ok(Math.abs(pushed[i].noseWheel-pushed[i-1].noseWheel)/(pushed[i].s-pushed[i-1].s)*TOW_SPEEDS.push<10*DEGREE);
});
test("nose wheel and main wheels stay on the pavement",()=>{
  // Each way as a strip around its centre line. Fillets inside the corners are left out, which is the stricter test.
  const p=id=>[POINTS[id].u,POINTS[id].v],W=TAXIWAY_WIDTH;
  const apron=[OUR_STAND.u,POINTS.N1.v];
  const strips=[
    [apron,[OUR_STAND.u,OUR_STAND.v],60],[p("N1/CC"),p("N1"),W.N1],[p("N1/CC"),p("N2/CC"),W.CC],[p("N2/CC"),p("W/CC"),W.CC],
    [p("W/CC"),p("W bend"),W.W],[p("W bend"),p("W jog east"),W.W],[p("W jog east"),p("W jog west"),W.W],[p("W jog west"),p("W parallel"),W.W],
    [p("W parallel"),p("W corner"),W.W],[p("W corner"),[POINTS["W corner"].u,0],W.W],[[0,0],[RUNWAY.length,0],RUNWAY.width]
  ];
  let inside=0;
  for(const pose of poses)for(const [ahead,right] of [[WHEELBASE,0],[0,OUTER_WHEEL],[0,-OUTER_WHEEL]]){
    const q=pointOf(pose,ahead,right),room=Math.max(...strips.map(([a,b,width])=>width/2-toSegment(q,a,b)));
    if(room>0)inside++;
    // In the sharp corners the line cuts across; there the chart shows wide fillets.
    else assert.ok([["N1/CC",32],["W/CC",32],["W corner",32],["W parallel",45]].some(([id,near])=>Math.hypot(q[0]-POINTS[id].u,q[1]-POINTS[id].v)<near)
      &&room>-9,"off the pavement by "+-room+" at "+q);
  }
  assert.ok(inside/poses.length/3>.97,"share "+inside/poses.length/3);
});
test("wings and tail stay clear of parked aircraft, buildings and the fence",()=>{
  const others=Object.values(STANDS).filter(s=>s!==OUR_STAND).map(s=>({id:"stand "+s.id,points:outlineOf(parkedAt(s))}));
  for(const o of OBSTACLES)others.push(o.box?{id:o.id,points:[[o.box[0],o.box[2]],[o.box[1],o.box[2]],[o.box[1],o.box[3]],[o.box[0],o.box[3]]]}:{id:o.id,line:o.line});
  const least={};
  for(let i=0;i<poses.length;i+=4){
    const mine=outlineOf(poses[i]);
    for(const {id,points,line} of others){
      const room=points?between(mine,points):Math.min(...mine.flatMap(q=>line.slice(1).map((end,k)=>toSegment(q,line[k],end))));
      least[id]=Math.min(least[id]??Infinity,room);
    }
  }
  // Parked side by side the wing tips are about 7.5 m apart; the route never brings anything closer than that.
  for(const [id,room] of Object.entries(least))assert.ok(room>7,id+": "+room.toFixed(1)+" m");
});
test("the nose stops before the holding marking",()=>{
  const pose=poseAt(route,route.hold,{}),nose=pointOf(pose,WHEELBASE+NOSE_OVERHANG),{from,to}=HOLDING_POSITION;
  const room=toSegment(nose,from,to);
  assert.ok(room>2&&room<4.5,"room "+room);
  assert.ok(nose[1]>RUNWAY.width/2+70);
  // No part of the aircraft is past the marking either.
  const side=([u,v])=>(u-from[0])*(to[1]-from[1])-(v-from[1])*(to[0]-from[0]);
  for(const q of outlineOf(pose))assert.equal(Math.sign(side(q)),Math.sign(side(noseWheelOf(pose))));
});
test("the speeds allow every turn and every stop",()=>{
  for(let i=0;i<route.count;i++){
    const speed=limits[i],pushing=route.s[i]<=route.pushEnd;
    assert.ok(speed>0&&speed<=(pushing?TOW_SPEEDS.push:TAXI_SPEEDS.straight));
    const curve=Math.abs(Math.sin(route.noseWheel[i]))/WHEELBASE;
    if(!pushing)assert.ok(speed*speed*curve<=TAXI_SPEEDS.sideways+1e-9&&(curve<=.004||speed<=TAXI_SPEEDS.turn));
    if(i)assert.ok((limits[i-1]**2-speed**2)/2/(route.s[i]-route.s[i-1])<=(route.s[i-1]<route.pushEnd?TOW_SPEEDS:TAXI_SPEEDS).brake+1e-9);
  }
  // The heaviest aircraft on a towbar with both engines at idle.
  for(const engines of [0,1,2])for(const backwards of [true,false]){
    const pull=drawbarPull(MAX_TAKEOFF_MASS,engines,backwards);
    assert.ok(pull>0&&pull<SHEAR_PIN,"pull "+pull);
  }
  // Two engines of the LEAP-1A at idle push against the tractor with 825 daN each.
  assert.ok(Math.abs(drawbarPull(MAX_TAKEOFF_MASS,2,true)-67200)<100&&Math.abs(drawbarPull(MAX_TAKEOFF_MASS,2,true)-drawbarPull(MAX_TAKEOFF_MASS,0,true)-16500)<1e-6);
});
test("the push-back is slower in the turn, so that the people at the wing tips can walk along, and changes its speed smoothly",()=>{
  const turns=i=>Math.abs(route.noseWheel[i])>TURNING,far=SPAN/2+1,last=pushed.length-1;
  let v=0,seconds=0,fastest=0,slow=0;
  for(let i=1;i<=last;i++){
    const metres=route.s[i]-route.s[i-1],next=Math.min(limits[i],Math.sqrt(v*v+2*TOW_SPEEDS.accelerate*metres)),needed=2*metres/(v+next);
    assert.ok(next<=(turns(i)?TOW_SPEEDS.turn:TOW_SPEEDS.push)+1e-9);
    assert.ok((next-v)/needed<=TOW_SPEEDS.accelerate+1e-9&&(v-next)/needed<=TOW_SPEEDS.brake+1e-9,"jerk at "+route.s[i]);
    // One metre outside each wing tip, whose outermost point lies 3.6 m behind the main wheels.
    for(const side of [-far,far]){
      const [a,b]=[i-1,i].map(k=>pointOf(poses[k],-3.6,side));fastest=Math.max(fastest,Math.hypot(b[0]-a[0],b[1]-a[1])/metres*next);
    }
    if(turns(i))slow+=metres;
    v=next;seconds+=needed;
  }
  assert.ok(fastest>1.4&&fastest<=1.6,"walks "+fastest);assert.ok(slow>45&&slow<49,"metres of turning "+slow);
  assert.ok(Math.abs(seconds-123)<=1,"seconds "+seconds); // the motion itself needs about 2 s more for its steps: departure.test.mjs
});
test("the length of each part, its angles and its ends are those of the plan",()=>{
  const near=(a,b,by)=>assert.ok(Math.abs(a-b)<=by,a+" instead of "+b),most=list=>Math.max(...list.map(p=>Math.abs(p.noseWheel)))/DEGREE;
  near(route.pushEnd,128.6,.1);near(route.hold-route.pushEnd,1512,1);near(route.end-route.hold,432,1);
  assert.ok(most(pushed)<=25.15&&most(towed)<=24.15);
  const [push,hold,end]=[route.pushEnd,route.hold,route.end].map(s=>poseAt(route,s,{}));
  near(push.u,1455,.1);near(push.v,184.5,.1);near(hold.u,266.3,.6);near(hold.v,134.6,.6);near(end.u,117.4,.1);assert.ok(Math.abs(end.v)<.01);
  near((end.heading-push.heading)/DEGREE,180.4,.5);
  assert.equal(ourRoute(),ourRoute());assert.deepEqual(ourRoute().route,route);
});
test("looking ahead finds the largest angle and stops at the goal",()=>{
  const brute=(from,to)=>Math.max(...poses.filter(p=>p.s>=from-.5&&p.s<=to).map(p=>Math.abs(p.noseWheel)));
  for(let s=0;s<route.end-60;s+=13){
    const found=largestTurn(route,s,s+40);assert.ok(Math.abs(found-brute(s,s+40))<1e-9||found>=brute(s+.5,s+40),"at "+s);
    // Stepped in fine steps of time instead of rows.
    let at=s,v=2;for(let t=0;t<4;t+=.005){v=Math.min(limits[Math.min(route.count-1,poses.findIndex(p=>p.s>at))],v+TAXI_SPEEDS.accelerate*.005);at+=v*.005;}
    const reached=reachIn(route,limits,s,2,route.end,4);
    if(s>route.pushEnd&&limits[poses.findIndex(p=>p.s>s)]>2)assert.ok(Math.abs(reached-at)<.6,"at "+s+": "+reached+" and "+at);
  }
  assert.equal(reachIn(route,limits,route.hold-3,8,route.hold,4),route.hold);
});
