// SPDX-License-Identifier: GPL-2.0-only
// What the movement does to the parts that are seen outside: writes state.airframe from state.motion. Pure rules.
// It is the only writer. Fields, units and signs are those of the outside aircraft: lists of three are
// nose, left and right gear; wheelSpeed m/s, backwards negative; angles in degrees, to the right and trailing edge up
// positive. Spoilers, slats and flaps belong to flight-controls-logic.mjs. Never saved: it follows from the motion.
import {KNOT, REPORTED, airAt, indicated} from "./air-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {moveTowards} from "./rates-logic.mjs";

/** The parts of an aircraft that stands on its wheels. */
export const parkedAirframe = () => ({
  gear: [1, 1, 1], compression: [1, 1, 1], wheelSpeed: [0, 0, 0], noseWheel: 0, stabiliser: 0, elevator: [0, 0], aileron: [0, 0], rudder: 0, reverser: [0, 0], outflow: 1, alpha: 0
});

const DEG = 180 / Math.PI;
const EXTEND_HEIGHT = .4, EXTEND_PITCH = .02; // m and rad over which a strut comes out fully, 示意
const SQUAT = .15, SQUAT_AT = .3;             // the nose strut while speeding up, and the m/s² that gives all of it, 示意
const STRUT_RATE = 2.5;                       // of the travel per second: no strut jumps, 示意
const SPIN_DOWN = 5, LEAST_SPEED = 40;        // s for a wheel to stop in the air; m/s assumed for the rate at least, 示意
const STEERED_BELOW = 40;                     // m/s: faster than this the nose wheel is left straight
const SURFACE_PER_RATE = 4;                   // degrees of elevator for each degree per second of pitch, 示意
const RUDDER = 10, RUDDER_ABOVE = 80;         // degrees against a lost engine, above this many knots, 示意
const RUDDER_RATE = 20;                       // degrees per second: it is pushed over, it does not jump, 示意
const OUTFLOW_LEAST = .1, OUTFLOW_HEIGHT = 450, OUTFLOW_RATE = .1; // share still open, the m above the runway where it gets there, and travel per second, 示意
const VANE_SPEED = 30, VANE_RATE = 60;       // m/s from which the air turns the vanes, degrees per second, 示意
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

/** Degrees between the nose and the way through the air. */
const alphaOf = m => (m.pitch - Math.atan2(m.verticalSpeed, m.airspeed)) * DEG;

/**
 * `seconds` of the aircraft's time since the last call; Infinity after a jump (reset, restored save), so that nothing
 * is seen on its way from the old place.
 */
export function writeAirframe(airframe, s, seconds) {
  const m = s.motion, strut = seconds * STRUT_RATE;
  const forward = m.phase !== "pushback", lifted = m.height / EXTEND_HEIGHT;
  const squat = m.height === 0 && forward ? SQUAT * clamp(m.accel / SQUAT_AT, 0, 1) : 0;
  for (let i = 0; i < 3; i++) {
    // The nose leaves the ground already in the rotation, while the main wheels still roll.
    const down = clamp(i ? 1 - lifted : 1 - squat - lifted - m.pitch / EXTEND_PITCH, 0, 1);
    airframe.gear[i] = m.gear;
    airframe.compression[i] = moveTowards(airframe.compression[i], down, strut);
    airframe.wheelSpeed[i] = down > 0 ? (forward ? m.groundSpeed : -m.groundSpeed)
      : moveTowards(airframe.wheelSpeed[i], 0, Math.max(m.groundSpeed, LEAST_SPEED) / SPIN_DOWN * seconds);
  }
  airframe.noseWheel = m.height > 0 || m.groundSpeed > STEERED_BELOW ? 0 : m.noseWheel * DEG;
  const elevator = FLYING.includes(m.phase) ? clamp(SURFACE_PER_RATE * m.pitchRate * DEG, -17, 30) : 0;
  airframe.elevator[0] = airframe.elevator[1] = elevator;
  airframe.rudder = moveTowards(airframe.rudder, rudder(s), seconds * RUDDER_RATE);
  // Fully open on the ground (published), then slowly closing with the height, 示意: the cabin pressure is not simulated.
  airframe.outflow = moveTowards(airframe.outflow, clamp(1 - m.height / OUTFLOW_HEIGHT * (1 - OUTFLOW_LEAST), OUTFLOW_LEAST, 1), seconds * OUTFLOW_RATE);
  if (m.airspeed > VANE_SPEED) airframe.alpha = moveTowards(airframe.alpha, clamp(alphaOf(m), -30, 30), seconds * VANE_RATE);
  else if (seconds === Infinity) airframe.alpha = 0; // without wind they stay as they are
  // Not simulated. The stop is computed without reverse thrust, so no reverser may open.
  airframe.stabiliser = airframe.aileron[0] = airframe.aileron[1] = airframe.reverser[0] = airframe.reverser[1] = 0;
  return airframe;
}
