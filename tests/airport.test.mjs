// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {DEPARTURE_OBSTACLES,HOLDING_POSITION,OUR_STAND,POINTS,RUNWAY,STANDS,parsePosition,toRunwayFrame,trueBearing,tugKindOf} from "../src/airport-logic.mjs";
import {LENGTH,NOSE_OVERHANG,OUTER_WHEEL,OUTLINE,SPAN,TRACK,TURNING_RADII,WHEELBASE,noseWheelOf,parkedAt,pointOf} from "../src/aircraft-size-logic.mjs";

const near=(actual,wanted,within,what="")=>assert.ok(Math.abs(actual-wanted)<=within,what+" "+actual+" instead of "+wanted);
const apart=(a,b)=>Math.hypot(a.u-b.u,a.v-b.v);

test("published positions become metres along and beside the runway",()=>{
  near(parsePosition("250412.18N 1213222.64E")[0],25.0700500,1e-6);
  assert.throws(()=>parsePosition("2504 1213222E"),/not a position/);
  const end=toRunwayFrame("250408.89N 1213355.53E");
  near(end.u,RUNWAY.length,1,"the thresholds are as far apart as the runway is long");
  near(end.v,0,1e-6);
  near(trueBearing(0),92.22,1e-9);
  near(trueBearing(Math.PI),272.22,1e-9);
  near(trueBearing(2*Math.PI),92.22,1e-9);
});
test("every point lies beside its neighbours, so a slip in a published table cannot come in",()=>{
  // N2/CC is printed 250003.02N in the AIP. As printed it lies kilometres away.
  assert.ok(apart(toRunwayFrame(POINTS["N2/CC"].printed),POINTS.CC)>7000);
  for(const [a,b,most] of [["N1/CC","CC",35],["CC","N2/CC",25],["N2/CC","W/CC",200],["N1/CC","N1",305],["W","WH/W",20]])
    assert.ok(apart(POINTS[a],POINTS[b])<most,a+" to "+b+": "+apart(POINTS[a],POINTS[b]));
  for(const p of Object.values(POINTS))assert.ok(p.u>0&&p.u<RUNWAY.length&&p.v>-1&&p.v<520,p.id);
  near(POINTS["W/RWY"].v,0,1,"W meets the centre line of the runway");
  for(const p of [...Object.values(POINTS),...Object.values(STANDS)])assert.ok(["eAIP","chart"].includes(p.source));
});
test("the holding marking lies across W, clear of the runway",()=>{
  const [[u0,v0],[u1,v1]]=[HOLDING_POSITION.from,HOLDING_POSITION.to];
  assert.ok(Math.min(v0,v1)>RUNWAY.width/2+50);
  const across=Math.atan2(v1-v0,u1-u0),along=Math.atan2(POINTS["W parallel"].v-POINTS["W jog west"].v,POINTS["W parallel"].u-POINTS["W jog west"].u);
  near(Math.abs(Math.cos(across-along)),0,.15,"at right angles to W");
});
test("the stands of apron 3 are one row, far enough apart for the aircraft",()=>{
  const row=["90","89","88","87","86"].map(id=>STANDS[id]);
  for(let i=1;i<row.length;i++)assert.ok(row[i].u-row[i-1].u>SPAN+5,row[i].id);
  near(trueBearing(OUR_STAND.heading),182.22,1e-9);
  const main=parkedAt(OUR_STAND),nose=noseWheelOf(main);
  near(nose[0],OUR_STAND.u,1e-9);near(nose[1],OUR_STAND.v,1e-9);
  near(OUR_STAND.v-main.v,WHEELBASE,1e-9,"the nose points away from the runway");
});
test("the outline has the published size and turns on the published circles",()=>{
  const ahead=OUTLINE.map(p=>p[0]),right=OUTLINE.map(p=>p[1]);
  near(Math.max(...ahead)-Math.min(...ahead),LENGTH,.01);near(Math.max(...right)-Math.min(...right),SPAN,.01);
  for(const [degrees,rightWheel,leftWheel,noseWheel,wing,nose,tail] of TURNING_RADII){
    // The middle of the main wheels turns on R; a circle around a point R to the left of it.
    const R=WHEELBASE/Math.tan(degrees*Math.PI/180),radius=(x,y)=>Math.hypot(x,R+y);
    const farthest=from=>Math.max(...OUTLINE.filter(from).map(([x,y])=>radius(x,y)));
    near(R+OUTER_WHEEL,leftWheel,.35,degrees+" outer wheel");
    near(R-(TRACK-OUTER_WHEEL),rightWheel,.35,degrees+" inner wheel, its face away from the circle's centre");
    near(radius(WHEELBASE,0),noseWheel,.45,degrees+" nose wheel");
    near(farthest(([,y])=>y===SPAN/2),wing,.6,degrees+" wing tip");
    near(radius(WHEELBASE+NOSE_OVERHANG,0),nose,.6,degrees+" nose");
    near(farthest(([x,y])=>x<-15&&y>4),tail,.6,degrees+" tailplane");
  }
  assert.ok(TRACK<2*OUTER_WHEEL);
  assert.deepEqual(pointOf({u:10,v:20,heading:Math.PI/2},5,2).map(x=>Math.round(x*1e6)/1e6),[8,25]);
});
test("the published obstacles stand beyond the end of the runway",()=>{
  for(const o of DEPARTURE_OBSTACLES)assert.ok(o.u>RUNWAY.length+200&&o.top>10,o.id);
});
test("a stand with a bridge gets the tractor without a tow bar, every other one that with a bar",()=>{
  for(const stand of Object.values(STANDS)){
    assert.equal(stand.boarding,+stand.id>=4&&+stand.id<=11?"bridge":"apron",stand.id);
    assert.equal(tugKindOf(stand),stand.boarding==="bridge"?"cradle":"bar",stand.id);
  }
  assert.equal(tugKindOf(OUR_STAND),"bar");assert.equal(tugKindOf({boarding:"bridge"}),"cradle");
});
