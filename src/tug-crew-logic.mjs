// SPDX-License-Identifier: GPL-2.0-only
// Where the people of the push-back stand and walk: the headset person and a watcher at each wing tip. Pure rules, from the
// stage, its seconds and the metres of the route, as in tug-logic.mjs, whose times they work to. What their bodies do is left to
// the module that draws them.
//
// Nobody is between the nose wheel and a tractor that moves, nobody steps over the bar (FAA AC 00-65; Bristol Airport
// BRS-OSI-GO-017). There is one watcher at each wing tip, and the pin is shown on the side of the captain. Places are 示意.
import {OUTLINE, WHEELBASE, pointOf} from "./aircraft-size-logic.mjs";
import {makePath, travelled, within} from "./ground-path-logic.mjs";
import {TAXI_SPEEDS, poseAt} from "./tow-route-logic.mjs";
import {wrap} from "./tug-drive-logic.mjs";

const RAD = Math.PI / 180, {cos, sin} = Math;
const TURN_SECONDS = .8;                 // to turn round when somebody sets out and when he has arrived
/** Metres from the centre line of the aircraft to people when it begins to taxi. */
export const CLEAR_OF_TAXI = 25;

// Places beside the aircraft: [metres ahead of the main wheels, metres to the left]. Facing: degrees, 0 = as the aircraft, 90 = to
// its right, 180 = to its tail.
const TIP = OUTLINE.reduce((most, point) => point[1] > most[1] ? point : most);
const TIP_AHEAD = TIP[0] - 1, OUTSIDE = TIP[1] + 1; // beside the middle of the sharklet, one metre outside
const AT_NOSE = [WHEELBASE, 4], AT_LEG = [13.6, 1.2], WAVES = [23.7, 15], SAFE = CLEAR_OF_TAXI + .3;
const LEFT_TIP = [TIP_AHEAD, OUTSIDE], RIGHT_TIP = [TIP_AHEAD, -OUTSIDE];
/** Beside the parked aircraft, 1.4 m before the nose road: here the people wait afterwards, and nobody has to cross it. */
const AT_ROAD = {headset: [21.6, 13], leftWatcher: [21.6, 15], rightWatcher: [21.6, -11]};
/**
 * The left watcher is the marshaller, who stands on the far side of the nose road before (ground-crew-logic.mjs): he begins 3 m
 * beyond it, out of the way of the tractor, and crosses it only while needsRoad holds the traffic and the tractor stands.
 */
const BEYOND_ROAD = [34, 5.5];

/** A walk from one place through others: seconds from and to, the places, and which way the person looks afterwards. */
function walk(from, to, places, facing) {
  const points = places.map(([ahead, left]) => [ahead, -left]);
  const direction = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const headings = points.map((point, i) => {
    const into = i ? direction(points[i - 1], point) : direction(point, points[1]);
    const out = i < points.length - 1 ? direction(point, points[i + 1]) : into;
    return (into + wrap(out - into) / 2) / RAD;
  });
  return Object.freeze({window: [from, to], path: makePath(points.map((point, i) => [...point, headings[i]])), facing: facing * RAD});
}
/** All that one person does in a stage: where he is and looks at first, then [from, to, facing afterwards, ...places]. */
function duty(place, facing, ...walks) {
  let last = place;
  return Object.freeze({
    place, facing: facing * RAD,
    walks: walks.map(([from, to, after, ...places]) => {
      const row = walk(from, to, [last, ...places], after);
      last = places.at(-1);
      return row;
    })
  });
}
/** Stays where the last walk of another duty ended. */
function stays(row) {
  if (!row.walks.length) return row;
  const {path, facing} = row.walks.at(-1), [ahead, right] = path.at(path.total, [0, 0, 0]);
  return duty([ahead, -right], facing / RAD);
}
const everybody = (duties, change) => Object.fromEntries(Object.entries(duties).map(([who, row]) => [who, change(row)]));
/** Waits where the first walk of a duty will begin. */
const waits = row => Object.freeze({...row, walks: []});

const COUPLING_DUTIES = {
  headset: duty([14.1, 6.5], 180,
    [0, 5, 90, AT_LEG],                  // the pin that lets the nose wheel turn freely
    [12, 18, 180, [19.9, .9]],           // to the bar
    [19, 25, 180, [18.7, .9]],           // pushes it onto the nose wheel
    [26, 31, 90, AT_LEG],                // locks it
    [32.2, 34.6, 0, [14.8, 3.6]],        // out of the way, the tractor comes
    [48, 52, 90, [17.7, 1.2]],           // drops the pin and lifts the small wheels
    [57, 62.5, 180, AT_NOSE]),
  leftWatcher: duty(BEYOND_ROAD, 180, [91, 131, 180, LEFT_TIP]),
  rightWatcher: duty(AT_ROAD.rightWatcher, 180, [95, 131, 180, RIGHT_TIP])
};
// The seconds of the stages before the coupling do not count: nobody begins before the stand is clear and the tower has answered.
const READY_DUTIES = everybody(COUPLING_DUTIES, waits);
const PUSH_DUTIES = {headset: duty(AT_NOSE, 180), leftWatcher: duty(LEFT_TIP, 180), rightWatcher: duty(RIGHT_TIP, 180)};
const UNCOUPLING_DUTIES = {
  headset: duty(AT_NOSE, 180,
    [.7, 3.7, 90, AT_LEG],               // chock before the nose wheel
    [5, 8.4, 90, [17.4, 1.2]],           // small wheels down on the way, then the pin of the tractor
    [9, 11.4, 0, [15.5, 3]],             // the tractor leaves
    [12, 14.4, 90, AT_LEG],              // unlocks the bar
    [17, 20.8, 0, [17.9, .9]],
    [22, 27, 0, [19.1, .9]],             // pulls it off the aircraft
    [27.6, 30.2, 0, [17.5, 3]],          // the tractor comes back for it
    [41, 43.2, 90, [19.2, 1.2]],         // pin in
    [43.5, 45.6, 0, [17.4, 2.6]],
    [46.4, 50, 90, AT_LEG],              // steering pin out, headset and chock away
    [55, 70.5, 120, WAVES]),             // shows the pin to the captain
  leftWatcher: duty(LEFT_TIP, 180, [10, 17, 90, [TIP_AHEAD, SAFE]]),
  // Round the front, far ahead of the tractor: the other side is where aircraft move.
  rightWatcher: duty(RIGHT_TIP, 180, [0, 82, 90, [30, -17], [50, -7], [60, 9], [63, SAFE]])
};
const WAITING_DUTIES = everybody(UNCOUPLING_DUTIES, stays);
// The crew in the cockpit has seen the pin and asks for the taxi clearance: now the last one goes too.
const CLEARING_DUTIES = {...WAITING_DUTIES, headset: duty(WAVES, 120, [0, 9.2, 90, [WAVES[0], SAFE]])};
/**
 * Back to the nose road through the stand, which is empty now: beside the way of the tractor and between the cones. [from, to,
 * facing afterwards, ...places], here all of it beside the aircraft as it stood there. Only the metres of the taxiing are known
 * by then, so these are the seconds of an aircraft that is always as fast as it may be on a straight: nobody is ever faster.
 */
const WALKS_HOME = {
  headset: [6, 86, 180, [-24, 13], AT_ROAD.headset],
  leftWatcher: [16, 122, 180, [-24, 14.5], AT_ROAD.leftWatcher],
  rightWatcher: [6, 76, 180, [-24, -11], AT_ROAD.rightWatcher]
};
/** Duties by stage beside a tractor with a tow bar, and walksHome for all the stages after them. */
export const BAR_CREW = Object.freeze({
  parked: READY_DUTIES, clearing: READY_DUTIES, askPushback: READY_DUTIES, coupling: COUPLING_DUTIES,
  pushback: PUSH_DUTIES, pushed: PUSH_DUTIES, uncoupling: UNCOUPLING_DUTIES, afterStart: WAITING_DUTIES, askTaxi: CLEARING_DUTIES,
  walksHome: WALKS_HOME
});
/** The people that placeCrew() of a plan knows. */
export const TUG_CREW = Object.freeze(Object.keys(COUPLING_DUTIES));
/**
 * What placeCrew() writes into. walked: metres in this stage, for the steps; in the push-back those of the aircraft. walking:
 * whether the person walks now.
 */
export const newPersonPlace = () => ({u: 0, v: 0, heading: 0, walked: 0, walking: false});

const spot = [0, 0, 0], pose = {};
function turned(from, to, seconds) {
  const t = Math.max(0, Math.min(1, seconds / TURN_SECONDS));
  return from + wrap(to - from) * t * t * (3 - 2 * t);
}
/** Beside the aircraft: metres ahead and to the right into `spot`; what the person does into `out`. */
function onDuty({place, facing, walks}, seconds, out) {
  spot[0] = place[0];
  spot[1] = -place[1];
  out.heading = facing;
  out.walked = 0;
  out.walking = false;
  for (const {window, path, facing: next} of walks) {
    if (seconds <= window[0]) break;
    const metres = path.total * travelled(within(seconds, window)), looked = out.heading, before = out.walked;
    path.at(metres, spot);
    out.walked = before + metres;
    out.walking = seconds < window[1];
    out.heading = turned(turned(looked, spot[2] * RAD, seconds - window[0]), next, seconds - window[1]);
  }
}
/** A duty that begins where another one was done, beside the aircraft at `from`, but is told beside the aircraft at `to`. */
function movedOn({place: [ahead, left], facing}, from, to, walkHome) {
  const [u, v] = pointOf(from, ahead, -left), c = cos(to.heading), s = sin(to.heading), du = u - to.u, dv = v - to.v;
  return duty([c * du + s * dv, s * du - c * dv], (facing + from.heading - to.heading) / RAD, walkHome);
}
/**
 * placeCrew() of a plan of tug-logic.mjs, for a route and the duties beside its kind of tractor. It places one person of
 * TUG_CREW. stage, seconds: of s.departure; way, groundSpeed: of s.motion; out: see newPersonPlace(). While the aircraft moves
 * everybody walks by its metres and stands when it stands. What is returned makes no list or object.
 */
export function crewBeside(route, duties) {
  const {pushEnd} = route, stand = poseAt(route, 0, {}), pushed = poseAt(route, pushEnd, {});
  const home = Object.fromEntries(TUG_CREW.map(who => [who, movedOn(stays(duties.askTaxi[who]), pushed, stand, duties.walksHome[who])]));
  return (who, stage, seconds, way, groundSpeed, out) => {
    const beside = duties[stage];                         // undefined: the aircraft taxies or has gone, without them
    if (beside) onDuty(beside[who], seconds, out);
    else onDuty(home[who], (way - pushEnd) / TAXI_SPEEDS.straight, out);
    const {u, v, heading} = beside ? poseAt(route, way, pose) : stand;
    const ahead = spot[0], right = spot[1], c = cos(heading), s = sin(heading);
    out.u = u + c * ahead - s * right;
    out.v = v + s * ahead + c * right;
    out.heading += heading;
    if (stage === "pushback" || stage === "pushed") out.walked = way;
    if (stage === "pushback") out.walking = groundSpeed > 0;
    else if (!beside) out.walking &&= groundSpeed > 0;
    return out;
  };
}
