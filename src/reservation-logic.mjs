// SPDX-License-Identifier: GPL-2.0-only
// The ground that belongs to our aircraft: nobody else may drive there. Pure rules, in the runway frame of
// airport-logic.mjs. The traffic of the airport has to ask here; motion-logic.mjs never looks out for vehicles.
//
// A reservation is {count, u, v, radius, runway}: a line of `count` points with everything within `radius` metres of it, and
// the runway with its strip when `runway` is true.
import {OUR_STAND, RUNWAY} from "./airport-logic.mjs";
import {OUTLINE} from "./aircraft-size-logic.mjs";
import {routeGoal} from "./motion-logic.mjs";
import {ourRoute, poseAt} from "./tow-route-logic.mjs";
import {tugPlan} from "./tug-logic.mjs";

const MARGIN = 15;                             // metres around the outline
const STEP = 5;                                // metres between two points of the line
const LONGEST = Math.max(...OUTLINE.map(([ahead, right]) => Math.hypot(ahead, right)));
/** Around the main wheels, whichever way the nose points: a little more than needed beside the fuselage. */
const RADIUS = LONGEST + MARGIN;
const RUNWAY_SIDE = RUNWAY.width / 2 + MARGIN; // from the centre line, 示意

// How far the way is ours in each stage, before the aircraft moves: whoever is there has to have time to leave.
const PUSH = ["clearing", "cabinReady", "coupling", "askPushback", "confirmPush", "chocks", "brakesOff", "pushback"], TAXI = ["askTaxi", "taxi"], RUNWAY_FROM = ["liningUp", "askTakeoff", "lineUp", "takeoff", "over"];
const BESIDE_US = ["uncoupling", "afterStart"]; // the tractor lets go and waits in front of the aircraft
const goalOf = stage => PUSH.includes(stage) ? "pushEnd" : TAXI.includes(stage) ? "hold" : stage === "liningUp" ? "lineUp" : "";

const pose = {};
export const newReservation = () => ({count: 0, u: [], v: [], radius: RADIUS, runway: false});
/** Fills `out`, the same one each time, from where the aircraft is now. */
export function ownReservation(s, out = newReservation()) {
  const m = s.motion, {stage} = s.departure, goal = goalOf(stage);
  const end = goal ? routeGoal(goal) : BESIDE_US.includes(stage) ? m.way + tugPlan(OUR_STAND).ahead : 0;
  const put = (u, v) => {
    out.u[out.count] = u;
    out.v[out.count++] = v;
  };
  out.count = 0;
  out.runway = RUNWAY_FROM.includes(stage);
  put(m.u, m.v);
  for (let way = m.way; way < end;) {
    way = Math.min(end, way + STEP);
    poseAt(ourRoute().route, way, pose);
    put(pose.u, pose.v);
  }
  return out;
}

/** Whether something at u, v that needs `room` metres around itself would be on our ground. */
export function isReserved({count, u, v, radius, runway}, atU, atV, room = 0) {
  if (runway && Math.abs(atV) < RUNWAY_SIDE + room && atU > -RUNWAY_SIDE - room && atU < RUNWAY.length + RUNWAY_SIDE + room) return true;
  const near = (radius + room) ** 2;
  for (let i = 0; i < count; i++) {
    const last = Math.min(i + 1, count - 1), du = u[last] - u[i], dv = v[last] - v[i];
    const share = Math.max(0, Math.min(1, ((atU - u[i]) * du + (atV - v[i]) * dv) / (du * du + dv * dv || 1)));
    if ((atU - u[i] - share * du) ** 2 + (atV - v[i] - share * dv) ** 2 < near) return true;
  }
  return false;
}
