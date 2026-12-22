// SPDX-License-Identifier: GPL-2.0-only
// The APU over time: master, intake flap, start, available, cool-down after bleed use and stop. Every function returns a
// new state, or the same one when it refuses, and changes nothing. Durations are in timing-logic.mjs.
// Not connected to the simulator yet.
import {TIMES, TIME_SLACK, usableSeconds} from "./timing-logic.mjs";
import {interpolate} from "./rates-logic.mjs";

const at = key => TIMES[key].value;
/** Position on the run-down curve (seconds) at which the speed has fallen to `n` percent. */
const stopTimeAt = n => interpolate(at("apuStopN").map(([seconds, percent]) => [percent, seconds]).reverse(), n);
const RUNNING = ["waiting", "starting", "available", "cooling"];

export const newApu = () => Object.freeze({
  master: false, powered: false,
  phase: "off",    // off, waiting (flap or self test), starting, available, cooling, stopping
  n: 0,            // percent
  t: 0,            // seconds: since the starter engaged, or the position on the run-down curve
  coast: at("apuSpoolDown"), // position the run-down curve would have now, had there been no new START
  flap: 0,         // share open
  test: 0,         // seconds of the control box self test
  bleed: false,
  sinceBleed: null, // seconds since the bleed closed in this run; 0 while open, null when never used
  startTotal: 0    // seconds from the START press to AVAIL, for the share done
});

const next = (apu, changes) => Object.freeze({...apu, ...changes});

function shutDown(apu) {
  const changes = {bleed: false, sinceBleed: null};
  return next(apu, apu.n > 0 ? {...changes, phase: "stopping", t: stopTimeAt(apu.n)} : {...changes, phase: "off", t: 0, n: 0});
}

const flapLeft = apu => (1 - apu.flap) * at("apuFlapOpen");
const waitLeft = apu => Math.max(flapLeft(apu), at("apuSelfTest") - apu.test);
const cooled = apu => apu.sinceBleed === null || apu.sinceBleed >= at("apuCooldown") - TIME_SLACK;

/** MASTER button. Without power it does not come on. */
export function setApuMaster(apu, on, powered) {
  if (on === apu.master || (on && !powered)) return apu;
  if (on) return next(apu, {master: true, powered, test: 0, phase: apu.phase === "cooling" ? "available" : apu.phase}); // 示意
  const off = next(apu, {master: false, bleed: false, sinceBleed: apu.bleed ? 0 : apu.sinceBleed});
  if (off.phase === "available") return cooled(off) ? shutDown(off) : next(off, {phase: "cooling"});
  return off.phase === "waiting" || off.phase === "starting" ? shutDown(off) : off;
}

export const canStartApu = (apu, powered) => apu.master && powered && !RUNNING.includes(apu.phase) && apu.n < at("apuFlapCloseN");

/** START button. The starter engages once the flap is open. */
export function pressApuStart(apu, powered) {
  if (!canStartApu(apu, powered)) return apu;
  const wait = waitLeft(apu);
  // 示意: a restart during the run-down keeps falling until the start curve is higher.
  const coast = apu.phase === "stopping" ? apu.t : at("apuSpoolDown");
  return next(apu, {powered, phase: wait > TIME_SLACK ? "waiting" : "starting", t: 0, coast, sinceBleed: null,
    startTotal: wait + at("apuStartToAvail")});
}

export function setApuBleed(apu, on) {
  if (on === apu.bleed || (on && !(apu.phase === "available" && apu.master && apu.powered))) return apu;
  return next(apu, {bleed: on, sinceBleed: 0});
}

/** Where the flap is heading, or null while it holds. 示意: it holds without power. */
function flapTarget(apu) {
  if (!apu.powered) return null;
  if (apu.master) return 1;
  const slow = apu.phase === "off" || (apu.phase === "stopping" && apu.t >= stopTimeAt(at("apuFlapCloseN")) - TIME_SLACK);
  return slow ? 0 : null;
}

/** Seconds until something switches over. */
function untilChange(apu) {
  const times = [], target = flapTarget(apu);
  if (apu.powered && apu.master) times.push(at("apuSelfTest") - apu.test);
  if (target !== null) times.push(Math.abs(target - apu.flap) * at(target ? "apuFlapOpen" : "apuFlapClose"));
  if (apu.phase === "starting") times.push(at("apuStartToAvail") - apu.t);
  if (apu.phase === "cooling") times.push(at("apuCooldown") - apu.sinceBleed);
  if (apu.phase === "stopping") times.push(at("apuSpoolDown") - apu.t, stopTimeAt(at("apuFlapCloseN")) - apu.t);
  return Math.min(Infinity, ...times.filter(seconds => seconds > TIME_SLACK));
}

const snap = (value, end) => (value >= end - TIME_SLACK ? end : value);
const startSpeed = t => interpolate(at("apuStartN"), t - at("apuStarterToIgnition"));
const startCurveEnd = () => at("apuStarterToIgnition") + at("apuStartN").at(-1)[0];

/** Moves `apu` on by no more than the time to the next change. */
function slice(apu, dt) {
  const s = {...apu}, target = flapTarget(apu);
  if (apu.powered && apu.master) s.test = snap(apu.test + dt, at("apuSelfTest"));
  if (target !== null && target !== apu.flap) {
    const step = dt / at(target ? "apuFlapOpen" : "apuFlapClose");
    s.flap = Math.abs(target - apu.flap) <= step + TIME_SLACK / at("apuFlapOpen") ? target : apu.flap + Math.sign(target - apu.flap) * step;
  }
  if (apu.sinceBleed !== null && !apu.bleed) s.sinceBleed = snap(apu.sinceBleed + dt, at("apuCooldown"));
  if (RUNNING.includes(apu.phase)) {
    s.coast = snap(apu.coast + dt, at("apuSpoolDown"));
    if (apu.phase !== "waiting") s.t = snap(apu.t + dt, startCurveEnd());
    else if (waitLeft(s) <= TIME_SLACK) s.phase = "starting";
    s.n = Math.max(interpolate(at("apuStopN"), s.coast), startSpeed(s.t));
    if (apu.phase === "starting" && s.t >= at("apuStartToAvail") - TIME_SLACK) s.phase = "available";
    if (apu.phase === "cooling" && cooled(s)) Object.assign(s, {phase: "stopping", t: 0, sinceBleed: null});
  } else if (apu.phase === "stopping") {
    s.t = snap(apu.t + dt, at("apuSpoolDown"));
    s.n = interpolate(at("apuStopN"), s.t);
    if (s.t === at("apuSpoolDown")) Object.assign(s, {phase: "off", t: 0, n: 0});
  }
  return Object.freeze(s);
}

/** Lets time pass. Loss of power stops the APU; it does not come back by itself. */
export function stepApu(apu, seconds, powered) {
  let now = next(apu, {powered});
  if (!powered) now = next(RUNNING.includes(now.phase) ? shutDown(now) : now, {bleed: false, test: 0});
  let left = usableSeconds(seconds);
  while (left > TIME_SLACK) {
    const dt = Math.min(left, untilChange(now));
    now = slice(now, dt);
    left -= dt;
  }
  return now;
}

const process = (id, done, total) => ({id, share: Math.min(1, Math.max(0, done / total)), remaining: total - done});

/** Everything that is running by itself: flapOpen, flapClose, start, cooldown, spoolDown. */
export function apuProcesses(apu) {
  const list = [], target = flapTarget(apu);
  if (target !== null && target !== apu.flap) {
    const total = at(target ? "apuFlapOpen" : "apuFlapClose");
    list.push(process(target ? "flapOpen" : "flapClose", (target ? apu.flap : 1 - apu.flap) * total, total));
  }
  if (apu.phase === "waiting" || apu.phase === "starting") {
    const remaining = apu.phase === "waiting" ? waitLeft(apu) + at("apuStartToAvail") : at("apuStartToAvail") - apu.t;
    list.push(process("start", apu.startTotal - remaining, apu.startTotal));
  }
  if (apu.phase === "cooling") list.push(process("cooldown", apu.sinceBleed, at("apuCooldown")));
  if (apu.phase === "stopping") list.push(process("spoolDown", apu.t, at("apuSpoolDown")));
  return list;
}
