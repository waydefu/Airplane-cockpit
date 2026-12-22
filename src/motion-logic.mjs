// SPDX-License-Identifier: GPL-2.0-only
// Where the aircraft really is and how it moves: from the stand to the runway and into the climb. Pure rules.
// This module is the only one that writes state.motion, in steps of MOTION_STEP of clock-logic.mjs. Nothing selected on the
// FCU ever gets in here. Everything is plain data, so a saved state goes on exactly where it was.
import {REPORTED, airAt, indicated, KNOT} from "./air-logic.mjs";
import {parkedAt} from "./aircraft-size-logic.mjs";
import {OUR_STAND, trueBearing} from "./airport-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {advancePower, engineThrust, n1For} from "./engine-power-logic.mjs";
import {selectFlaps, selectSpeedBrake} from "./flight-controls-logic.mjs";
import {advanceFlight} from "./flight-logic.mjs";
import {approach, moveTowards} from "./rates-logic.mjs";
import {HELD_CONTROLS, TAKEOFF_PHASES, callsBetween, fly, heard, nextPhase} from "./takeoff-program-logic.mjs";
import {aircraftMass} from "./takeoff-speeds-logic.mjs";
import {TOW_SPEEDS, buildRoute, poseAt, speedLimitAt, speedLimits} from "./tow-route-logic.mjs";

const GEAR_SECONDS = 10;                       // to retract, 示意: only simulators give a figure

export const initialMotion = () => ({
  phase: "parked",             // parked, pushback, towing, standing (on the way, not moving), then TAKEOFF_PHASES
  ...parkedAt(OUR_STAND),      // u, v: point on the ground midway between the main wheels; heading: runs on beyond a full turn
  groundSpeed: 0,              // m/s, never negative; while being pushed the aircraft moves backwards
  airspeed: 0,                 // true, m/s
  height: 0, verticalSpeed: 0, // main wheels above the runway, m and m/s
  pitch: 0, pitchRate: 0, roll: 0, // rad, about the main wheels
  accel: 0, load: 1,           // m/s² towards the nose; weight that people feel, times their own
  noseWheel: 0,                // rad, positive to the right
  gear: 1, brakes: 0,          // actual: 1 is down, 1 is full braking
  thrust: [0, 0],              // actual, N
  way: 0, goal: 0,             // metres along the tow route: where the aircraft is, and how far it may go
  halted: false,               // the tractor was asked to stop
  thrustSet: false, plan: null, // take-off: the wanted thrust was reached; see takeoffPlan()
  seconds: 0, flapLever: 0     // take-off: since the roll began; what the demonstration has selected
});

let built = null; // always the same, so it is no part of the state
const theRoute = () => {
  if (!built) {
    const route = buildRoute();
    built = {route, limits: speedLimits(route)};
  }
  return built;
};
/** The places where the tractor stops, as metres along the route: end of the push-back, holding position, line-up. */
export function towGoal(name) {
  const {pushEnd, hold, end} = theRoute().route;
  return {pushEnd, hold, lineUp: end}[name];
}
export const onStand = s => s.motion.phase === "parked";
export const underTow = s => s.motion.phase === "pushback" || s.motion.phase === "towing";
export const inTakeoff = s => TAKEOFF_PHASES.includes(s.motion.phase);
export const arrivedAt = (s, name) => s.motion.way === towGoal(name) && !inTakeoff(s);
/** Degrees true. */
export const headingTrue = m => trueBearing(m.heading);

/** Lets the tractor go on to one of the goals. It never passes a goal by itself. */
export function towTo(s, name) {
  const m = s.motion;
  if (inTakeoff(s)) return false;
  m.goal = Math.max(m.goal, towGoal(name));
  m.halted = false;
  return true;
}
/** Asks the tractor to stop smoothly, or to go on. */
export const haltTow = (s, halted) => {s.motion.halted = halted;};

/** Puts the aircraft where the tow ends, standing on the runway: for another take-off. */
export function placeOnRunway(s) {
  const end = towGoal("lineUp");
  s.motion = poseAt(theRoute().route, end, {...initialMotion(), phase: "standing", way: end, goal: end});
}

function towStep(s, seconds) {
  const m = s.motion, {route, limits} = theRoute(), before = m.groundSpeed, {accelerate, brake} = TOW_SPEEDS;
  const allowed = Math.min(speedLimitAt(route, limits, m.way), Math.sqrt(2 * brake * (m.goal - m.way)));
  m.groundSpeed = m.halted ? Math.max(0, before - brake * seconds) : Math.min(allowed, before + accelerate * seconds);
  m.way += m.groundSpeed * seconds;
  if (m.goal - m.way < .002) {
    m.way = m.goal;
    m.groundSpeed = 0;
  }
  const backwards = m.way < route.pushEnd || m.way === route.pushEnd && m.phase === "pushback";
  m.phase = m.groundSpeed === 0 ? "standing" : backwards ? "pushback" : "towing";
  m.accel = m.groundSpeed === 0 ? 0 : (m.groundSpeed - before) / seconds * (backwards ? -1 : 1);
  m.airspeed = Math.max(0, m.groundSpeed * (backwards ? -1 : 1) + REPORTED.headwind * Math.cos(m.heading));
  poseAt(route, m.way, m);
}

const enginesRunning = s => [0, 1].filter(i => engineRunning(s, i)).length;
/** What flight-logic.mjs needs to know of the aircraft now. */
const bodyOf = (s, air) => ({
  enginesRunning: enginesRunning(s),
  mass: aircraftMass(s), slats: s.slats, flaps: s.flaps, thrust: s.motion.thrust[0] + s.motion.thrust[1],
  air, headwind: s.motion.plan.weather.headwind, wet: s.motion.plan.wet
});

/** Begins the take-off roll with a plan of takeoffPlan(). Whether it is allowed is the business of departure-logic.mjs. */
export function beginTakeoff(s, plan) {
  if (!arrivedAt(s, "lineUp") || s.motion.groundSpeed) return false;
  Object.assign(s.motion, {phase: "roll", plan, seconds: 0, flapLever: plan.flaps, thrustSet: false, noseWheel: 0, brakes: 0, airspeed: plan.weather.headwind});
  return true;
}
/** Gives the take-off up. Only before V1: later there is not enough runway left. */
export function stopTakeoff(s) {
  const m = s.motion;
  if (m.phase !== "roll" || indicated(m.airspeed, airAt(m.plan.weather, 0)) / KNOT >= m.plan.v1) return false;
  m.phase = "stopping";
  return true;
}

/** "" or the phase that follows when an engine stops. After V1 one engine carries the aircraft on, as it has to. */
function whenEngineStops(s, speed) {
  const m = s.motion, running = enginesRunning(s);
  if (running === 2 || m.phase === "stopping") return "";
  if (m.height > 0) return running ? "" : "ended"; // gliding is not part of the demonstration
  return running && speed >= m.plan.v1 ? "" : "stopping";
}

const stillHeld = m => TAKEOFF_PHASES.includes(m.phase) && m.phase !== "stopped";
/** "" or why the user cannot move this control now. The interface asks here before it lets anybody move one. */
export const heldText = (s, id) => stillHeld(s.motion) && HELD_CONTROLS.includes(id) ? "自動示範操作中，現在不能移動" : "";
/** Puts the held controls where the demonstration has them, so that the displays never show what the motion does not do. */
function holdControls(s) {
  s.parkingBrake = false;
  if (s.speedBrakeLever !== 0) selectSpeedBrake(s, 0);
  if (s.flapLever !== s.motion.flapLever) selectFlaps(s, s.motion.flapLever);
}

function takeoffStep(s, air, seconds) {
  holdControls(s);
  const m = s.motion, plan = m.plan, before = heard(m, air, enginesRunning(s)), body = bodyOf(s, air);
  const n1 = Math.min(s.engines[0].n1, s.engines[1].n1), controls = fly(m, body, n1);
  for (const i of [0, 1]) advancePower(s, i, controls.thrust, seconds);
  const lost = whenEngineStops(s, before.speed);
  if (lost) m.phase = lost;
  m.thrustSet ||= m.phase === "roll" && n1 >= n1For(plan.thrust) - .5;
  if (controls.flapLever !== m.flapLever) selectFlaps(s, m.flapLever = controls.flapLever);
  m.seconds += seconds;
  m.gear = moveTowards(m.gear, controls.gearDown ? 1 : 0, seconds / GEAR_SECONDS);
  // The pilots keep to the centre line; what the tow left over is a matter of centimetres.
  m.heading = approach(m.heading, 2 * Math.PI, seconds, 3, 1e-6);
  m.v = approach(m.v, 0, seconds, 5, 1e-4);
  advanceFlight(m, body, controls, seconds);
  m.phase = nextPhase(m, air);
  return callsBetween(before, heard(m, air, enginesRunning(s)), plan);
}

/** One step of movement. Returns the ids of what is to be called out now, see CALLS. */
export function advanceMotion(s, seconds) {
  const m = s.motion, takeoff = inTakeoff(s);
  if (m.phase === "ended") return [];         // the picture stands still
  const air = airAt(takeoff ? m.plan.weather : REPORTED, m.height);
  for (const i of [0, 1]) m.thrust[i] = engineThrust(s, i, m.airspeed, air);
  if (m.phase === "stopped") {
    for (const i of [0, 1]) advancePower(s, i, 0, seconds); // the engines may still be running down to idle
    return [];
  }
  if (takeoff) return takeoffStep(s, air, seconds);
  if (m.way < m.goal && !(m.halted && m.groundSpeed === 0)) towStep(s, seconds);
  return [];
}
