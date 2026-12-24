// SPDX-License-Identifier: GPL-2.0-only
// Where the aircraft really is and how it moves: from the stand to the runway and into the climb. Pure rules.
// This module is the only one that writes state.motion, in steps of MOTION_STEP of clock-logic.mjs. Nothing selected on the
// FCU ever gets in here. Everything is plain data, so a saved state goes on exactly where it was.
import {GRAVITY, REPORTED, airAt, indicated, KNOT} from "./air-logic.mjs";
import {parkedAt} from "./aircraft-size-logic.mjs";
import {OUR_STAND, trueBearing} from "./airport-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {RATED_THRUST, advancePower, engineThrust, n1For} from "./engine-power-logic.mjs";
import {selectFlaps, selectSpeedBrake, spoilersOut} from "./flight-controls-logic.mjs";
import {BRAKING, ROLLING, advanceFlight} from "./flight-logic.mjs";
import {approach, moveTowards} from "./rates-logic.mjs";
import {BREAK_AWAY, couldStand, handStep, markWay, newHand} from "./taxi-hand-logic.mjs";
import {joinStep, whyNotJoin} from "./taxi-join-logic.mjs";
import {TAKEOFF_PHASES, callsBetween, fly, heard, nextPhase} from "./takeoff-program-logic.mjs";
import {aircraftMass} from "./takeoff-speeds-logic.mjs";
import {TIMES} from "./timing-logic.mjs";
import {TAXI_SPEEDS, TOW_SPEEDS, ourRoute, poseAt, speedLimitAt} from "./tow-route-logic.mjs";

const TOW_BACK = 20;            // m before the end of a part of the way: nobody is put down right at its goal, 示意
const AT_SPEED = 10;           // m/s: from here on the pilots correct towards the centre line as quickly as they can, 示意

export const initialMotion = () => ({
  phase: "parked",             // parked, pushback, taxiing, standing (on the way, not moving), then TAKEOFF_PHASES
  ...parkedAt(OUR_STAND),      // u, v: point on the ground midway between the main wheels; heading: runs on beyond a full turn
  groundSpeed: 0,              // m/s, never negative; while being pushed the aircraft moves backwards
  airspeed: 0,                 // true, m/s
  height: 0, verticalSpeed: 0, // main wheels above the runway, m and m/s
  pitch: 0, pitchRate: 0, roll: 0, // rad, about the main wheels
  accel: 0, load: 1,           // m/s² towards the nose; weight that people feel, times their own
  noseWheel: 0,                // rad, positive to the right
  gear: 1, brakes: 0,          // actual: 1 is down, 1 is full braking
  thrust: [0, 0],              // actual, N
  way: 0, goal: 0,             // metres along the route: where the aircraft is, and how far it may go
  halted: false,               // it has to stop on the way, and may not go on yet
  // Who steers on the way to the runway: "route", exactly along the table; "hand", the user; "join", the demonstration after the user.
  driver: "route", hand: newHand(), furthest: 0, // what the user asks for; the furthest that it has been along the route
  trouble: "", slides: false, overran: false,    // see handStep(); overran: waits beyond the holding marking
  thrustSet: false, plan: null, // take-off: the wanted thrust was reached; see takeoffPlan()
  seconds: 0, flapLever: 0,    // take-off: since the roll began; what the demonstration has selected
  liftOff: null                // take-off: `seconds` when the wheels left the ground, null before
});

/** The places where the aircraft stops, as metres along the route: end of the push-back, holding position, line-up. */
export function routeGoal(name) {
  const {pushEnd, hold, end} = ourRoute().route;
  return {stand: 0, pushEnd, hold, lineUp: end}[name];
}
export const onStand = s => s.motion.phase === "parked";
export const inTakeoff = s => TAKEOFF_PHASES.includes(s.motion.phase);
export const arrivedAt = (s, name) => s.motion.way === routeGoal(name) && !inTakeoff(s);
/** Degrees true. */
export const headingTrue = m => trueBearing(m.heading);

/** Lets the aircraft go on to one of the goals: pushed as far as "pushEnd", from there on its own engines. */
export function driveTo(s, name) {
  const m = s.motion;
  if (inTakeoff(s)) return false;
  m.goal = Math.max(m.goal, routeGoal(name));
  m.halted = false;
  return true;
}
/** Asks for a smooth stop, or to go on. */
export const haltAircraft = (s, halted) => {s.motion.halted = halted;};

/** The motion of an aircraft that stands `way` metres along the route and may go on to `goal`. */
export function standingAt(way, goal) {
  const m = {...initialMotion(), phase: "standing", way, goal, furthest: way};
  if (way > 0 || goal > 0) return poseAt(ourRoute().route, way, m);
  return initialMotion();
}
/** Puts the aircraft where the way ends, standing on the runway: for another take-off. */
export const placeOnRunway = s => {s.motion = standingAt(routeGoal("lineUp"), routeGoal("lineUp"));};

/** The speed that this place allows; it is always possible to stop at the goal. */
function allowedSpeed(m, brake) {
  const {route, limits} = ourRoute();
  return Math.min(speedLimitAt(route, limits, m.way), Math.sqrt(2 * brake * (m.goal - m.way)));
}
function rollOn(m, speed, phase, seconds) {
  const before = m.groundSpeed, direction = phase === "pushback" ? -1 : 1;
  m.way += speed * seconds;
  if (m.goal - m.way < .002) {
    m.way = m.goal;
    speed = 0;
  }
  m.groundSpeed = speed;
  m.phase = speed === 0 ? "standing" : phase;
  m.accel = speed === 0 ? 0 : (speed - before) / seconds * direction;
  m.airspeed = Math.max(0, speed * direction + REPORTED.headwind * Math.cos(m.heading));
  poseAt(ourRoute().route, m.way, m);
}
function pushStep(m, seconds) {
  const {accelerate, brake} = TOW_SPEEDS;
  rollOn(m, m.halted ? Math.max(0, m.groundSpeed - brake * seconds) : Math.min(allowedSpeed(m, brake), m.groundSpeed + accelerate * seconds), "pushback", seconds);
}
/** On its own engines: they have to speed up first, and only what they really push moves the aircraft. */
function taxiStep(s, seconds) {
  const m = s.motion, {accelerate, brake} = TAXI_SPEEDS, mass = aircraftMass(s), before = m.groundSpeed;
  const going = m.way < m.goal && !m.halted, allowed = going ? allowedSpeed(m, brake) : 0;
  const push = m.thrust[0] + m.thrust[1], rolling = ROLLING * GRAVITY * mass;
  // Close to the wanted speed the thrust fades, so the engines do not hunt; idle alone keeps the aircraft rolling.
  const wanted = !going ? 0 : before === 0 ? accelerate : Math.max(0, Math.min(accelerate, allowed - before));
  for (const i of [0, 1]) advancePower(s, i, wanted ? (mass * wanted + rolling) / 2 / RATED_THRUST : 0, seconds);
  if (before === 0 && (!going || push < BREAK_AWAY * GRAVITY * mass)) {
    m.brakes = going ? 0 : 1;
    return;
  }
  const free = (push - rolling) / mass;      // m/s² with the brakes off
  rollOn(m, Math.max(0, before - brake * seconds, Math.min(allowed, before + Math.min(accelerate, free) * seconds)), "taxiing", seconds);
  m.brakes = m.groundSpeed === 0 ? 1 : Math.max(0, Math.min(1, (free - m.accel) / BRAKING));
}

// ---- steered by the user ----
/** The part of the way that the aircraft is on: [from, to] by its goal, and whether that is the runway. */
function partOf(s) {
  const onRunway = s.motion.goal > routeGoal("hold");
  return {from: routeGoal(onRunway ? "hold" : "pushEnd"), onRunway, wet: s.departure.conditions.wet};
}
/** The user steers from now on, from where the aircraft is and as fast as it is. */
export function steerByHand(s) {
  if (s.motion.driver !== "hand") Object.assign(s.motion, {driver: "hand", hand: newHand(), trouble: "", furthest: Math.max(s.motion.furthest, s.motion.way)});
}
/** What the user asks for now: any of steer, power and brake, see newHand(). */
export function moveHand(s, asked) {
  const {hand} = s.motion;
  for (const [name, least] of [["steer", -1], ["power", 0], ["brake", 0]])
    if (Number.isFinite(asked[name])) hand[name] = Math.max(least, Math.min(1, asked[name]));
}
/** The demonstration tries the way back to the line on a copy of the aircraft, engines and all. */
function whyNoWayBack(s) {
  const motion = {...s.motion, driver: "join", hand: newHand(), thrust: [...s.motion.thrust], trouble: "", halted: false};
  return whyNotJoin({...s, motion, engines: s.engines.map(engine => ({...engine}))}, partOf(s), advanceMotion);
}
/** The demonstration steers again. "" or why it cannot, see whyNotJoin(); then nothing changes. */
export function steerByProgram(s) {
  const m = s.motion;
  if (m.driver !== "hand") return "";
  const why = m.goal > routeGoal("pushEnd") ? whyNoWayBack(s) : "";
  // Where nothing has moved yet, it is still exactly on the route.
  if (!why) Object.assign(m, {driver: m.goal > routeGoal("pushEnd") ? "join" : "route", hand: newHand(), trouble: ""});
  return why;
}
/** Puts the aircraft on the line, standing, near where it is: a jump, to be told to the user. */
export function placeOnLine(s) {
  const m = s.motion, {from} = partOf(s), {driver, goal} = m, way = Math.max(from, Math.min(m.way, goal - TOW_BACK));
  s.motion = {...standingAt(way, goal), furthest: Math.max(m.furthest, way), driver: driver === "hand" ? "hand" : "route"};
}
/**
 * An aircraft that stands on the route is put where a save has it, {u, v, heading}, with its `driver`. False if it could not
 * have stood there: then it stays on the route. waits: at the end of this part of the way already.
 */
export function placeBesideLine(s, {u, v, heading}, driver, waits) {
  const m = s.motion, before = {...m}, part = partOf(s), place = {u, v, heading: nearRunwayHeading(heading), noseWheel: 0};
  if (![u, v, heading].every(Number.isFinite) || !couldStand(place, m.furthest, part.onRunway || waits)) return false;
  Object.assign(m, place, {driver});
  if (!waits) markWay(m, part.from);
  if (waits || driver !== "join" || !whyNoWayBack(s)) return true;
  Object.assign(m, before);               // it could be there, but the demonstration cannot go on from there
  return false;
}

const enginesRunning = s => [0, 1].filter(i => engineRunning(s, i)).length;
/** What flight-logic.mjs needs to know of the aircraft now. */
const bodyOf = (s, air) => ({
  enginesRunning: enginesRunning(s),
  mass: aircraftMass(s), slats: s.slats, flaps: s.flaps, thrust: s.motion.thrust[0] + s.motion.thrust[1],
  spoilers: spoilersOut(s), air, headwind: s.motion.plan.weather.headwind, wet: s.motion.plan.wet
});

/** The same direction, less than half a turn away from that of the runway, which the route reaches after a full turn. */
const nearRunwayHeading = heading => heading - 2 * Math.PI * (Math.round(heading / 2 / Math.PI) - 1);

/** Begins the take-off roll with a plan of takeoffPlan(). Whether it is allowed is the business of departure-logic.mjs. */
export function beginTakeoff(s, plan) {
  if (!arrivedAt(s, "lineUp") || s.motion.groundSpeed) return false;
  Object.assign(s.motion, {
    phase: "roll", driver: "route", heading: nearRunwayHeading(s.motion.heading), plan, seconds: 0, liftOff: null, flapLever: plan.flaps, thrustSet: false, noseWheel: 0, brakes: 0, airspeed: plan.weather.headwind
  });
  return true;
}
/** The take-off can be given up. Only before V1: later there is not enough runway left. */
export function canReject({motion: m}) {
  return m.phase === "roll" && indicated(m.airspeed, airAt(m.plan.weather, 0)) / KNOT < m.plan.v1;
}
export function stopTakeoff(s) {
  if (!canReject(s)) return false;
  s.motion.phase = "stopping";
  return true;
}

/** "" or the phase that follows when an engine stops. After V1 one engine carries the aircraft on, as it has to. */
function whenEngineStops(s, speed) {
  const m = s.motion, running = enginesRunning(s);
  if (running === 2 || m.phase === "stopping") return "";
  if (m.height > 0) return running ? "" : "ended"; // gliding is not part of the demonstration
  return running && speed >= m.plan.v1 ? "" : "stopping";
}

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
  if (controls.spoilers) s.groundSpoilers = 1; // only asked for: flight-controls-logic.mjs moves the panels
  m.gear = moveTowards(m.gear, controls.gearDown ? 1 : 0, seconds / TIMES.gearRetract.value);
  // The pilots keep to the centre line; what the way there left over is a matter of centimetres.
  const steering = seconds * Math.min(1, m.groundSpeed / AT_SPEED); // an aircraft that hardly rolls does not move sideways
  m.heading = approach(m.heading, 2 * Math.PI, steering, 3, 1e-6);
  m.v = approach(m.v, 0, steering, 5, 1e-4);
  advanceFlight(m, body, controls, seconds);
  if (m.liftOff === null && m.height > 0) m.liftOff = m.seconds;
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
  if (m.goal > routeGoal("pushEnd")) {
    if (m.driver === "route") taxiStep(s, seconds);
    else (m.driver === "hand" ? handStep : joinStep)(s, m, partOf(s), seconds);
  }
  else if (m.way < m.goal && !(m.halted && m.groundSpeed === 0)) pushStep(m, seconds);
  return [];
}
