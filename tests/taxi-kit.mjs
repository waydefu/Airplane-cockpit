// SPDX-License-Identifier: GPL-2.0-only
// An aircraft that the user steers, for several tests: put anywhere at the beginning of the taxi, and somebody who can steer.
import assert from "node:assert/strict";
import {noseWheelOf} from "../src/aircraft-size-logic.mjs";
import {startDeparture} from "../src/departure-logic.mjs";
import {initialMotion,routeGoal} from "../src/motion-logic.mjs";
import {askByHand,chooseHand} from "../src/taxi-control-logic.mjs";
import {between,nearestOnLine} from "../src/taxi-line-logic.mjs";
import {TAXI_ANSWERS} from "../src/taxi-texts.mjs";
import {ourRoute,poseAt,speedLimitAt} from "../src/tow-route-logic.mjs";
import {atStage,follower,moving,readyToLeave,until} from "./motion-kit.mjs";

export const {route,limits}=ourRoute(),HOLD=routeGoal("hold");
export const first=readyToLeave();startDeparture(first.s);until(first,atStage("taxi"),900);
/** The user has just taken over, `way` metres along the route or at `place`, at this speed. */
export function byHand(way=route.pushEnd,{speed=0,stage="taxi",...place}={}){
  const flight=moving(structuredClone(first.s)),{s}=flight,goal=routeGoal(stage==="taxi"?"hold":"lineUp");
  s.departure={...structuredClone(first.s.departure),stage};
  s.motion={...initialMotion(),phase:"standing",way,furthest:way,goal};poseAt(route,way,s.motion);
  assert.equal(chooseHand(s),TAXI_ANSWERS.taken);Object.assign(s.motion,{noseWheel:0,...place,groundSpeed:speed});flight.user=follower();return flight;
}
export const place=m=>[m.u,m.v,m.heading];
export const off=m=>nearestOnLine(noseWheelOf(m),route.pushEnd,m.goal).off;
/** Somebody who follows the line by looking ahead of the nose, with the controls that the page has. */
export function driver(s,{top=6,ahead=9}={}){
  const m=s.motion,at=nearestOnLine(noseWheelOf(m),m.goal>HOLD?HOLD:route.pushEnd,m.goal),aim=Math.min(route.end,at.way+ahead),target=noseWheelOf(poseAt(route,aim,{})),nose=noseWheelOf(m);
  const angle=between(m.heading,aim-at.way<3?0:Math.atan2(target[1]-nose[1],target[0]-nose[0])),steer=Math.sign(angle)*Math.min(1,(Math.abs(angle)/(70*Math.PI/180))**(1/1.7));
  const wanted=Math.min(top,speedLimitAt(route,limits,at.way),Math.sqrt(2*.5*Math.max(0,m.goal-at.way-3)));
  askByHand(s,{steer,power:m.groundSpeed<wanted-.3?.8:0,brake:m.groundSpeed>wanted+.3||wanted<.3?.3:0});
}
