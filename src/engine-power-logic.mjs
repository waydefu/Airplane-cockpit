// SPDX-License-Identifier: GPL-2.0-only
// The LEAP-1A26 above idle: how fast it speeds up, what it burns and how hard it pushes. Pure rules.
// engine-logic.mjs starts and stops the engine; an engine whose phase is "idle" runs, and this module moves it from there.
// Taxiing and the take-off call it. The exhaust temperature follows from N1 in engine-logic.mjs.
//
// [T] type data sheet of the engine: 12,064 daN for take-off. [I] ICAO engine emissions databank, 20CM089.
// [A] Airbus, Aircraft Characteristics 5-8-0. [GPL] FlightGear A320-family, Engines/leap-1a26_1.xml. 示意 marks our own choice.
import {IDLE_N1, IDLE_N2, engineRunning} from "./engine-logic.mjs";
import {interpolate, moveTowards} from "./rates-logic.mjs";

export const RATED_THRUST = 120640;            // N per engine at sea level, standing still [T]
export const IDLE_THRUST = 8250;               // N [A], the graph of the LEAP-1A; that of the PW1100G has 7500
export const TAKEOFF_N1 = 84;                  // percent, 示意: only pilots of simulators quote a figure, 83 to 84
const N2_PER_N1 = .5723;                       // [GPL]
// Percent N1 to percent N1 per second, speeding up and slowing down [GPL].
const SPOOL = [[24, 1.1], [28, 2.9], [46, 9.7], [68, 15.4], [80, 19.6], [94, 21.4]];
const SETTLE = 1.5;                            // per second, 示意: the last few percent come softly
const IDLE_SHARE = IDLE_THRUST / RATED_THRUST;
// Share of the rated thrust to fuel flow in kg/h: the three upper points are [I], idle is that of engine-logic.mjs.
const FLOW_BY_SHARE = [[IDLE_SHARE, 290], [.3, 878], [.85, 2556], [1, 3100]];

/** Share of the rated thrust that an engine makes at this N1. The square law is that of [GPL]. */
export function thrustShare(n1) {
  if (n1 < IDLE_N1) return IDLE_SHARE * (Math.max(0, n1) / IDLE_N1) ** 2;
  return IDLE_SHARE + (1 - IDLE_SHARE) * ((n1 - IDLE_N1) / (TAKEOFF_N1 - IDLE_N1)) ** 2;
}
/** The N1 for a share of the rated thrust. */
export const n1For = share => IDLE_N1 + (TAKEOFF_N1 - IDLE_N1) * Math.sqrt(Math.max(0, share - IDLE_SHARE) / (1 - IDLE_SHARE));

/**
 * How much of its thrust an engine keeps at this speed and height. Bartel and Young, "Simplified Thrust and Fuel
 * Consumption Models for Modern Two-Shaft Turbofan Engines", J. Aircraft 45 (2008), equations 11 to 14, with the bypass
 * ratio 11.1 of [I] and the gas generator function of their figure 5 as fitted by OpenAP (TU Delft).
 */
const BYPASS = 11.1;
const DROP = .377 * (1 + BYPASS) / Math.sqrt((1 + .82 * BYPASS) * (.0606 * BYPASS + .6337)), RAM = .23 + .19 * Math.sqrt(BYPASS);
export function thrustKept(mach, pressureRatio) {
  const p = pressureRatio, p2 = p * p, p3 = p2 * p;
  return -.4327 * p2 + 1.3855 * p + .0472 - DROP * (.9106 * p3 - 1.7736 * p2 + 1.8697 * p) * mach +
    RAM * (.1377 * p3 - .4374 * p2 + 1.3003 * p) * mach * mach;
}
/** Actual thrust of engine i in N, from its actual N1. Only a burning engine pushes. */
export function engineThrust(s, i, speed, air) {
  const e = s.engines[i];
  return e.ff > 0 ? RATED_THRUST * thrustShare(e.n1) * thrustKept(speed / air.sound, air.pressureRatio) : 0;
}

/** Moves the running engine i towards the N1 for `share`; idle is the least. An engine that does not run is left alone. */
export function advancePower(s, i, share, seconds) {
  if (!engineRunning(s, i)) return;
  const e = s.engines[i], target = n1For(share);
  const rate = Math.min(interpolate(SPOOL, e.n1), Math.max(.2, Math.abs(target - e.n1) * SETTLE));
  e.n1 = moveTowards(e.n1, target, rate * seconds);
  e.n2 = IDLE_N2 + (e.n1 - IDLE_N1) * N2_PER_N1;
  e.ff = interpolate(FLOW_BY_SHARE, thrustShare(e.n1));
}
