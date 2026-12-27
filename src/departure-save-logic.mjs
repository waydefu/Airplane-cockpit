// SPDX-License-Identifier: GPL-2.0-only
// The movement out of a saved flight. Pure rules. Whatever comes out of a browser's storage is untrusted, so only the stage,
// the way along the route and the time in the stage are read; everything else follows from them.
//
// A resumed aircraft always stands, and does not move before the user lets it go on, not even when only the tractor or an
// answer on the radio was awaited. In the take-off, or after it, it stands at the beginning of the runway again. Whoever has
// left the stand once: no take-off begins by itself after a visit.
//
// Where the user has steered, the place beside the line and the choice are kept too, if the aircraft could stand there.
import {REPORTED_BEFORE} from "./cabin-report-logic.mjs";
import {STAGES, initialDeparture, stageSeconds, stopReason, waitOnRunway} from "./departure-logic.mjs";
import {answersWithLight, crewLightsOff, crewNear} from "./lights-order-logic.mjs";
import {haltAircraft, initialMotion, placeBesideLine, routeGoal, standingAt, steerByHand} from "./motion-logic.mjs";
import {mayChoose} from "./taxi-control-logic.mjs";
import {TAKEOFF_FLAPS} from "./takeoff-speeds-logic.mjs";

const record = value => value !== null && typeof value === "object" ? value : {};
const within = (value, low, high) => Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;
const FLOWN = ["askTakeoff", "lineUp", "takeoff", "over"];

/** Where the aircraft is at the beginning of each stage and how far it may go in it: [from, to] as metres along the route. */
function legOf(index) {
  const reached = STAGES.slice(0, index).findLast(stage => stage.goal)?.goal || "stand";
  return [routeGoal(reached), routeGoal(STAGES[index].goal || reached)];
}
const tugAt = id => ({coupling: "coming", askPushback: "attached", confirmPush: "attached", chocks: "attached", brakesOff: "attached", pushback: "attached", pushed: "attached", uncoupling: "leaving"})[id] || "away";

function restoreSteering(s, saved, motion, waits, dropped) {
  s.departure.byHand = saved.byHand === true;
  const steered = ["hand", "join"].includes(motion.driver);
  if (steered && !placeBesideLine(s, motion, s.departure.byHand ? "hand" : "join", waits)) dropped.push(".motion.place");
  if (s.departure.byHand) steerByHand(s);
}

/**
 * Writes s.motion, s.departure and s.groundSpoilers, and after a take-off the flaps, from `raw`, the saved state. `s` is the
 * restored rest of the state. `dropped` gets the path of what could not be believed; an older save without these parts is no
 * loss. Returns what the user should hear about it, or "". The page has to call setWeather() afterwards: the weather is not part of a flight.
 */
export function restoreDeparture(s, raw, dropped = []) {
  const saved = {...record(record(raw).departure)}, motion = record(record(raw).motion);
  // Until 2026-12 the tower was asked before the tractor came: such a flight goes on with the tractor on its way.
  if (saved.stage === "askPushback" && saved.tug === "away") Object.assign(saved, {stage: "coupling", seconds: 0});
  const index = STAGES.findIndex(stage => stage.id === saved.stage), known = index >= 0;
  if (!known && record(raw).departure !== undefined) dropped.push(".departure");
  s.groundSpoilers = 0;
  s.motion = initialMotion();
  s.departure = initialDeparture();
  if (index <= 0) return crewNear(s) ? crewLightsOff(s) : "";
  const {id, goal} = STAGES[index], [from, to] = legOf(index);
  if (index > STAGES.findIndex(stage => stage.id === "holding")) s.departure.cabin = REPORTED_BEFORE;
  if (FLOWN.includes(id)) {
    const flown = record(motion.plan).flaps, flaps = ["takeoff", "over"].includes(id) && TAKEOFF_FLAPS.includes(flown) ? flown : s.flapLever;
    waitOnRunway(s, flaps);
    return "";
  }
  if (goal && !Number.isFinite(motion.way)) dropped.push(".motion.way");
  s.motion = standingAt(goal ? within(motion.way, from, to) : to, to);
  s.motion.furthest = within(motion.furthest, s.motion.way, to); // the tractor goes by it
  s.departure.stage = id;
  Object.assign(s.departure, {held: true, stoppedByUser: true, seconds: within(saved.seconds, 0, stageSeconds(s)), tug: tugAt(id), chocks: index <= STAGES.findIndex(stage => stage.id === "chocks")});
  if (id === "chocks") STAGES[index].during(s);
  if (answersWithLight(s)) s.exteriorLights.nose = 0; // the answer of the captain, not a light that somebody has left on
  const off = crewNear(s) ? crewLightsOff(s) : ""; // in a save from before the rule they may be on
  if (mayChoose(s)) restoreSteering(s, saved, motion, !goal, dropped);
  if (goal) haltAircraft(s, stopReason(s) !== "");
  return off;
}
