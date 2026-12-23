// SPDX-License-Identifier: GPL-2.0-only
// What the movement does to the parts that are seen outside: writes state.airframe from state.motion. Pure rules.
// It is the only writer. Fields, units and signs are those of the outside aircraft: lists of three are
// nose, left and right gear; wheelSpeed m/s, backwards negative; nod: metres by which the nose strut is deeper than parked;
// angles in degrees, to the right and trailing edge up positive. Spoilers, slats and flaps belong to
// flight-controls-logic.mjs. Never saved: it follows from the motion.
import {KNOT, REPORTED, airAt, indicated} from "./air-logic.mjs";
import {DEEPEST, parkedAirframe} from "./aircraft-moves-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {approach, moveTowards} from "./rates-logic.mjs";

export {parkedAirframe};

const DEG = 180 / Math.PI;
// Metres by which the struts come out: as aircraft-gear.mjs has them, 示意. The wheels stay on the ground until then.
export const STRUT_TRAVEL = Object.freeze([.25, .29, .29]), WHEELBASE = 12.64; // the wheelbase: Airbus, Aircraft Characteristics
const EXTEND_PITCH = STRUT_TRAVEL[0] / WHEELBASE; // rad at which the nose strut is fully out while the main wheels roll
// Speeding up lifts the nose, braking lowers it: about .12 degrees for each m/s², 示意. So steady braking gives .36 degrees.
const NOD = -.0265, NOD_OUT = -.0375, NOD_IN = .085, NOD_TIME = .25; // m for each m/s², its limits in m, s to follow
const STRUT_RATE = 8;                         // of the travel per second: no strut jumps, 示意
const AILERON_DROOP = 5, DROOPED_AT = 10;     // degrees that both ailerons hang with the flaps out, from this many degrees of flaps on, 示意
const SPIN_UP = 400;                          // m/s²: 70 m/s in .18 s; .1 to .25 s in Cranfield 2022 (abstract), 1.3 s in another review
const SPIN_DOWN = 5, LEAST_SPEED = 40;        // s for a wheel to stop in the air; m/s assumed for the rate at least, 示意
const STEERED_BELOW = 40;                     // m/s: faster than this the nose wheel is left straight
const SURFACE_PER_RATE = 4;                   // degrees of elevator for each degree per second of pitch, 示意
const RUDDER = 10, RUDDER_ABOVE = 80;         // degrees against a lost engine, above this many knots, 示意
const RUDDER_RATE = 20;                       // degrees per second: it is pushed over, it does not jump, 示意
const FLYING = ["rotate", "climb", "accelerate", "ended"];

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function rudder(s) {
  const m = s.motion;
  if (m.phase !== "roll" && !FLYING.includes(m.phase)) return 0;
  const left = engineRunning(s, 0), right = engineRunning(s, 1);
  if (left === right) return 0;
  const speed = indicated(m.airspeed, airAt(m.plan?.weather || REPORTED, m.height)) / KNOT;
  return speed > RUDDER_ABOVE ? right ? RUDDER : -RUDDER : 0;
}

/**
 * How far the nose of the standing or rolling aircraft is up or down because it speeds up or brakes, rad, up positive. To be
 * added to the pitch of the motion for body, eye and struts alike; without it the nose wheel would leave the ground or sink
 * into it. This is where the aircraft really is, not a shake: it stays with reduced motion and in the practice mode.
 */
export const groundPitch = airframe => -airframe.nod / WHEELBASE;

/**
 * `seconds` of the aircraft's time since the last call; Infinity after a jump (reset, restored save), so that nothing
 * is seen on its way from the old place.
 */
export function writeAirframe(airframe, s, seconds) {
  const m = s.motion, strut = seconds * STRUT_RATE;
  const forward = m.phase !== "pushback", lifted = m.height / STRUT_TRAVEL[1];
  // The acceleration comes in steps, the heavy body follows smoothly. With the nose wheel in the air there is nothing to nod on.
  const nods = m.height === 0 && m.pitch < EXTEND_PITCH;
  airframe.nod = approach(airframe.nod, nods ? clamp(NOD * m.accel, NOD_OUT, NOD_IN) + 0 : 0, seconds, NOD_TIME, 1e-6);
  for (let i = 0; i < 3; i++) {
    // The nose leaves the ground already in the rotation, while the main wheels still roll.
    const down = i ? clamp(1 - lifted, 0, 1) : clamp(1 + airframe.nod / STRUT_TRAVEL[0] - lifted - m.pitch / EXTEND_PITCH, 0, DEEPEST);
    airframe.gear[i] = m.gear;
    airframe.compression[i] = moveTowards(airframe.compression[i], down, strut);
    // A standing tyre that touches the runway needs a moment to turn as fast as the ground goes by.
    airframe.wheelSpeed[i] = down > 0 ? moveTowards(airframe.wheelSpeed[i], forward ? m.groundSpeed : -m.groundSpeed, SPIN_UP * seconds)
      : moveTowards(airframe.wheelSpeed[i], 0, Math.max(m.groundSpeed, LEAST_SPEED) / SPIN_DOWN * seconds);
  }
  airframe.noseWheel = m.height > 0 || m.groundSpeed > STEERED_BELOW ? 0 : m.noseWheel * DEG;
  const elevator = FLYING.includes(m.phase) ? clamp(SURFACE_PER_RATE * m.pitchRate * DEG, -17, 30) : 0;
  airframe.elevator[0] = airframe.elevator[1] = elevator;
  airframe.rudder = moveTowards(airframe.rudder, rudder(s), seconds * RUDDER_RATE);
  airframe.aileron[0] = airframe.aileron[1] = -AILERON_DROOP * clamp(s.flaps / DROOPED_AT, 0, 1) * (1 - s.aileronDroop) + 0;
  // Not simulated. The stop is computed without reverse thrust, so no reverser may open.
  airframe.stabiliser = airframe.reverser[0] = airframe.reverser[1] = 0;
  return airframe;
}
