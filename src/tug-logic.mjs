// SPDX-License-Identifier: GPL-2.0-only
// Where the tractor and its tow bar are at every moment of the departure. Pure rules: everything follows from the stage of
// departure-logic.mjs, its seconds and the metres of the route behind the aircraft. Nothing is kept, so a saved flight and every
// speed of time show the same. The ways are in tug-drive-logic.mjs, the people around it in tug-crew-logic.mjs.
//
// Order of the work: bar on the aircraft, then on the tractor; off the tractor, then off the aircraft (Bristol Airport
// BRS-OSI-GO-017; Changi, ground operations safety manual 10.3.2). After that the tractor takes the bar behind it and waits to
// the side of the headset person until the aircraft taxies (Changi 6.4.3, items 20 to 22). Then it leaves the apron at a right
// angle (Songshan, apron safety rules 4.6.3 (1)). 示意: how the seconds of timing-logic.mjs are shared out.
import {travelled, within} from "./ground-path-logic.mjs";
import {poseAt} from "./tow-route-logic.mjs";
import {BAR_ROOM, CREEP, SERVICE_ROAD, TUG, column, pinOf, tugWays} from "./tug-drive-logic.mjs";

const {cos, sin} = Math;
/** m/s and m/s². work: 5 km/h, the limit at both airports for towing on an apron, see TOW_SPEEDS; the others 示意. */
export const TUG_SPEEDS = Object.freeze({work: 5 / 3.6, creep: .2, accelerate: .5});

/** What happens to the bar, as [from, to] in seconds of the stage. The people of tug-crew-logic.mjs work to these times. */
export const COUPLING = Object.freeze({pushOn: [19, 25], pinIn: 53, wheelsUp: [54, 56]});
export const UNCOUPLING = Object.freeze({wheelsDown: [5, 7], pinOut: 9, pullOff: [22, 27], hooked: 43.2, clear: 75.5, wave: [75.5, 83]});
/** The tractor leaves while the aircraft, far away by then, covers these metres of its route: at most about 9 km/h. 示意 */
const LEAVES = [105, 260];               // after the end of the push-back

// ---- drives: each speeds up, keeps its speed and slows down to a stop ----
/** Metres after `seconds` of a drive that is `metres` long; it never gets faster than `top`. */
function driven(seconds, metres, top) {
  const {accelerate} = TUG_SPEEDS, peak = Math.min(top, Math.sqrt(metres * accelerate)), ramp = peak / accelerate;
  const total = metres / peak + ramp, t = Math.max(0, Math.min(total, seconds));
  if (t < ramp) return accelerate * t * t / 2;
  return t > total - ramp ? metres - accelerate * (total - t) ** 2 / 2 : peak * (t - ramp / 2);
}
const lasts = (metres, top) => {
  const peak = Math.min(top, Math.sqrt(metres * TUG_SPEEDS.accelerate));
  return metres / peak + peak / TUG_SPEEDS.accelerate;
};

let plan = null;                         // built once, as the ways are
/** The drives of the two stages in order: {at: second, until, way, from, to: metres on it, top, rolledBefore}. */
export function tugDrives() {
  if (plan) return plan;
  const ways = tugWays(), {work, creep} = TUG_SPEEDS, {arrival, trialAt} = ways;
  const drive = (at, way, from, to, top = work, rolledBefore = 0) => Object.freeze({at, until: at + lasts(to - from, top), way, from, to, top, rolledBefore});
  const coupling = [
    drive(12, arrival, 0, trialAt), drive(35, arrival, trialAt, arrival.metres - CREEP),
    drive(44.5, arrival, arrival.metres - CREEP, arrival.metres, creep)
  ];
  let rolled = arrival.metres + ways.push.rolledInAll;
  const uncoupling = [[10.5, ways.turnBack], [20.9, ways.turnOn], [30.7, ways.toBar], [45.2, ways.toWait]].map(([at, way]) => {
    const row = drive(at, way, 0, way.metres, work, rolled);
    rolled += way.sign * way.metres;
    return row;
  });
  plan = Object.freeze({coupling, uncoupling, rolledAtWait: rolled});
  return plan;
}
/** The drive that is going on or was the last one. */
function driveAt(drives, seconds) {
  let i = drives.length - 1;
  while (i > 0 && seconds < drives[i].at) i--;
  return drives[i];
}

// ---- the parts ----
/** What placeTug writes into; one of these can be used for every picture. */
export const newTugPlace = () => ({
  u: 0, v: 0, heading: 0,                // middle of the tractor; heading of its cab end
  steer: 0,                              // radians of the front wheels, clockwise from above; the rear wheels turn the other way
  rolled: 0,                             // metres rolled forward since it stood ready; backwards counts as less
  beacon: false,
  needsRoad: false,                      // it is about to cross the service road, or on it: the traffic has to wait
  bar: {u: 0, v: 0, heading: 0, wheels: 1, rolled: 0} // end at the axle of the nose wheels, heading towards the pin; wheels 1 = down
});

function onWay(way, metres, rolledBefore, out) {
  out.u = column(way, way.u, metres);
  out.v = column(way, way.v, metres);
  out.heading = column(way, way.heading, metres);
  out.steer = column(way, way.steer, metres);
  out.rolled = rolledBefore + way.sign * metres;
  if (!way.towing) return;
  // The bar hangs on the rear hitch.
  const {bar} = out;
  bar.heading = column(way, way.bar, metres);
  bar.rolled = column(way, way.barRolled, metres);
  bar.wheels = 1;
  bar.u = out.u - cos(out.heading) * TUG.hitch - cos(bar.heading) * TUG.bar;
  bar.v = out.v - sin(out.heading) * TUG.hitch - sin(bar.heading) * TUG.bar;
}
const pose = {}, pin = {};
/** The bar on the nose wheel of an aircraft that has been pushed `way` metres, or `off` metres ahead of it. */
function barOnNose(way, off, wheels, out) {
  pinOf(poseAt(tugWays().route, way, pose), pin);
  const {bar} = out;
  bar.heading = pin.heading;
  bar.u = pin.u + cos(pin.heading) * (off - TUG.bar);
  bar.v = pin.v + sin(pin.heading) * (off - TUG.bar);
  bar.wheels = wheels;
  bar.rolled = off;
}
/** The pin of the bar leads the tractor. */
function pushing(way, out) {
  const {push, arrival} = tugWays();
  barOnNose(way, 0, 0, out);
  out.heading = column(push, push.heading, way);
  out.steer = column(push, push.steer, way);
  out.rolled = arrival.metres + column(push, push.rolled, way);
  out.u = pin.u - cos(out.heading) * TUG.hitch;
  out.v = pin.v - sin(out.heading) * TUG.hitch;
}
const share = (seconds, window) => travelled(within(seconds, window));

function coupling(seconds, out) {
  barOnNose(0, BAR_ROOM * (1 - share(seconds, COUPLING.pushOn)), 1 - share(seconds, COUPLING.wheelsUp), out);
  const drive = driveAt(tugDrives().coupling, seconds);
  onWay(drive.way, drive.from + driven(seconds - drive.at, drive.to - drive.from, drive.top), 0, out);
}
function uncoupling(seconds, out) {
  const drives = tugDrives().uncoupling, drive = driveAt(drives, seconds);
  if (seconds < drives[0].at) pushing(tugWays().route.pushEnd, out);
  // Taken off the aircraft, it lies where the tractor comes to fetch it.
  if (!drive.way.towing || seconds < drive.at)
    barOnNose(tugWays().route.pushEnd, BAR_ROOM * share(seconds, UNCOUPLING.pullOff), share(seconds, UNCOUPLING.wheelsDown), out);
  if (seconds >= drives[0].at) onWay(drive.way, driven(seconds - drive.at, drive.to, drive.top), drive.rolledBefore, out);
}
/** Waits until the aircraft has left, then crosses the road. The metres of the aircraft lead it: they are all that a saved flight keeps. */
function leaving(way, out) {
  const {toPark, route} = tugWays(), done = within(way - route.pushEnd, LEAVES);
  onWay(toPark, toPark.metres * travelled(done), tugDrives().rolledAtWait, out);
  out.beacon = done < 1;
  out.needsRoad = done > 0 && out.bar.v < SERVICE_ROAD[1];
}

const BEFORE = ["parked", "clearing", "askPushback"];
/** Places tractor and bar. stage, seconds: of s.departure; way: s.motion.way; out: see newTugPlace(). Makes no list or object. */
export function placeTug(stage, seconds, way, out) {
  const waits = BEFORE.includes(stage);
  out.beacon = !waits;
  out.needsRoad = false;
  if (waits) coupling(0, out);
  else if (stage === "coupling") coupling(seconds, out);
  else if (stage === "pushback" || stage === "pushed") pushing(way, out);
  else if (stage === "uncoupling") uncoupling(seconds, out);
  else leaving(way, out);
  return out;
}
