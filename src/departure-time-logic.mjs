// SPDX-License-Identifier: GPL-2.0-only
// How fast time may run while the aircraft leaves, who carries it and how far each part has got. Pure rules, asked by
// runner.mjs through the page. The words for each `why` are LIMIT_TEXT in departure-texts.mjs.
import {PROCEDURE_TEXT} from "./departure-texts.mjs";
import {openNeeds, stageOf, stageSeconds, underWay} from "./departure-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {inTakeoff, routeGoal} from "./motion-logic.mjs";
import {steersByHand} from "./taxi-control-logic.mjs";
import {parkedLimits} from "./time-logic.mjs";
import {TURNING, largestTurn, ourRoute, reachIn} from "./tow-route-logic.mjs";

const LOOK_AHEAD = 4, LOOK_BACK = 2;           // s: the speed of time runs smoothly, so it has to begin before the turn
const RESTING = 20000;                         // N of both engines, idle being 16500: less than what gets the wheels to turn
const NEAR_RUNWAY = 110;                       // m before the holding position: real time is reached before the last 60

/** Really has speed: only then a change of the speed of time runs smoothly. */
export const isMoving = s => s.motion.groundSpeed > 0 && s.motion.phase !== "ended";
/** The user has the aircraft standing with the hands off the controls: nothing moves before they are touched. */
const restsByHand = ({motion: {driver, hand, noseWheel, thrust}}) => driver === "hand" && !hand.power && !hand.steer && Math.abs(noseWheel) < .001 && thrust[0] + thrust[1] < RESTING;
/** Moves, or may start to within this stage: the pictures carry the time. */
export const needsFrames = s => isMoving(s) || underWay(s) && !s.motion.halted && !restsByHand(s) ||
  inTakeoff(s) && s.motion.phase !== "ended" && s.motion.phase !== "stopped";
/** The demonstration ended in the air: the picture stands still, and so must the clock, else the engines go on burning fuel. */
export const timeStops = s => s.motion.phase === "ended";

/**
 * {turn, metres}: the largest angle of the nose wheel (rad, without a sign) that it has within the next seconds, and the way
 * to the next stop.
 */
export function routeAhead(s, seconds, out = {}) {
  const m = s.motion, {route, limits} = ourRoute();
  out.metres = Math.max(0, m.goal - m.way);
  out.turn = largestTurn(route, m.way, reachIn(route, limits, m.way, m.groundSpeed, m.goal, seconds));
  return out;
}

const LEGS = {pushback: ["stand", "pushEnd"], taxi: ["pushEnd", "hold"], liningUp: ["hold", "lineUp"]};
/** Share of the present part of the way that is done, 0 to 1; 0 when the aircraft is on none. */
export function taxiShare(s) {
  const leg = LEGS[s.departure.stage];
  if (!leg) return 0;
  const from = routeGoal(leg[0]);
  return Math.max(0, Math.min(1, (s.motion.way - from) / (routeGoal(leg[1]) - from)));
}

const only = (most, why) => Object.freeze([Object.freeze({most, why})]);
const HAND = only(1, "hand"), RADIO = only(1, "radio"), STARTING = only(1, "starting"), RUNWAY = only(1, "runway"),
  TURN = only(2, "turning"), STRAIGHT = only(4, "taxiing"), CLIMB = only(4, "climbing"), CLIMB_OUT = only(1, "climbing"), NONE = Object.freeze([]);
const ahead = {};
function taxiLimit(s) {
  const m = s.motion;
  if (routeAhead(s, LOOK_AHEAD, ahead).metres < NEAR_RUNWAY) return RUNWAY;
  const behind = largestTurn(ourRoute().route, m.way - LOOK_BACK * m.groundSpeed, m.way);
  return Math.max(ahead.turn, behind, Math.abs(m.noseWheel)) > TURNING ? TURN : STRAIGHT;
}
/**
 * The limits of a stage in which the aircraft moves, is about to, or somebody speaks on the radio; [] when it just stands:
 * stopped on its way, or on the runway while something is missing or it is held.
 */
export function movingLimits(s) {
  const {stage} = s.departure, m = s.motion;
  if (underWay(s) && m.halted && !isMoving(s) || stage === "lineUp" && (s.departure.held || openNeeds(s).length)) return NONE;
  if (stage === "pushback") return engineRunning(s, 0) && engineRunning(s, 1) ? TURN : STARTING;
  if (underWay(s) && m.driver === "hand") return HAND;
  if (stage === "taxi") return taxiLimit(s);
  if (stage === "liningUp" || stage === "lineUp") return RUNWAY;
  if (stage === "takeoff") return m.phase === "accelerate" ? CLIMB : m.height > 0 ? CLIMB_OUT : RUNWAY;
  return stageOf(s).radio && s.departure.seconds < stageSeconds(s) ? RADIO : NONE; // then it only waits for the user
}
/** What the runner is to be given: the moving aircraft has its own limits, the standing one those of time-logic.mjs. */
export function timeLimits(s, {voice = false, running = [], outside = false} = {}) {
  const moving = movingLimits(s);
  return !moving.length ? parkedLimits(s, {voice, running, outside}) : voice ? [...RADIO, ...moving] : moving;
}

/**
 * What the departure does by itself now, as a list for time-logic.mjs with one entry or none: [{id, text, left, share}]. It
 * is empty as soon as the user has something to do. left is null where nobody knows it.
 */
export function departureProcedures(s) {
  const stage = stageOf(s), text = PROCEDURE_TEXT[stage.id], {seconds} = s.departure, all = stageSeconds(s), open = openNeeds(s);
  if (!text || steersByHand(s) || s.motion.halted && underWay(s) || open.some(({control}) => control)) return [];
  if (stage.goal) return [{id: stage.id, text, left: null, share: taxiShare(s)}];
  if (!all) return [{id: stage.id, text, left: null, share: null}];
  return [{id: stage.id, text, left: open.length ? null : Math.max(0, all - seconds), share: Math.min(1, seconds / all)}];
}
