// SPDX-License-Identifier: GPL-2.0-only
// The forces on the aircraft from the first metre of the take-off roll into the climb, in the vertical plane. Pure rules.
// Weight, lift, drag, thrust, rolling and braking decide how it moves; nobody prescribes a climb angle or a speed here.
// takeoff-program-logic.mjs holds the controls, motion-logic.mjs keeps the state.
//
// [O] OpenAP (TU Delft), drag polar and flap drag of the A320neo. [A] Airbus, Aircraft Characteristics 7-3-0.
// [C] 14 CFR 25.109(c). 示意 marks our own choice. Not performance data.
import {GRAVITY, KNOT} from "./air-logic.mjs";
import {moveTowards} from "./rates-logic.mjs";
import {WING_AREA, greatestLift} from "./takeoff-speeds-logic.mjs";

const RAD = Math.PI / 180;
const DRAG = .017, GEAR_DRAG = .017, INDUCED = .038;      // coefficients; the last times lift squared [O]
const FLAP_DRAG = .9 * .176 ** 1.38 * .17;                // times the squared sine of the flap angle [O]
// Lift coefficient with the fuselage level, clean, and what each degree of slats and flaps adds. 示意
const LIFT_LEVEL = .2, LIFT_PER_SLAT = .012, LIFT_PER_FLAP = .02;
const LIFT_PER_RADIAN = 5.1;                              // straight-line theory for aspect ratio 10.5 and 25 degrees of sweep
export const ROLLING = .015;                                   // wheels on dry pavement, usual textbook value
export const BRAKING = 10 * .3048;                              // m/s², "steady braking" of [A]
const BRAKED_SHARE = .94;                                 // of the weight stands on the wheels with brakes [A]
const DRY_GRIP = .5, ANTI_SKID = .8;                      // 示意, well below the .8 of [A]; fully modulating [C]
const SPOILER_DRAG = .06, SPOILERS_LEAVE = .1;            // 示意: drag of the ground spoilers at 50 degrees, lift that they leave
const STALL_MARGIN = 1.05;                                // times the stall speed, 示意
const PITCH_ACCELERATION = 3 * RAD;                       // rad/s², 示意

/** Grip of tyres at 200 psi on a wet runway at this ground speed [C]. */
function wetGrip(speed) {
  const v = speed / KNOT / 100;
  return ANTI_SKID * (((-.0331 * v + .252) * v - .658) * v + .692);
}
const liftLevel = ({slats, flaps}) => LIFT_LEVEL + LIFT_PER_SLAT * slats + LIFT_PER_FLAP * flaps;
/** The angle of attack that leaves a margin to the stall: the lift at 1.05 times the stall speed. */
export const highestIncidence = body => (greatestLift(body) / STALL_MARGIN ** 2 - liftLevel(body)) / LIFT_PER_RADIAN;

/**
 * Lift and drag in N. `body` is what the aircraft is like now: {mass kg, slats and flaps degrees, thrust N, air, headwind m/s,
 * wet, spoilers}. `m` is the motion of motion-logic.mjs. spoilers: how far the panels really are out, 0–1.
 */
function airForces(m, body, incidence, spoilers) {
  const pressure = .5 * body.air.density * m.airspeed ** 2 * WING_AREA;
  const cl = Math.min(greatestLift(body), liftLevel(body) + LIFT_PER_RADIAN * incidence) * (1 - (1 - SPOILERS_LEAVE) * spoilers);
  const cd = DRAG + GEAR_DRAG * m.gear + FLAP_DRAG * Math.sin(body.flaps * RAD) ** 2 + INDUCED * cl * cl + SPOILER_DRAG * spoilers;
  return {lift: pressure * cl, drag: pressure * cd};
}

/** For steady flight at this speed: the angle of attack it needs, and the climb angle at which the speed would stay the same. */
export function balance(m, body) {
  const weight = body.mass * GRAVITY, pressure = .5 * body.air.density * m.airspeed ** 2 * WING_AREA;
  const incidence = (weight / pressure - liftLevel(body)) / LIFT_PER_RADIAN;
  return {incidence, climb: Math.asin((body.thrust - airForces(m, body, incidence, 0).drag) / weight)};
}
/** The lift that the wings carry now, N, for those who show how far they bend. In the air as in advanceInAir() below. */
export function liftOf(m, body) {
  if (!(m.airspeed > 0)) return 0;
  return m.height > 0 ? airForces(m, body, m.pitch - flightPath(m), 0).lift : airForces(m, body, m.pitch, body.spoilers).lift;
}
export const flightPath = m => m.airspeed > 0 ? Math.asin(m.verticalSpeed / m.airspeed) : 0;

function advanceOnGround(m, body, controls, seconds) {
  const weight = body.mass * GRAVITY, {lift, drag} = airForces(m, body, m.pitch, body.spoilers);
  const held = weight - lift - body.thrust * Math.sin(m.pitch);
  if (held <= 0 && !controls.brakes) return false;
  const push = body.thrust * Math.cos(m.pitch) - drag - ROLLING * held;
  const grip = (body.wet ? wetGrip(m.groundSpeed) : DRY_GRIP) * BRAKED_SHARE * held;
  const brakes = m.brakes * Math.max(0, Math.min(grip, body.mass * BRAKING + push));
  const before = m.groundSpeed;
  m.groundSpeed = Math.max(0, before + (push - brakes) / body.mass * seconds);
  m.accel = (m.groundSpeed - before) / seconds;
  m.airspeed = m.groundSpeed + body.headwind;
  m.load = held > 0 ? 1 : (weight - held) / weight;
  return true;
}
function advanceInAir(m, body, seconds) {
  const weight = body.mass * GRAVITY, path = flightPath(m), incidence = m.pitch - path;
  const {lift, drag} = airForces(m, body, incidence, 0);
  const across = lift + body.thrust * Math.sin(incidence), before = m.airspeed;
  const next = path + (across - weight * Math.cos(path)) / (body.mass * before) * seconds;
  m.airspeed = before + ((body.thrust * Math.cos(incidence) - drag) / body.mass - GRAVITY * Math.sin(path)) * seconds;
  m.accel = (m.airspeed - before) / seconds;
  m.load = across / weight;
  m.verticalSpeed = m.airspeed * Math.sin(next);
  m.groundSpeed = m.airspeed * Math.cos(next) - body.headwind;
  m.height += m.verticalSpeed * seconds;
  if (m.height < 0) m.height = m.verticalSpeed = 0;       // back on the wheels
}

/** One step. `controls` = {pitchRate wanted, rad/s; brakes wanted, 0–1}. */
export function advanceFlight(m, body, controls, seconds) {
  m.pitchRate = moveTowards(m.pitchRate, controls.pitchRate, PITCH_ACCELERATION * seconds);
  m.pitch += m.pitchRate * seconds;
  if (m.pitch < 0) m.pitch = m.pitchRate = 0;
  m.brakes = moveTowards(m.brakes, controls.brakes, seconds / 2); // 2 s to full braking, 示意: the crew has to react
  if (m.height > 0 || m.verticalSpeed > 0 || !advanceOnGround(m, body, controls, seconds)) advanceInAir(m, body, seconds);
  m.u += m.groundSpeed * Math.cos(m.heading) * seconds;
  m.v += m.groundSpeed * Math.sin(m.heading) * seconds;
}
