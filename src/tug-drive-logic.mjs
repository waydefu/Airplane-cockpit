// SPDX-License-Identifier: GPL-2.0-only
// The tractor with its tow bar as a machine: sizes, how one part follows the other, the ways that it drives and how fast. Pure
// rules. When it drives them is in tug-logic.mjs. Runway frame of airport-logic.mjs: metres, radians, clockwise seen from above.
//
// Sizes: published data of tractors of this class (BISON D 370: 5.07 by 2.26 by 2.03 m, wheelbase 2.16 m) and of tow bars for
// the A320 (5.49 m). 示意 marks our own choice.
import {NOSE_OVERHANG, WHEELBASE, pointOf} from "./aircraft-size-logic.mjs";
import {OUR_STAND} from "./airport-logic.mjs";
import {follow, ourRoute, poseAt} from "./tow-route-logic.mjs";

/** Metres. The cab is at the front end, which faces the aircraft while pushing. All four wheels steer, front and rear opposite. */
export const TUG = Object.freeze({
  length: 5.07, width: 2.26, height: 2.03, wheelbase: 2.16,
  pivot: 2.16 / 2,                       // front axle to the point that rolls straight on: the middle, as all wheels steer
  track: 1.85, wheelRadius: .48,         // 示意, from the usual tyres of this class
  hitch: 2.54 + .33,                     // middle of the tractor to the pin, the same at both ends; .33 示意
  bar: 5.5,                              // axle of the nose wheels to the pin; the fitting sits on the front of the leg, 示意
  barWheels: 3,                          // pin to the small wheels of the bar, 示意
  barWheelRadius: .15
});

const {atan2, cos, hypot, sin} = Math;
export const wrap = a => atan2(sin(a), cos(a));
/**
 * How far something turns that is drawn by a joint and cannot slip sideways: its heading, towards the joint, the step du, dv of
 * the joint, and the metres from the joint to the point that rolls straight on.
 */
export function drawn(heading, du, dv, metres) {
  const step = hypot(du, dv) / metres, towards = atan2(dv, du), first = sin(wrap(towards - heading)) * step;
  return sin(wrap(towards - heading - first / 2)) * step;
}

// ---- drives: each speeds up, keeps its speed and slows down to a stop ----
/** m/s and m/s². work: 5 km/h, the limit at both airports for towing on an apron, see TOW_SPEEDS; the others 示意. */
export const TUG_SPEEDS = Object.freeze({work: 5 / 3.6, creep: .2, accelerate: .5});
/** Metres after `seconds` of a drive that is `metres` long; it never gets faster than `top`. */
export function driven(seconds, metres, top) {
  const {accelerate} = TUG_SPEEDS, peak = Math.min(top, Math.sqrt(metres * accelerate)), ramp = peak / accelerate;
  const total = metres / peak + ramp, t = Math.max(0, Math.min(total, seconds));
  if (t < ramp) return accelerate * t * t / 2;
  return t > total - ramp ? metres - accelerate * (total - t) ** 2 / 2 : peak * (t - ramp / 2);
}
/** Seconds of such a drive. */
export const lasts = (metres, top) => {
  const peak = Math.min(top, Math.sqrt(metres * TUG_SPEEDS.accelerate));
  return metres / peak + peak / TUG_SPEEDS.accelerate;
};

// ---- the push-back: the pin leads, the tractor follows it like a trailer ----
const FINER = 5;                         // rows for each row of the route, whose direction changes a little at each of its rows
/** Angle of the front wheels of a tractor with this `size`, see TUG. */
const steerOf = (turnPerMetre, size) => Math.atan(turnPerMetre * size.pivot);

/** The pin of the bar while it hangs on the nose wheel: the bar turns with the wheel, so they always point the same way. */
export function pinOf(pose, out) {
  const bar = pose.heading + pose.noseWheel;
  out.u = pose.u + cos(pose.heading) * WHEELBASE + cos(bar) * TUG.bar;
  out.v = pose.v + sin(pose.heading) * WHEELBASE + sin(bar) * TUG.bar;
  out.heading = bar;
  return out;
}
/** Mean over `reach` rows to each side: a driver turns the wheels steadily, the rows of the route turn in small steps. */
const smoothed = (values, reach) => values.map((_, i) => {
  const near = values.slice(Math.max(0, i - reach), i + reach + 1);
  return near.reduce((sum, value) => sum + value, 0) / near.length;
});
function buildPush(route, after) {
  const step = route.s[1] / FINER, rows = Math.round(route.pushEnd / step);
  const heading = new Float64Array(rows + 1), rolled = new Float64Array(rows + 1), steer = new Float64Array(rows + 1);
  const pose = {}, pin = {}, before = {};
  pinOf(poseAt(route, 0, pose), before);
  heading[0] = after;                                     // coupled in line
  for (let i = 1; i <= rows; i++) {
    pinOf(poseAt(route, i * step, pose), pin);
    const du = pin.u - before.u, dv = pin.v - before.v, turn = drawn(heading[i - 1], du, dv, TUG.hitch);
    const metres = hypot(du, dv) * cos(wrap(atan2(dv, du) - heading[i - 1] - turn / 2));
    heading[i] = heading[i - 1] + turn;
    rolled[i] = rolled[i - 1] + metres;
    steer[i] = steerOf(turn / metres, TUG);
    Object.assign(before, pin);
  }
  return {step, rows, heading, rolled, steer: smoothed(steer, FINER), rolledInAll: rolled[rows]};
}

// ---- the ways on its own wheels ----
/**
 * A way as a table, for the pivot of a tractor. size: as TUG, pivot and, with a bar, hitch and barWheels. points: corners as in
 * follow(). backwards: the cab looks back. barHeading: a bar hangs on the rear hitch and points this way at the start, from its
 * other end to the pin. after: heading before this way, so that the angle runs on instead of jumping by a full turn. barRolled:
 * metres that the small wheels of the bar have rolled before.
 */
export function buildWay(size, points, {backwards = false, barHeading = null, barRolled = 0, after = 0} = {}) {
  const rows = {u: [], v: [], heading: [], steer: [], bar: [], barRolled: []}, sign = backwards ? -1 : 1;
  const behind = backwards ? Math.PI : 0, first = atan2(points[1][1] - points[0][1], points[1][0] - points[0][0]) + behind;
  const turns = Math.round((after - first) / (2 * Math.PI)) * 2 * Math.PI;
  let step = 0, bar = barHeading, metresOfBar = barRolled, pu = 0, pv = 0;
  follow(points, (u, v, direction, curve, metres) => {
    const heading = direction + behind + turns, qu = u - cos(heading) * size.hitch, qv = v - sin(heading) * size.hitch;
    if (metres) {
      step = metres;
      if (bar !== null) {
        const turn = drawn(bar, qu - pu, qv - pv, size.barWheels);
        metresOfBar += hypot(qu - pu, qv - pv) * cos(wrap(atan2(qv - pv, qu - pu) - bar - turn / 2));
        bar += turn;
      }
    }
    pu = qu;
    pv = qv;
    rows.u.push(u); rows.v.push(v); rows.heading.push(heading); rows.steer.push(steerOf(sign * curve, size));
    rows.bar.push(bar ?? 0); rows.barRolled.push(metresOfBar);
  });
  const way = {step, rows: rows.u.length - 1, metres: step * (rows.u.length - 1), sign, towing: bar !== null};
  for (const [name, values] of Object.entries(rows)) way[name] = Float64Array.from(values);
  return Object.freeze(way);
}
/** A column of a table at `metres` from its start. */
export function column(table, values, metres) {
  const at = Math.max(0, Math.min(table.rows, metres / table.step)), i = Math.min(table.rows - 1, Math.floor(at));
  return values[i] + (values[i + 1] - values[i]) * (at - i);
}
const lastOf = (way, name) => way[name][way.rows];

// Corners are [ahead of the main wheels, to the left, radius, ease]: the driver needs `ease` metres to turn the steering
// wheel, so that no wheel ever jumps. Radii and places 示意.
const EASE = 1.5, NOSE = WHEELBASE + NOSE_OVERHANG;
/** Middle of the tractor, metres ahead of the main wheels, when its pin holds the bar. */
export const COUPLED = WHEELBASE + TUG.bar + TUG.hitch;
/** The bar waits this far ahead of its place on the nose wheel: before it is pushed on, and after it was taken off. */
export const BAR_ROOM = 1.2;
/** First stop on the way to the aircraft, metres from the nose, to try the brakes: Songshan, apron safety rules 4.6.3 (5). */
export const TRIAL_ROOM = 8;
/** Metres before the pin where it stops once more; the rest is a creep. */
export const CREEP = .5;

// It waits on the far side of the nose road, along it, turns while it drives onto the road, and is in line with the aircraft
// before the middle of the road: it enters the stand at a right angle.
const ARRIVAL = [[35.2, -8.4], [35.2, 0, 4, EASE], [COUPLED, 0]];
// Turning round on the spot in three moves: back round a corner, forward round the same corner, back to the bar.
const TURN_AT = COUPLED + 6, TURN_RADIUS = 4, BESIDE = 5.2;
const TURN_BACK = [[COUPLED, 0], [TURN_AT, 0, TURN_RADIUS, EASE], [TURN_AT, BESIDE]];
const TURN_ON = [[TURN_AT, BESIDE], [TURN_AT, 0, TURN_RADIUS, EASE], [TURN_AT + BESIDE, 0]];
const TO_BAR = [[TURN_AT + BESIDE, 0], [COUPLED + BAR_ROOM, 0]];
// With the bar behind it to the side of the headset person: clear of the wing tip that will pass.
const WAIT = [39.9, 25], TOW_RADIUS = 5.5;
const TO_WAIT = [[COUPLED + BAR_ROOM, 0], [31, 0, TOW_RADIUS, EASE], [31, WAIT[1], TOW_RADIUS, EASE], WAIT];
/**
 * Back to the nose road down the middle of the stand, which is empty now: as far as possible from both neighbours. The rule of
 * Songshan, 4.6.3 (1), names the red line beside the stand instead; that one is close to an occupied neighbour. It leaves the
 * stand at a right angle to the road and turns in behind the middle of the road. stand: a row of STANDS, runway frame.
 */
const toPark = (u, v, heading, {u: middle, tugPark: park}) =>
  [[u, v], [middle, v + (middle - u) * Math.tan(heading), TOW_RADIUS, EASE], [middle, park.v, TOW_RADIUS, EASE], [park.u, park.v]];

/** Metres along a way where the front of the tractor is TRIAL_ROOM from the nose of the aircraft at `pose`. */
function trialStop(way, pose) {
  const reach = NOSE + TRIAL_ROOM + TUG.length / 2;
  for (let i = 0; i <= way.rows; i++) {
    const ahead = (way.u[i] - pose.u) * cos(pose.heading) + (way.v[i] - pose.v) * sin(pose.heading);
    if (ahead <= reach) return i * way.step;
  }
  throw Error("the tractor never comes near the aircraft");
}

/**
 * Every way of the tractor beside the aircraft that leaves `from`, a row of STANDS: push (its table follows the metres of the
 * aircraft), and arrival, turnBack, turnOn, toBar, toWait and toPark (metres of its own middle). stand, pushed: where the
 * aircraft is then; road: noseRoad of the stand. ourRoute() begins at OUR_STAND, so every other stand is refused.
 */
export function tugWays(from) {
  if (from.id !== OUR_STAND.id) throw Error("there is no route yet for the push-back from stand " + from.id);
  const {route} = ourRoute(), {noseRoad: road} = from;
  const stand = poseAt(route, 0, {}), pushed = poseAt(route, route.pushEnd, {});
  const placed = (points, pose) => points.map(([ahead, left, ...corner]) => [...pointOf(pose, ahead, -left), ...corner]);
  const ways = {route, road, stand, pushed, arrival: buildWay(TUG, placed(ARRIVAL, stand), {after: stand.heading + Math.PI})};
  ways.trialAt = trialStop(ways.arrival, stand);
  ways.push = buildPush(route, lastOf(ways.arrival, "heading"));
  let after = ways.push.heading[ways.push.rows];
  const add = (name, points, more) => {
    ways[name] = buildWay(TUG, points, {after, ...more});
    after = lastOf(ways[name], "heading");
  };
  add("turnBack", placed(TURN_BACK, pushed), {backwards: true});
  add("turnOn", placed(TURN_ON, pushed));
  add("toBar", placed(TO_BAR, pushed), {backwards: true});
  add("toWait", placed(TO_WAIT, pushed), {barHeading: pushed.heading, barRolled: BAR_ROOM});
  const {toWait} = ways;
  add("toPark", toPark(lastOf(toWait, "u"), lastOf(toWait, "v"), after, from), {barHeading: lastOf(toWait, "bar"), barRolled: lastOf(toWait, "barRolled")});
  return Object.freeze(ways);
}
