// SPDX-License-Identifier: GPL-2.0-only
// The way of our aircraft from stand 88 to runway 10 as one table over distance: pushed back by the tractor, then on its own
// engines. Pure rules.
// Built once (some hundredths of a second) and never saved: the same airport table always gives the same route.
//
// Backwards the main wheels are led along the line. Forwards the nose wheel follows the painted line and the main wheels
// trail behind it, which is worked out step by step (a tractrix). Nothing slips sideways: the limits below keep every turn
// so slow that this is exact enough.
import {HOLDING_POSITION, OUR_STAND, POINTS} from "./airport-logic.mjs";
import {NOSE_OVERHANG, WHEELBASE, noseWheelOf, parkedAt} from "./aircraft-size-logic.mjs";
import {IDLE_THRUST} from "./engine-power-logic.mjs";

const RAD = Math.PI / 180;
export const ROW_METRES = .5;
const FINE = 10;                         // steps of the calculation in each row of the table

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// A corner is [u, v, radius, ease]: over `ease` metres the turn grows and fades, so that the nose wheel is never thrown over.
/**
 * Push-back onto N1, tail to the east, until the aircraft stands along the centre line and faces CC.
 * The AIP advises to push to about 45 degrees for aircraft that then taxi off by themselves. Ours is pushed farther, 示意:
 * from 45 degrees its nose would first swing about 9 m off the line of N1 towards stands 89 and 90.
 */
const PUSH_END = 1455;                   // 示意
const onN1 = u => {
  const a = POINTS["N1/CC"], b = POINTS.N1;
  return a.v + (b.v - a.v) * (u - a.u) / (b.u - a.u);
};
const PUSH = [[OUR_STAND.u, onN1(OUR_STAND.u), 27, 8], [PUSH_END, onN1(PUSH_END)]];
/** The line for the nose wheel. The radii follow the lines drawn on the aerodrome chart. */
const at = (id, radius) => [POINTS[id].u, POINTS[id].v, radius, 0];
const TAXI = [
  at("N1/CC", 40), at("N2/CC", 150), at("W/CC", 45), at("W bend", 95), at("W jog east", 150), at("W jog west", 150),
  at("W parallel", 230), at("W corner", 40), [POINTS["W corner"].u, 0, 30, 0],
  [130, 0]                               // 示意: straight for long enough that the aircraft is in line with the runway
];

/** Where the runway-holding marking crosses the line, less the nose and a little room: here the nose wheel stops. */
const HOLD_ROOM = 3;                     // metres between the nose tip and the marking, 示意

/** The way through a corner that starts at the origin along +x: [[curvature from, to, metres], …] and how much it cuts off. */
function corner(turn, radius, ease) {
  const sign = Math.sign(turn), k = sign / radius, round = Math.abs(turn) * radius - ease;
  if (round < 0) throw Error("the ease of a corner is too long");
  const parts = ease ? [[0, k, ease], [k, k, round], [k, 0, ease]] : [[k, k, round]];
  let x = 0, y = 0, direction = 0;
  for (const [from, to, length] of parts) {
    const n = Math.ceil(length / .01), step = length / n;
    for (let i = 0; i < n; i++) {
      const curve = from + (to - from) * (i + .5) / n, middle = direction + curve * step / 2;
      x += Math.cos(middle) * step;
      y += Math.sin(middle) * step;
      direction += curve * step;
    }
  }
  return {parts, cut: x - y / Math.tan(turn)};
}

/** Turns a line with corners into pieces of steady or evenly changing curvature. */
function pieces(points) {
  const out = [];
  let spent = 0;                         // metres of the current leg that the last corner used
  for (let i = 1; i < points.length; i++) {
    const [u0, v0] = points[i - 1], [u1, v1, radius, ease = 0] = points[i], next = points[i + 1];
    const direction = Math.atan2(v1 - v0, u1 - u0), length = Math.hypot(u1 - u0, v1 - v0);
    if (!next) {
      out.push([0, 0, length - spent]);
      break;
    }
    const turn = wrap(Math.atan2(next[1] - v1, next[0] - u1) - direction), bend = corner(turn, radius, ease);
    if (length - spent - bend.cut < 0) throw Error("corner " + i + " does not fit");
    out.push([0, 0, length - spent - bend.cut], ...bend.parts);
    spent = bend.cut;
  }
  return out;
}

/**
 * Follows a line with corners from its first point [u, v] and calls visit(u, v, direction, curvature, metres of a fine step):
 * every ROW_METRES / FINE or a little less, first with 0 metres. The ways of the tractor are made with it too.
 */
export function follow(points, visit) {
  const list = pieces(points), total = list.reduce((sum, piece) => sum + piece[2], 0);
  const rows = Math.ceil(total / ROW_METRES), step = total / rows / FINE;
  let [u, v] = points[0], index = 0, before = 0, turned = Math.atan2(points[1][1] - v, points[1][0] - u), curve = 0;
  // Direction at distance s, exact also where two pieces meet inside a step.
  const directionAt = s => {
    while (index < list.length - 1 && s > before + list[index][2]) {
      const [from, to, length] = list[index++];
      before += length;
      turned += (from + to) / 2 * length;
    }
    const [from, to, length] = list[index], d = s - before, slope = length ? (to - from) / length : 0;
    curve = from + slope * d;
    return turned + from * d + slope * d * d / 2;
  };
  visit(u, v, directionAt(0), curve, 0);
  for (let i = 0; i < rows * FINE; i++) {
    const middle = directionAt((i + .5) * step);
    u += Math.cos(middle) * step;
    v += Math.sin(middle) * step;
    visit(u, v, directionAt((i + 1) * step), curve, step);
  }
}

/** Columns of the table; distance grows along the whole way, also while the aircraft goes backwards. */
export function buildRoute() {
  const rows = {s: [], u: [], v: [], heading: [], noseWheel: []};
  let s = 0;
  const put = (u, v, heading, noseWheel) => {
    rows.s.push(s); rows.u.push(u); rows.v.push(v); rows.heading.push(heading); rows.noseWheel.push(noseWheel);
  };
  const stand = parkedAt(OUR_STAND);
  let n = 0, heading = 0;
  follow([[stand.u, stand.v], ...PUSH], (u, v, direction, curve, step) => {
    s += step;
    heading = direction + Math.PI;       // the tail leads
    if (n++ % FINE === 0) put(u, v, heading, -Math.atan(WHEELBASE * curve));
  });
  const pushEnd = s, last = rows.u.length - 1;
  const nose = noseWheelOf({u: rows.u[last], v: rows.v[last], heading});
  n = 0;
  follow([nose, ...TAXI], (u, v, direction, curve, step) => {
    // Half a step with the old and half with the new direction of the nose wheel.
    s += step;
    heading += Math.sin(wrap(direction - curve * step / 2 - heading)) / WHEELBASE * step;
    if (n && n % FINE === 0) put(u - Math.cos(heading) * WHEELBASE, v - Math.sin(heading) * WHEELBASE, heading, wrap(direction - heading));
    n++;
  });
  const route = {count: rows.s.length};
  for (const [name, values] of Object.entries(rows)) route[name] = Float64Array.from(values);
  return Object.assign(route, {pushEnd, hold: holdAt(route, pushEnd), end: route.s[route.count - 1]});
}

/** Metres that are left in front of the runway-holding marking of W, measured at right angles to it; negative beyond it. */
export function leftToHolding(u, v) {
  const {from: [u0, v0], to: [u1, v1]} = HOLDING_POSITION;
  return ((u - u0) * (v1 - v0) - (v - v0) * (u1 - u0)) / Math.hypot(u1 - u0, v1 - v0);
}
function holdAt(route, pushEnd) {
  for (let i = 0; i < route.count; i++) {
    if (route.s[i] <= pushEnd) continue;
    const [u, v] = noseWheelOf({u: route.u[i], v: route.v[i], heading: route.heading[i]});
    if (leftToHolding(u, v) <= NOSE_OVERHANG + HOLD_ROOM && v < Math.max(HOLDING_POSITION.from[1], HOLDING_POSITION.to[1]) && u < 400) return route.s[i];
  }
  throw Error("the route does not reach the holding position");
}

/** Row of the table before distance s. */
function rowAt(route, s) {
  let low = 0, high = route.count - 2;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (route.s[middle] <= s) low = middle;
    else high = middle - 1;
  }
  return low;
}
const COLUMNS = ["u", "v", "heading", "noseWheel"];
/** Writes u, v, heading and noseWheel at distance s into `out`. The heading runs on beyond a full turn, it never jumps. */
export function poseAt(route, s, out) {
  const i = rowAt(route, s), f = Math.max(0, Math.min(1, (s - route.s[i]) / (route.s[i + 1] - route.s[i])));
  for (const name of COLUMNS) out[name] = route[name][i] + (route[name][i + 1] - route[name][i]) * f;
  return out;
}

// Speeds in m/s, accelerations in m/s². 示意: FAA AC 00-65 says that towing should not be faster than the team members can
// walk; for taxiing no published figure was read. 8 m/s are about 16 kt, 4 m/s about 8 kt.
// In the turn of the push-back the outer wing tip and the tow bar move faster than the main wheels: at .9 m/s the person beside
// that wing tip walks 1.54 m/s and the bar stays below 5 km/h, the limit of Songshan for towing on an apron (apron safety
// rules, 4.5.5) and of Changi for a push-back (ground operations safety manual, 10.2.1 l).
export const TOW_SPEEDS = Object.freeze({push: 1.2, turn: .9, accelerate: .25, brake: .3});
/** rad of the nose wheel, about 4 degrees: from here on the aircraft is turning, 示意. */
export const TURNING = .07;
/** sideways: the most that people feel in a turn. */
export const TAXI_SPEEDS = Object.freeze({straight: 8, turn: 4, accelerate: .3, brake: .4, sideways: .4});
const TURN_CURVE = 1 / 250;              // per metre: wider bends are taken like a straight, 示意

/** Radians per metre of the nose wheel. */
const curveAt = (route, i) => Math.abs(Math.sin(route.noseWheel[i])) / WHEELBASE;
/** The highest speed at each row: slow while pushing and in turns, and always able to brake for the next slower row. */
export function speedLimits(route) {
  const {straight, turn, sideways} = TAXI_SPEEDS, limit = new Float64Array(route.count);
  for (let i = 0; i < route.count; i++) {
    const curve = curveAt(route, i);
    limit[i] = route.s[i] <= route.pushEnd ? Math.abs(route.noseWheel[i]) > TURNING ? TOW_SPEEDS.turn : TOW_SPEEDS.push
      : Math.min(curve > TURN_CURVE ? turn : straight, Math.sqrt(sideways / Math.max(curve, 1e-6)));
  }
  for (let i = route.count - 2; i >= 0; i--)
    limit[i] = Math.min(limit[i], Math.sqrt(limit[i + 1] ** 2 + 2 * brakeAt(route, route.s[i]) * (route.s[i + 1] - route.s[i])));
  return limit;
}
/** How hard it brakes at distance s: the tractor more gently than the aircraft. */
const brakeAt = (route, s) => (s < route.pushEnd ? TOW_SPEEDS : TAXI_SPEEDS).brake;

/** The highest speed at distance s: between two rows it falls as smoothly as the brakes work. */
export function speedLimitAt(route, limits, s) {
  const i = rowAt(route, s), left = Math.max(0, route.s[i + 1] - s);
  return Math.min(Math.max(limits[i], limits[i + 1]), Math.sqrt(limits[i + 1] ** 2 + 2 * brakeAt(route, s) * left));
}

let built = null;                        // always the same, so it is no part of the state
/** The one route of our aircraft with its speeds: {route, limits}. */
export function ourRoute() {
  if (!built) {
    const route = buildRoute();
    built = Object.freeze({route, limits: speedLimits(route)});
  }
  return built;
}

/** The largest angle of the nose wheel, in rad without a sign, on the rows from distance `from` to `to`. */
export function largestTurn(route, from, to) {
  let most = 0;
  for (let i = rowAt(route, Math.max(0, from)); i < route.count && route.s[i] <= to; i++) most = Math.max(most, Math.abs(route.noseWheel[i]));
  return most;
}
/** How far it gets in `seconds` from distance s at `speed`, at most to `goal`, if nothing stops it. */
export function reachIn(route, limits, s, speed, goal, seconds) {
  const {accelerate} = TAXI_SPEEDS;
  for (let i = rowAt(route, s), left = seconds; i < route.count - 1 && s < goal; i++) {
    const metres = route.s[i + 1] - s, next = Math.min(Math.max(limits[i + 1], .1), Math.sqrt(speed * speed + 2 * accelerate * metres));
    const needed = 2 * metres / (speed + next);
    if (needed >= left) return Math.min(goal, s + metres * left / needed);
    left -= needed;
    s = route.s[i + 1];
    speed = next;
  }
  return Math.min(goal, s);
}

// Pull at the tow bar. Airbus, Aircraft Characteristics 5-8-0: resistance 4 percent of the weight to get going, and a shear
// pin that breaks at 9425 daN. The idling engines push with IDLE_THRUST of engine-power-logic.mjs, from the same page.
export const SHEAR_PIN = 94250;          // N
const RESISTANCE = .04, GRAVITY = 9.80665;
/** Greatest force at the tow bar in N, while speeding up in the direction of the push or pull. Idling engines help or work against it. */
export const drawbarPull = (mass, enginesRunning, backwards) =>
  mass * (GRAVITY * RESISTANCE + TOW_SPEEDS.accelerate) + (backwards ? 1 : -1) * enginesRunning * IDLE_THRUST;
