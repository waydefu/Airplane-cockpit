// SPDX-License-Identifier: GPL-2.0-only
// What the instruments may show of the movement, in their units, and which modes the flight mode annunciator may name.
// Displays, sound, tablets and texts read this and never state.motion, and nothing selected on the FCU gets in. Pure rules.
// The modes belong to our demonstration: no certified automatic flight system, and the page must say so.
import {FOOT, KNOT, REPORTED, airAt, indicated} from "./air-logic.mjs";
import {RUNWAY, trueBearing} from "./airport-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {magneticHeading} from "./environment-logic.mjs";
import {PARKED_TURN} from "./scene-frame-logic.mjs";
import {TAKEOFF_PHASES} from "./takeoff-program-logic.mjs";

const DEG = 180 / Math.PI;
const TRACK_FROM = 30 * FOOT, AP_FROM = 100 * FOOT, AP_AFTER = 5; // s after lift-off
const FD_TEXT = ["", "1 FD -", "- FD 2", "1 FD 2"];              // as the PFD writes it today

/**
 * {thrust, vertical, lateral, fd, ap, athr}: the words of the columns, "" for blank; athr is "", "armed" (blue) or
 * "active" (white). A mode is named only while the demonstration really does it.
 * AP needs state.motion.liftOff, the value of motion.seconds at which the wheels left the ground: without it, no AP.
 */
export function flightModes(s, out = {}) {
  const m = s.motion;
  out.fd = FD_TEXT[(s.fd[0] ? 1 : 0) + (s.fd[1] ? 2 : 0)];
  out.thrust = out.vertical = out.lateral = out.ap = out.athr = "";
  if (!TAKEOFF_PHASES.includes(m.phase) || m.phase === "stopping" || m.phase === "stopped") return out;
  const running = (engineRunning(s, 0) ? 1 : 0) + (engineRunning(s, 1) ? 1 : 0);
  if (!running) return out;
  const up = m.phase === "accelerate" || m.phase === "ended" && m.height >= m.plan.accelerateAt;
  // With one engine the program keeps full thrust all the way, also above the acceleration height.
  const climbing = up && running === 2;
  out.thrust = climbing ? "THR CLB" : running < 2 || m.plan.thrust === 1 ? "MAN TOGA" : "MAN FLX";
  out.vertical = up ? "OP CLB" : "SRS";
  out.lateral = m.height >= TRACK_FROM ? "RWY TRK" : "RWY";
  out.athr = climbing ? "active" : "armed";
  if (m.height >= AP_FROM && m.liftOff != null && m.seconds - m.liftOff >= AP_AFTER) out.ap = "AP1";
  return out;
}

/**
 * The movement as instruments show it; the same `out` is filled again each time. ias, tas, gs: kt; accel: kt/s along the
 * nose; ralt: ft above the runway; alt: ft above sea level; vs: ft/min; pitch, roll: degrees, nose up and right wing down
 * positive; headingMag, trackMag, wind.from: degrees magnetic; plan: that of the take-off once the roll began, else null.
 */
export function flightData(s, out = {}) {
  const m = s.motion, weather = m.plan?.weather || REPORTED;
  out.ias = indicated(m.airspeed, airAt(weather, m.height)) / KNOT;
  out.tas = m.airspeed / KNOT;
  out.gs = m.groundSpeed / KNOT;
  out.accel = m.accel / KNOT;
  out.ralt = m.height / FOOT;
  out.alt = (RUNWAY.elevation + m.height) / FOOT;
  out.vs = m.verticalSpeed / FOOT * 60;
  out.pitch = m.pitch * DEG;
  out.roll = m.roll * DEG;
  out.headingMag = magneticHeading(trueBearing(m.heading) - (m.phase === "parked" ? PARKED_TURN : 0));
  // Pushed backwards it goes where the tail points. The wind lies along the runway, so in flight it causes no drift.
  out.trackMag = m.phase === "pushback" ? (out.headingMag + 180) % 360 : out.headingMag;
  out.onGround = m.height === 0;
  const wind = out.wind ||= {};
  wind.from = magneticHeading(trueBearing(0));
  wind.kt = weather.headwind / KNOT;
  out.plan = m.plan || null;
  flightModes(s, out.modes ||= {});
  return out;
}
