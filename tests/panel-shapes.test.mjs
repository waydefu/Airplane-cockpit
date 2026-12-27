// SPDX-License-Identifier: GPL-2.0-only
// The registry says what every control physically is, and the panel draws it from that. The directions are checked
// against the shipped 3D model, so panel and cockpit cannot disagree.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {CONTROLS,CONTROL_GROUPS,controlById,controlsOfGroup} from "../src/controls.mjs";
import {KINDS} from "../src/controls-kit.mjs";
import {initialState,operate,selectPosition} from "../src/sim.mjs";
import {axisFor,rotationInto} from "../src/feedback-logic.mjs";
import {FEEL_OF_KIND,patternOf} from "../src/haptics-logic.mjs";
import {IR_POSITIONS} from "../src/inertial-logic.mjs";
import {NAME,SHAPES,clockwise,dialPlaces,shapeOf,trackRow} from "../src/panel-shapes-logic.mjs";

const meta=JSON.parse(fs.readFileSync(new URL("../public/assets/a320/cockpit.opt.json",import.meta.url),"utf8"));
const ofKind=(...kinds)=>CONTROLS.filter(c=>kinds.includes(c.motion.kind)&&c.positions);
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
// Out of the panel towards the pilot: down on the overhead panel, back on the glareshield, up on the pedestal.
const towardsPilot=pivot=>pivot[1]>.8?[.365,-.931,0]:pivot[1]>.3?[1,0,0]:[0,1,0];

test("what each control is on the aircraft",()=>{
  const is=(kind,...ids)=>ids.forEach(id=>assert.equal(controlById(id).motion.kind,kind,id));
  is("knob","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","eng_mode","XbleedKnb","LeftWiperKnb","RightWiperKnb");
  is("dimmer","OHPMarkLtKnb","integ_lt","flood_lt_main","flood_lt_ped");
  is("encoder","spd-sel","hdg_sel","alt-sel");
  is("switch","BeaconLtSwtch","SeatBeltSwtch","StrobeLtSwtch","WingLtSwtch","NavLogoLtSwtch","TurnoffLtSwtch","LandingLtSwtch",
    "LandingLtRSwtch","NoseLtSwtch","DomeLtSwtch","AnnunciatorLtSwtch");
  is("lever","Lcutoff","Rcutoff","FlapsLever","SpdBrk","thr_l_body","thr_r_body");is("handle","ParkBrk");
  // The model's own names agree: a "Knb" turns, a "Swtch" is a toggle, a "Btn" is pushed.
  for(const c of CONTROLS){
    if(/Knb$/.test(c.id))assert.match(c.motion.kind,/^(knob|dimmer)$/,c.id);
    if(/Swtch$/.test(c.id))assert.equal(c.motion.kind,"switch",c.id);
    if(/Btn\d?$/.test(c.id))assert.equal(c.motion.kind,"button",c.id);
  }
});
test("every kind has a shape and a haptic, and only push buttons and EMER EXIT LT have a lamp",()=>{
  assert.deepEqual(Object.keys(SHAPES).sort(),Object.keys(KINDS).sort());
  for(const kind of Object.keys(KINDS))assert.ok(patternOf(FEEL_OF_KIND[kind],"middle"),kind);
  for(const c of CONTROLS){
    assert.ok(shapeOf(c),c.id);
    // The OFF light of EMER EXIT LT is a square of its own beside the switch.
    if(c.motion.kind!=="button"&&c.id!=="EmerExtLtSwtch")assert.ok(!c.legend&&!c.lamps,c.id+" is never lit");
    if(!c.group||["button","encoder"].includes(c.motion.kind))continue;
    assert.equal(c.positions.length,c.motion.stops.length,c.id);
    const s=initialState();operate(s,"ExtPwrBtn");
    c.positions.forEach((name,i)=>{selectPosition(s,c.id,i);if(c.position(s)===i)assert.equal(c.motion.angle(s),c.motion.stops[i],c.id+" at "+name);});
  }
});
test("knobs, dimmers and handles list their positions clockwise, as the pilot sees them",()=>{
  for(const c of CONTROLS.filter(c=>["knob","dimmer","encoder","handle"].includes(c.motion.kind))){
    const {pivot,direction}=axisFor(c.id,meta),out=dot(direction,towardsPilot(pivot));
    assert.ok(c.motion.kind==="handle"?out>.9:out<-.9,c.id+": the panel would draw it turning the wrong way");
    if(!c.positions)continue;
    const seen=c.motion.stops.map(d=>clockwise(c.motion,d));
    assert.deepEqual(seen,[...seen].sort((a,b)=>a-b),c.id);
  }
});
test("switches and levers list their positions from front to back",()=>{
  for(const c of ofKind("switch","lever")){
    const {pivot,direction}=axisFor(c.id,meta),tip=towardsPilot(pivot);
    const back=c.motion.stops.map(d=>rotationInto([],direction,d).slice(0,3).reduce((sum,v,i)=>sum+v*tip[i],0));
    for(let i=1;i<back.length;i++)assert.ok(back[i]>back[i-1]+.1,c.id+" at "+c.positions[i]);
  }
  // On the overhead panel the back is the upper end, on the pedestal the front is.
  assert.equal(trackRow(controlById("StrobeLtSwtch").motion,2),0);assert.equal(trackRow(controlById("FlapsLever").motion,0),0);
});
test("the three ADIRS selectors stand as in the cockpit: 1, 3, 2 from left to right",()=>{
  const shown=controlsOfGroup("irs"),z=shown.map(c=>axisFor(c.id,meta).pivot[2]);
  assert.deepEqual(shown.map(c=>c.panelLabel||c.label),["IR 1","IR 3","IR 2"]);
  assert.deepEqual(z,[...z].sort((a,b)=>b-a),"+z is the captain's side");
  shown.forEach(c=>{
    const s=initialState();operate(s,"ExtPwrBtn");selectPosition(s,c.id,2);
    assert.deepEqual(c.positions,IR_POSITIONS);assert.equal(s.ir[c.id[2]-1],2,"the knob sets the unit in its name");
  });
});
test("a tab that says how its controls sit says it for all of them, and as in the 3D model",()=>{
  const rows=group=>Object.values(Object.groupBy(controlsOfGroup(group),c=>c.place[0]));
  for(const {id} of CONTROL_GROUPS){
    const shown=controlsOfGroup(id);if(!shown.some(c=>c.place))continue;
    const cells=shown.map(c=>{assert.equal(c.place?.length,2,c.id+" needs a place, like the others in "+id);return c.place.join();});
    assert.equal(new Set(cells).size,cells.length,id+": two controls in one cell");
    assert.ok(shown.every(c=>c.place[0]>=1&&c.place[1]>=1&&c.place[1]<=3),id+": the plate has three columns");
    for(const row of rows(id))for(let i=1;i<row.length;i++){
      const [a,b]=[row[i-1],row[i]].map(c=>axisFor(c.id,meta).pivot);
      // +z is the captain's side. Only neighbours in one row of one panel have an order, not SEAT BELTS and PARK BRK.
      if(Math.abs(a[0]-b[0])<.04&&Math.abs(a[1]-b[1])<.1)assert.ok(a[2]>b[2],row[i-1].id+" is left of "+row[i].id);
    }
  }
  const names=group=>controlsOfGroup(group).map(c=>c.panelLabel||c.label);
  assert.deepEqual(names("exterior"),["STROBE","BEACON","WING","NAV & LOGO","TURN OFF","LAND L","LAND R","NOSE","WIPER L","WIPER R"]);
  assert.deepEqual(names("eng").slice(0,6),["MASTER 1","ENG MODE","MASTER 2","ENG 1 BLD","X BLEED","ENG 2 BLD"]);
  assert.deepEqual(rows("hyd").at(-1).map(c=>c.label),["SPEED BRK","FLAPS"]);
});
test("NAV & LOGO has the marks of the panel, and says in words what they mean",()=>{
  const c=controlById("NavLogoLtSwtch"),s=initialState();
  assert.deepEqual(c.positions,["OFF","1","2"]);
  assert.deepEqual([0,1,2].map(i=>{selectPosition(s,c.id,i);return c.stateText(s);}),["關閉","第 1 組","第 2 組"]);
});
test("names around a knob never overlap and keep to their own side",()=>{
  for(const c of ofKind("knob","handle")){
    const degrees=c.motion.stops.map(d=>clockwise(c.motion,d)),{places,above,below}=dialPlaces(degrees),columns={};
    places.forEach((p,i)=>{
      assert.ok(p.y-NAME/2>=-above-8&&p.y+NAME/2<=below+8,c.id+" "+c.positions[i]+" leaves the control");
      assert.ok(NAME/2-Math.abs(p.text)>=14,c.id+" "+c.positions[i]+": a tap just beside the word would mean another name");
      if(p.column==="left")assert.ok(degrees[i]<0,c.id);
      if(["right","beside"].includes(p.column))assert.ok(degrees[i]>0,c.id);
      (columns[p.column]??=[]).push(p.y);
    });
    for(const ys of Object.values(columns))for(let i=1;i<ys.length;i++)assert.ok(ys[i]-ys[i-1]>=NAME,c.id);
  }
  // Angles nobody has used yet still give a usable list.
  const four=dialPlaces([-60,-20,20,60]);assert.equal(new Set(four.places.map(p=>p.y)).size,4);
});
