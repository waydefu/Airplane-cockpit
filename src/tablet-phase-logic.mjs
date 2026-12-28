// SPDX-License-Identifier: GPL-2.0-only
// Which part of the flight it is, and which page of the tablets belongs to it. Only what is so counts: power on the buses,
// engines that run, vehicles at the aircraft, the stage of the departure; never a selected target. Pure rules.
// tablet-rules-logic.mjs turns the page when the phase changes. No published standard says which page belongs to which
// phase: the table is our own, see issue #66. Charts and the landing page are not built, so they are not named here; the
// phases of the way out show 離場 until they are.
import {hasAc, hasDc} from "./electrical-logic.mjs";
import {engineRunning, engineStarting} from "./engine-logic.mjs";
import {crewAtStand} from "./ground-logic.mjs";
import {sheetIsNew, sheetWaits} from "./loadsheet-logic.mjs";

/** page: id of a page in tablet-logic.mjs; part: number of its part. The tests look both up. */
const phase = (title, page, part = 0) => Object.freeze({title, page, part});
export const PHASES = Object.freeze({
  cold: phase("冷艙", "flight"),
  power: phase("供電與校準", "checklist", 0),
  service: phase("上客、裝貨、加油", "ground", 3),
  loadsheet: phase("最後載重表", "departure", 1),
  start: phase("準備啟動引擎", "departure"),
  running: phase("引擎運轉", "checklist", 2),
  pushback: phase("後推", "departure"),
  taxi: phase("滑行", "departure"),
  takeoff: phase("起飛與爬升", "departure"),
  shutdown: phase("停妥關車", "checklist", 3)
});
/** The stages of departure-logic.mjs, all but "parked": there the aircraft itself says what it is ready for. */
export const PHASE_OF_STAGE = Object.freeze({
  clearing: "start", cabinReady: "start", coupling: "start", askPushback: "start", confirmPush: "start", chocks: "start", brakesOff: "start", pushback: "pushback", pushed: "pushback", uncoupling: "pushback",
  afterStart: "running", askTaxi: "taxi", taxi: "taxi", holding: "taxi", askLineUp: "taxi", liningUp: "taxi",
  askTakeoff: "takeoff", lineUp: "takeoff", takeoff: "takeoff", over: "takeoff"
});

const either = test => s => test(s, 0) || test(s, 1);
const starting = either(engineStarting), running = either(engineRunning);

/** What may stay on after a flight, and what counts as the next preparation once it is switched on again. */
const stillOn = s => ({dc: hasDc(s), ac: hasAc(s), irs: s.ir.some(Boolean), apu: s.apuMaster, ignition: s.engineMode === 1});
/** The flight that ended. done: its list 停妥之後 was complete once; the others: on ever since then. Kept in the save. */
export const initialRest = () => ({done: false, dc: false, ac: false, irs: false, apu: false, ignition: false});
/** To be called while the phase is "shutdown". complete: the list is, now. */
export function restNow(s, rest, complete) {
  const on = stillOn(s);
  if (!rest.done) return complete ? {done: true, ...on} : rest;
  return {done: true, ...Object.fromEntries(Object.keys(on).map(key => [key, rest[key] && on[key]]))};
}
/** Something is switched on for the next flight. Only what was off counts: ground power that never left is no beginning. */
const preparing = (s, rest) => rest.done && (s.beacon || s.fuel.pumps.some(Boolean) || Object.entries(stillOn(s)).some(([key, on]) => on && !rest[key]));

/**
 * The phase now, a key of PHASES. rest: see initialRest(). before: the phase until now. One engine running is on the way up or on the way down, and a
 * cockpit with everything off is cold or has just been left: only what was before can tell.
 */
export function phaseOf(s, before = "", rest = initialRest()) {
  const onTheWay = PHASE_OF_STAGE[s.departure.stage];
  if (onTheWay) return onTheWay;
  if (engineRunning(s, 0) && engineRunning(s, 1)) return "running";
  if (before === "running" && s.engineMasters.every(Boolean)) return "running"; // one went out by itself: nobody is shutting down
  if (crewAtStand(s)) return sheetIsNew(s) && !s.ground.services.clearance ? "loadsheet" : "service";
  const wasRunning = before === "running" || before === "shutdown";
  if (wasRunning && !starting(s) && !s.ground.services.clearance && !preparing(s, rest)) return "shutdown";
  if (starting(s) || running(s) || s.ground.startClearance || s.ground.services.clearance) return "start";
  if (sheetIsNew(s) && sheetWaits(s) && s.engineMode !== 1 && !s.beacon) return "loadsheet"; // the vehicles have gone early: it still waits, until it is accepted
  if (!hasAc(s)) return "cold"; // also with a switch turned: nothing follows from it yet
  return s.engineMode === 1 || s.beacon ? "start" : "power";
}
