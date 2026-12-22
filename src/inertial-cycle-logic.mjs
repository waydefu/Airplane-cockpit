// SPDX-License-Identifier: GPL-2.0-only
// One inertial reference unit over time: knob, alignment, what is valid and the ON BAT lamp. Every function returns a new
// state and changes nothing. Durations are in timing-logic.mjs. Not connected to the simulator yet: until then the page
// follows the simple rules of inertial-logic.mjs.
import {TIMES, TIME_SLACK, alignSeconds, usableSeconds} from "./timing-logic.mjs";

export const INERTIAL_KNOB = Object.freeze(["off", "nav", "att"]);
const OFF_LONG_AGO = TIMES.fastAlignWindow.value + 1; // the off time needs no larger value

export const newInertial = () => Object.freeze({
  knob: "off", powered: false,
  elapsed: 0, duration: 0, full: 0, // seconds: since the alignment began, its length, length of a full one here
  offFor: OFF_LONG_AGO, quick: false // quick: switched off from a finished alignment with power on
});

const next = (unit, changes) => Object.freeze({...unit, ...changes});
const working = unit => unit.knob !== "off" && unit.powered;
const done = unit => working(unit) && unit.elapsed >= unit.duration - TIME_SLACK;

/** "off" (also without power), "aligning", "nav" (ready), "att-wait" or "att". */
export function inertialPhase(unit) {
  if (!working(unit)) return "off";
  if (unit.knob === "att") return done(unit) ? "att" : "att-wait";
  return done(unit) ? "nav" : "aligning";
}

/** Turns the knob. Back to NAV within the window after a finished alignment gives the short alignment. */
export function turnInertialKnob(unit, knob, latitude) {
  if (knob === unit.knob || !INERTIAL_KNOB.includes(knob)) return unit;
  if (knob === "off") return next(unit, {knob, elapsed: 0, offFor: 0, quick: unit.knob === "nav" && done(unit)});
  const full = alignSeconds(latitude);
  const short = unit.knob === "off" && unit.quick && unit.offFor <= TIMES.fastAlignWindow.value + TIME_SLACK;
  // 示意: ATT is given the time the attitude needs in NAV.
  const duration = knob === "att" ? TIMES.attitudeValid.value : short ? TIMES.fastAlign.value : full;
  return next(unit, {knob, elapsed: 0, duration, full, quick: false});
}

/**
 * Lets time pass. `powered`: any battery or AC source, so a change from one source to another is no interruption.
 * `moving`: the aircraft moved during this step.
 */
export function stepInertial(unit, seconds, {powered, moving = false}) {
  const dt = usableSeconds(seconds);
  const off = unit.knob === "off";
  const offFor = off ? Math.min(OFF_LONG_AGO, unit.offFor + dt) : unit.offFor;
  if (!powered) {
    return next(unit, {powered: false, elapsed: 0, offFor, quick: false, duration: unit.knob === "nav" ? unit.full : unit.duration});
  }
  if (off) return next(unit, {powered: true, offFor});
  // 示意: movement while aligning starts the full alignment again.
  if (moving && unit.knob === "nav" && !done(unit)) return next(unit, {powered: true, elapsed: 0, duration: unit.full});
  const sum = unit.elapsed + dt;
  return next(unit, {powered: true, elapsed: sum >= unit.duration - TIME_SLACK ? unit.duration : sum});
}

const reached = (unit, seconds) => unit.elapsed >= seconds - TIME_SLACK;

/** What the unit delivers now. `navigation` needs the finished alignment. */
export function inertialValid(unit) {
  const on = working(unit);
  return {
    airData: on && reached(unit, TIMES.airDataValid.value),
    attitude: on && reached(unit, TIMES.attitudeValid.value),
    heading: on && unit.knob === "nav" && reached(unit, Math.min(TIMES.headingValid.value, unit.duration)),
    navigation: inertialPhase(unit) === "nav"
  };
}

/** The amber ON BAT lamp: a short test after the start, and as long as only a battery feeds the unit. */
export function onBatLamp(unit, {ac}) {
  if (!working(unit)) return false;
  const from = TIMES.onBatDelay.value;
  return !ac || (reached(unit, from) && !reached(unit, from + TIMES.onBatLamp.value));
}

/** The running alignment, {id, share 0 to 1, remaining seconds}, or null. */
export function inertialProgress(unit) {
  if (!working(unit) || done(unit)) return null;
  return {id: unit.knob === "att" ? "attitude" : "align", share: unit.elapsed / unit.duration, remaining: unit.duration - unit.elapsed};
}
