// SPDX-License-Identifier: GPL-2.0-only
// A finger on a control of the panel, the leaves of its tabs, and the horizontal sliders.
import test from "node:test";
import assert from "node:assert/strict";
import {CONTROL_GROUPS,controlsOfGroup} from "../src/controls.mjs";
import {LEAF_HEIGHT,heightOf,leavesOf} from "../src/panel-pages-logic.mjs";
import {ENCODER_PX,KNOB_PX,START_PX,createSlide,rangeIntent} from "../src/panel-slide-logic.mjs";

const start={x:100,y:200};
test("a small movement is still a tap",()=>{
  const slide=createSlide({...start,at:0,last:4,way:44});
  assert.equal(slide.move(100+START_PX-1,200),null);assert.equal(slide.move(103,203),null);assert.ok(slide.move(100,210));
});
test("a lever stays under the finger, and its position follows",()=>{
  const slide=createSlide({...start,at:0,last:4,way:44}),seen=[];
  for(let y=0;y<=200;y+=4){const to=slide.move(100,200+y);if(!to)continue;assert.ok(Math.abs(to.at-Math.min(4,y/44))<1e-9);if(seen.at(-1)!==to.index)seen.push(to.index);}
  assert.deepEqual(seen,[0,1,2,3,4]);
  // Beyond the end it waits until the finger is back.
  slide.move(100,500);assert.equal(slide.move(100,200+176).at,4);assert.equal(slide.move(100,200+88).at,2);
});
test("where the names go upwards, up is more",()=>{
  const slide=createSlide({...start,at:0,last:2,way:-34});
  assert.equal(slide.move(100,166).index,1);assert.equal(slide.move(100,132).index,2);assert.equal(slide.move(100,200).index,0);
});
test("moving sideways over a lever does nothing to it",()=>{
  assert.deepEqual(createSlide({...start,at:1,last:4,way:44}).move(180,202).index,1);
});
test("a position is not taken back and forth at the border between two",()=>{
  const slide=createSlide({...start,at:0,last:4,way:40});
  assert.equal(slide.move(100,222).index,0);assert.equal(slide.move(100,225).index,1);assert.equal(slide.move(100,218).index,1);assert.equal(slide.move(100,215).index,0);
});
test("a knob follows the direction taken first: right or up is more, and its ends save nothing up",()=>{
  const right=createSlide({...start,at:0,last:2});assert.equal(right.move(100+KNOB_PX,190).index,1);
  const up=createSlide({...start,at:0,last:2});assert.equal(up.move(98,200-2*KNOB_PX).index,2);
  up.move(98,20);assert.equal(up.move(98,20+KNOB_PX).index,1);
});
test("a knob without end goes on in both directions",()=>{
  const slide=createSlide({...start,at:0,last:null});
  assert.equal(slide.move(100+10*ENCODER_PX,200).index,10);assert.equal(slide.move(100-3*ENCODER_PX,200).index,-3);
});
test("the first movement on a horizontal slider decides between sliding and scrolling",()=>{
  assert.equal(rangeIntent(3,3),"wait");assert.equal(rangeIntent(9,4),"slide");assert.equal(rangeIntent(-9,4),"slide");assert.equal(rangeIntent(4,-9),"scroll");
});
test("every control is on one leaf, rows stay together, and each leaf fits on a phone",()=>{
  for(const {id} of CONTROL_GROUPS){
    const controls=controlsOfGroup(id),leaves=leavesOf(controls);
    assert.deepEqual(leaves.flat(2),controls,id);
    for(const leaf of leaves)assert.ok(leaf.reduce((sum,row)=>sum+Math.max(...row.map(heightOf))+8,-8)<=LEAF_HEIGHT,id);
  }
  assert.equal(leavesOf(controlsOfGroup("elec")).length,1);
});
