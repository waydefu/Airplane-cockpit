// SPDX-License-Identifier: GPL-2.0-only
// The demonstration takes over from the user: it steers the aircraft back to the painted line, with the same wheels and engines as by hand,
// and on along it to the goal. Nothing is ever put on the line. Before that it is tried out, to say why when it cannot be done.
// Pure rules, called by motion-logic.mjs, which owns the motion `m`.
import {GRAVITY} from "./air-logic.mjs";
import {WHEELBASE, noseWheelOf} from "./aircraft-size-logic.mjs";
import {RATED_THRUST} from "./engine-power-logic.mjs";
import {BRAKING, ROLLING} from "./flight-logic.mjs";
import {beyondHolding, clearance, legsOnPavement, solidsNow} from "./taxi-ground-logic.mjs";
import {LARGEST_ANGLE, afterRoll, markWay, misaligned, roll, rollingSpeed, turnNoseWheel} from "./taxi-hand-logic.mjs";
import {between, directionAt, nearestOnLine} from "./taxi-line-logic.mjs";
import {aircraftMass} from "./takeoff-speeds-logic.mjs";
import {TAXI_SPEEDS, ourRoute, speedLimitAt} from "./tow-route-logic.mjs";

const {abs, atan2, max, min, sin, sqrt} = Math;
const REACH = 9;                         // metres: from this far off the line it heads for it at 45 degrees, 示意
const LOOK = .5;                         // seconds that the wheel is ahead of a turn, 示意
const BACK_TO_LINE = 3;                  // m/s until it is on the line, 示意
const ROOM = 2.5;                        // metres to anything solid in the trial, a little more than by hand stops it, 示意
const FIRM = 1.2, FIRMEST = 2;            // m/s²: when the user hands it over too fast for the place, and at most, 示意
const STEP = .1, LONGEST = 240;          // s of the trial
const ON_LINE = {off: .2, turned: .02};  // here the trial ends: from now on it is the way of the demonstration

/** The angle of the nose wheel that leads to the line, {way, off} being the place on it. */
export const angleTo = (m, {way, off}) => max(-LARGEST_ANGLE, min(LARGEST_ANGLE,
  between(m.heading, directionAt(way + LOOK * m.groundSpeed) - atan2(off, REACH))));
/** The highest speed for this place, this angle of the wheel and the way that is left. */
function allowed(m, {way, off}, angle) {
  const {route, limits} = ourRoute(), {brake, sideways} = TAXI_SPEEDS;
  return min(speedLimitAt(route, limits, way), sqrt(2 * brake * max(0, m.goal - way)), sqrt(sideways * WHEELBASE / max(abs(sin(angle)), abs(sin(m.noseWheel)), 1e-6)),
    abs(off) > .5 ? BACK_TO_LINE : Infinity);
}

/** m/s² to slow down with: as gently as on the route, unless it is too fast for that. */
const slowing = (speed, top, left) => max(speed - top > .5 ? FIRM : TAXI_SPEEDS.brake, min(FIRMEST, speed * speed / 2 / max(left, .1)));

/** One step back to the line and along it. The brakes and the engines work as on the route. */
export function joinStep(s, m, {from, onRunway, wet}, seconds) {
  const {accelerate} = TAXI_SPEEDS, mass = aircraftMass(s), before = m.groundSpeed;
  if (m.way === m.goal || m.trouble === "astray") {rollingSpeed(s, m, 0, 1, 0, seconds, wet); m.groundSpeed = 0; return;}
  const at = markWay(m, from), angle = angleTo(m, at), going = !m.halted, top = going ? allowed(m, at, angle) : 0;
  turnNoseWheel(m, angle, seconds);
  const wanted = !going ? 0 : before === 0 ? accelerate : max(0, min(accelerate, top - before));
  const push = m.thrust[0] + m.thrust[1], free = push / mass - ROLLING * GRAVITY, share = wanted ? mass * (wanted + ROLLING * GRAVITY) / 2 / RATED_THRUST : 0;
  const least = max(0, before - (going ? slowing(before, top, m.goal - at.way) : TAXI_SPEEDS.brake) * seconds), speed = max(least, min(top, before + min(accelerate, free) * seconds));
  const real = rollingSpeed(s, m, share, before === 0 && going ? 0 : m.brakes, 0, seconds, wet); // moves the engines; standing, it says whether they are strong enough
  const next = before === 0 && (real === 0 || !going) ? 0 : speed;
  if (next > 0) roll(m, next * seconds, next, wet);
  afterRoll(m, next, seconds);
  m.slides = false; m.trouble = "";
  m.brakes = next === 0 ? going ? m.brakes : 1 : max(0, min(1, (free - m.accel) / BRAKING));
  if (m.goal - markWay(m, from).way < .02 && next < .3) finish(m, onRunway);
}
function finish(m, onRunway) {
  if (onRunway && misaligned(m)) {m.trouble = "astray"; return;}
  m.way = m.furthest = m.goal;
  afterRoll(m, 0, 1);
  m.brakes = 1;
}

/** "" or why the demonstration cannot take over here, a key of JOINS in taxi-texts.mjs: it is driven through without pictures. */
export function whyNotJoin(m, {from, onRunway, wet}) {
  if (m.way === m.goal) return "";
  if (legsOnPavement(m) < 3) return "grass";
  if (!onRunway && beyondHolding(m)) return "beyond";
  if (m.groundSpeed ** 2 / 2 / FIRMEST > m.goal - nearestOnLine(noseWheelOf(m), from, m.goal).way) return "fast";
  const t = {...m}, solids = solidsNow(m.furthest), at = {};
  for (let seconds = 0; seconds < LONGEST; seconds += STEP) {
    nearestOnLine(noseWheelOf(t), from, t.goal, at);
    const angle = angleTo(t, at), top = allowed(t, at, angle), left = t.goal - at.way;
    if (abs(at.off) < ON_LINE.off && abs(between(t.heading + t.noseWheel, at.direction)) < ON_LINE.turned && abs(t.noseWheel) < .5 && left > (onRunway ? 40 : 1)) return "";
    if (left < .1) return onRunway && misaligned(t) ? "late" : "";
    turnNoseWheel(t, angle, STEP);
    t.groundSpeed = max(.3, t.groundSpeed - slowing(t.groundSpeed, top, left) * STEP, min(top, t.groundSpeed + TAXI_SPEEDS.accelerate * STEP));
    roll(t, t.groundSpeed * STEP, t.groundSpeed, wet);
    if (legsOnPavement(t) < 3) return "narrow";
    if (!onRunway && beyondHolding(t)) return "beyond";
    if (clearance(t, solids, ROOM).metres < ROOM && clearance(m, solids, ROOM).metres >= clearance(t, solids, ROOM).metres) return "solid";
  }
  return "narrow";
}
