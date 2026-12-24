// SPDX-License-Identifier: GPL-2.0-only
// The change between the user and the demonstration: back to the line from everywhere without a jump, or a reason why not.
import test from "node:test";
import assert from "node:assert/strict";
import {departureView} from "../src/departure-view-logic.mjs";
import {askByHand,chooseHand,chooseProgram} from "../src/taxi-control-logic.mjs";
import {legsOnPavement} from "../src/taxi-ground-logic.mjs";
import {JOINS,TAXI_ANSWERS} from "../src/taxi-texts.mjs";
import {poseAt} from "../src/tow-route-logic.mjs";
import {atStage,until,wait} from "./motion-kit.mjs";
import {HOLD,byHand,driver,first,off,place,route} from "./taxi-kit.mjs";

test("the demonstration takes it back from beside the line without any jump, and on to the runway",()=>{
  for(const [way,side,turned,speed] of [[200,4,.3,3],[250,-4,-.3,0],[340,2,-.4,2],[700,-5,.2,6],[1000,3,.5,4],[1300,5,-.2,8],[1560,-3,.2,3]]){
    const pose=poseAt(route,way,{}),h=pose.heading,flight=byHand(way,{u:pose.u-Math.sin(h)*side,v:pose.v+Math.cos(h)*side,heading:h+turned,speed}),{s}=flight;
    assert.equal(chooseProgram(s),TAXI_ANSWERS.givenJoin,way+"");let last=place(s.motion),wheel=s.motion.noseWheel;
    until(flight,atStage("holding"),900,x=>{
      const m=x.motion;assert.ok(Math.hypot(m.u-last[0],m.v-last[1])<=Math.max(m.groundSpeed,.5)*.021+.003&&Math.abs(m.heading-last[2])<.02,"jump at "+m.way);
      assert.equal(legsOnPavement(m),3,"at "+m.way);assert.ok(Math.abs(m.noseWheel-wheel)<.01);last=place(m);wheel=m.noseWheel;
    });
    assert.ok(Math.abs(off(s.motion))<.1);
  }
});
test("told too late, too close or the wrong way round, it says why and changes nothing",()=>{
  for(const [set,why] of [[[HOLD-8,{speed:7}],"fast"],[[HOLD+11],"beyond"],[[1300,{heading:poseAt(route,1300,{}).heading+Math.PI}],"narrow"]]){
    const {s}=byHand(...set),before=structuredClone(s.motion);assert.match(chooseProgram(s),new RegExp(JOINS[why]));
    assert.deepEqual(s.motion,before);assert.equal(s.departure.byHand,true);
  }
});
test("while it rolls the demonstration steers until the first touch",()=>{
  const flight=byHand(),{s}=flight;chooseProgram(s);wait(flight,40);assert.ok(s.motion.groundSpeed>2);
  assert.equal(chooseHand(s),TAXI_ANSWERS.soon);wait(flight,5);assert.equal(s.motion.driver,"join");assert.match(departureView(s).who,/碰操縱板/);
  askByHand(s,{steer:0});assert.equal(s.motion.driver,"join");const at=place(s.motion);askByHand(s,{steer:.2});assert.equal(s.motion.driver,"hand");assert.deepEqual(place(s.motion),at);
  assert.equal(departureView(s).who,"你在操作");
});
