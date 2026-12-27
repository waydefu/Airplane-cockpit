// SPDX-License-Identifier: GPL-2.0-only
// How the aircraft rolls when it is steered and not led along the route: nose wheel, tyres, thrust, brakes, what slows it on
// grass and what stops it before it touches anything. Pure rules, called by motion-logic.mjs, which owns the motion `m`.
//
// The angles are the published ones of aircraft-size-logic.mjs, the thrust that of engine-power-logic.mjs. Everything marked
// 示意 is our own choice: no published figure was read for it. As on the route, groundSpeed is the speed of the nose wheel.
import {GRAVITY, REPORTED} from "./air-logic.mjs";
import {TURNING_RADII, WHEELBASE, noseWheelOf} from "./aircraft-size-logic.mjs";
import {advancePower, thrustShare} from "./engine-power-logic.mjs";
import {BRAKING, ROLLING} from "./flight-logic.mjs";
import {moveTowards} from "./rates-logic.mjs";
import {beyondHolding, clearance, legsOnPavement, onRunway as overRunway, solidsNear, solidsNow} from "./taxi-ground-logic.mjs";
import {between, nearestOnLine} from "./taxi-line-logic.mjs";
import {aircraftMass} from "./takeoff-speeds-logic.mjs";
import {ourRoute} from "./tow-route-logic.mjs";

const RAD = Math.PI / 180, {cos, sin, max, min, abs} = Math;
export const BREAK_AWAY = .04;           // of the weight: resistance until the wheels turn. Airbus, Aircraft Characteristics 5-8-0, for a tow
/** The largest real angle of the nose wheel: the last row of the published turns, at 75 degrees of steering. */
export const LARGEST_ANGLE = TURNING_RADII.at(-1)[0] * RAD;
const STEERING_RATE = 20 * RAD;          // rad/s, 示意
const STEERING_FADES = [10, 36];         // m/s, 示意: from here on it turns less, and at the second one not at all
const FINE = 1.7;                        // 示意: the middle of the pad moves the wheel only a little
const GRIP = {dry: 2, wet: 1.2};         // m/s² sideways, 示意: more than that and the nose wheel slides
const SCRUB = .8;                        // m/s² that a sliding nose wheel takes away, 示意
const MOST_SHARE = thrustShare(40);      // 40 percent N1, 示意: usual advice for the most thrust while taxiing
const BRAKE_RATE = 2.5;                  // full braking per second, 示意
const WET_BRAKES = .6;                   // 示意
export const GRASS = 6;                         // m/s², 示意: soft ground holds the wheels
const GENTLE = .3, HARD = .9;            // share of full braking: when told to stop, and when something is in the way, 示意
export const ROOM = 2, LEAST_ROOM = .5;         // metres to anything solid: where it stops, and where it never gets, 示意
const SAMPLE = 1.5;                      // metres between two places that are looked at ahead
const ARRIVES = 30;                      // metres before the holding position where standing counts as waiting there, 示意
/** On the runway: how far beside the centre line, how far turned and how far along it the take-off may begin, 示意. */
export const ALIGNED = Object.freeze({off: 1.5, turned: 2 * RAD, from: 60, beyond: 120});

/** What the user asks for: steer -1 to 1, to the right; power and brake 0 to 1. */
export const newHand = () => ({steer: 0, power: 0, brake: 0});
const wheelFor = (steer, speed) => Math.sign(steer) * abs(steer) ** FINE * LARGEST_ANGLE *
  max(0, min(1, (STEERING_FADES[1] - speed) / (STEERING_FADES[1] - STEERING_FADES[0])));
export function turnNoseWheel(m, wanted, seconds) {
  m.noseWheel = moveTowards(m.noseWheel, max(-LARGEST_ANGLE, min(LARGEST_ANGLE, wanted)), STEERING_RATE * seconds);
}
/** Rolls `metres` at this speed: the nose wheel leads, the main wheels trail. Returns whether the nose wheel slides, in a wider turn than it points. */
export function roll(m, metres, speed, wet) {
  const most = (wet ? GRIP.wet : GRIP.dry) * WHEELBASE / max(speed * speed, 1e-6), wants = sin(m.noseWheel), side = max(-most, min(most, wants));
  const turned = side / WHEELBASE * metres, along = m.heading + turned / 2, ahead = Math.sqrt(1 - side * side) * metres;
  m.u += cos(along) * ahead;
  m.v += sin(along) * ahead;
  m.heading += turned;
  return abs(wants) > most;
}

/** On the runway, standing or about to: metres and radians that are missing, or null where a take-off may begin. */
export function misaligned(m) {
  const off = abs(m.v) > abs(noseWheelOf(m)[1]) ? m.v : noseWheelOf(m)[1], turned = between(0, m.heading), {end} = ourRoute().route, line = poseU(end);
  if (abs(off) <= ALIGNED.off && abs(turned) <= ALIGNED.turned && m.u >= ALIGNED.from && m.u <= line + ALIGNED.beyond) return null;
  return {off, turned, beyond: m.u > line + ALIGNED.beyond};
}
const poseU = () => {const {route} = ourRoute(); return route.u[route.count - 1];};

const ahead = {}, before = {};
const RUNWAY_ROOM = 8;                   // metres before the runway where it has to stand at the latest, 示意
/** {metres, what}: the least room on the next `metres` of the way with the wheel where it is. */
export function roomAhead(m, metres, solids, wet) {
  let least = clearance(m, solids, ROOM + 1);
  Object.assign(ahead, {u: m.u, v: m.v, heading: m.heading, noseWheel: m.noseWheel});
  for (let done = 0; done < metres && least.metres > LEAST_ROOM; done += SAMPLE) {
    roll(ahead, SAMPLE, m.groundSpeed, wet);
    const next = clearance(ahead, solids, least.metres);
    if (next.metres < least.metres) least = next;
  }
  return least;
}
/** Metres that it needs to stop from now on, with the brakes that are used when something is in the way. */
const stopsIn = (m, wet) => m.groundSpeed ** 2 / (2 * BRAKING * HARD * (wet ? WET_BRAKES : 1)) + m.groundSpeed * .5;
/** So fast that braking at the marking would be too late to stay off the runway. */
function endsOnRunway(m, wet) {
  const metres = stopsIn(m, wet);
  if (!overRunway(m, metres + RUNWAY_ROOM)) return false;
  Object.assign(ahead, {u: m.u, v: m.v, heading: m.heading, noseWheel: m.noseWheel});
  for (let done = 0; done < metres; done += SAMPLE) {
    roll(ahead, Math.min(SAMPLE, metres - done), m.groundSpeed, wet);
    if (overRunway(ahead, RUNWAY_ROOM)) return true;
  }
  return false;
}
/** "" or what stands in the way: it has to brake now, or may not set out in this direction. */
function inTheWay(m, wet, all) {
  const stopping = stopsIn(m, wet), solids = solidsNear(m, all, stopping + ROOM + 1);
  if (!solids.length) return "";
  if (m.groundSpeed === 0) {             // too close already, but each way that leads out of it is open
    const here = clearance(m, solids, ROOM + .5), soon = roomAhead(m, .1, solids, wet);
    return soon.metres < ROOM && soon.metres <= here.metres ? soon.what : "";
  }
  const least = roomAhead(m, stopping, solids, wet);
  if (least.metres >= ROOM) return "";
  return least.metres < clearance(m, solids, ROOM + 1).metres ? least.what : "";
}

/** What the engines and the brakes make of `before` in `seconds`: the new speed. `power`: share of the rated thrust, 0 idle; `pedal` 0 to 1. */
export function rollingSpeed(s, m, power, pedal, slower, seconds, wet) {
  const mass = aircraftMass(s), push = m.thrust[0] + m.thrust[1], before = m.groundSpeed;
  for (const i of [0, 1]) advancePower(s, i, power, seconds);
  m.brakes = moveTowards(m.brakes, pedal, BRAKE_RATE * seconds);
  if (before === 0 && (pedal > 0 || push < BREAK_AWAY * GRAVITY * mass)) return 0;
  return max(0, before + (push / mass - ROLLING * GRAVITY - slower - m.brakes * BRAKING * (wet ? WET_BRAKES : 1)) * seconds);
}
/** Writes what follows from the new speed. */
export function afterRoll(m, speed, seconds) {
  m.accel = speed === 0 ? 0 : (speed - m.groundSpeed) / seconds;
  m.groundSpeed = speed;
  m.phase = speed === 0 ? "standing" : "taxiing";
  m.airspeed = max(0, speed + REPORTED.headwind * cos(m.heading));
}
const spot = {};
/** Where the aircraft is on the route now, between `from` and its goal. The furthest place is kept as well: the tractor goes by it. */
export function markWay(m, from) {
  nearestOnLine(noseWheelOf(m), from, m.goal, spot);
  m.way = min(spot.way, m.goal - .01);   // only an arrival gets to the goal itself
  m.furthest = max(m.furthest, m.way);
  return spot;
}

/** As roll(), for whatever brakes because of some trouble, on the grass as well, but never closer to anything solid than a hand's breadth, whatever a look ahead has missed: false if it had to stop instead. */
export function rollClear(m, metres, speed, wet, solids) {
  Object.assign(before, {u: m.u, v: m.v, heading: m.heading});
  m.slides = roll(m, metres, speed, wet);
  const room = clearance(m, solids, LEAST_ROOM);
  if (room.metres >= LEAST_ROOM || room.metres >= clearance(before, solids, LEAST_ROOM).metres) return true;
  Object.assign(m, before);
  return false;
}

/** Standing where the next clearance is awaited or the take-off begins. */
function arrived(m, onRunway) {
  if (onRunway) return !misaligned(m);
  return m.trouble === "W" || !m.trouble && m.goal - m.way <= ARRIVES && abs(spot.off) < 10;
}

/** Whether an aircraft can stand at this place at all: on pavement, clear of everything, and not beyond a marking unless it may be. */
export const couldStand = (pose, way, mayBeBeyond) => legsOnPavement(pose) === 3 && clearance(pose, solidsNow(way), LEAST_ROOM).metres >= LEAST_ROOM &&
  (mayBeBeyond || !beyondHolding(pose));
function stopAtGoal(m) {
  m.overran = m.trouble === "W";
  m.way = m.furthest = m.goal;
}

/**
 * One step by hand. from: where the present part of the way begins; onRunway: the goal is the line-up, so that the markings may be crossed.
 * m.trouble: "", "grass", "W" or "CC" for a holding marking that was crossed, "runway" when it would be too late to brake there, or what is in the way, a key of NEAR_TEXT; m.slides: too fast for the turn.
 */
export function handStep(s, m, {from, onRunway, wet}, seconds) {
  const waits = m.way === m.goal, {hand} = m, solids = solidsNow(m.furthest);
  if (m.groundSpeed === 0 && !hand.power && !waits && !m.halted && hand.steer === 0 && m.noseWheel === 0 && !m.trouble && m.brakes === (hand.brake || 0)) {
    rollingSpeed(s, m, 0, hand.brake, 0, seconds, wet); // nothing is asked for: nothing has to be worked out
    if (arrived(m, onRunway)) stopAtGoal(m);
    return;
  }
  turnNoseWheel(m, wheelFor(hand.steer, m.groundSpeed), seconds);
  const legs = legsOnPavement(m), crossed = onRunway || waits ? "" : beyondHolding(m) || (endsOnRunway(m, wet) ? "runway" : ""), near = legs < 3 || crossed ? "" : inTheWay(m, wet, solids);
  m.trouble = legs < 3 ? "grass" : crossed || (near && (m.groundSpeed > 0 || hand.power > 0 || m.trouble === near) ? near : "");
  const stuck = m.trouble !== "", stop = waits || m.halted || stuck;
  const pedal = max(stuck ? HARD : stop ? GENTLE : 0, hand.brake), power = stop || hand.brake ? 0 : hand.power * MOST_SHARE;
  let speed = rollingSpeed(s, m, power, pedal, (legs < 3 ? GRASS : 0) + (m.slides ? SCRUB : 0), seconds, wet);
  if (speed > 0) {
    if (!near && !m.trouble) m.slides = roll(m, speed * seconds, speed, wet);
    else if (!rollClear(m, speed * seconds, speed, wet, solids)) speed = 0;
  } else m.slides = false;
  afterRoll(m, speed, seconds);
  if (waits) return;
  markWay(m, from);
  if (speed === 0 && arrived(m, onRunway)) stopAtGoal(m);
}
