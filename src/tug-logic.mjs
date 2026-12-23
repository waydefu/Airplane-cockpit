// SPDX-License-Identifier: GPL-2.0-only
// The plan of a push-back, one for each stand: how long the tractor takes, and where it, its tow bar and the people are at every
// moment. Pure rules: everything follows from the stage of departure-logic.mjs, its seconds and the metres of the route behind
// the aircraft. No state is kept, so a saved flight and every speed of time show the same. The ways are in tug-drive-logic.mjs,
// the people in tug-crew-logic.mjs. Which kind of tractor comes is decided by tugKindOf(); so far there is the one with a bar.
//
// Order of the work with a bar: bar on the aircraft, then on the tractor; off the tractor, then off the aircraft (Bristol Airport
// BRS-OSI-GO-017; Changi, ground operations safety manual 10.3.2). After that the tractor takes the bar behind it and waits to
// the side of the headset person until the aircraft taxies (Changi 6.4.3, items 20 to 22). Then all of them go back through
// the empty stand to the nose road, from which they came: after a departure vehicles and equipment leave the stand (Songshan,
// apron safety rules 4.6.3 (11)), and between stand and road the tractor drives at a right angle (4.6.3 (1)). No road lies
// behind the stand. 示意: how the seconds of timing-logic.mjs are shared out, and that the bar stays on the tractor: the same
// rule sends it to a storage area, but no source shows where that is.
import {tugKindOf} from "./airport-logic.mjs";
import {travelled, within} from "./ground-path-logic.mjs";
import {TIMES} from "./timing-logic.mjs";
import {poseAt} from "./tow-route-logic.mjs";
import {BAR_CREW, crewBeside} from "./tug-crew-logic.mjs";
import {BAR_ROOM, CREEP, TUG, TUG_SPEEDS, column, driven, lasts, pinOf, tugWays} from "./tug-drive-logic.mjs";

const {cos, sin} = Math;

/** What happens to the bar, as [from, to] in seconds of the stage. The people of tug-crew-logic.mjs work to these times. */
export const COUPLING = Object.freeze({pushOn: [19, 25], creep: 44.5, pinIn: 53, wheelsUp: [54, 56]});
export const UNCOUPLING = Object.freeze({wheelsDown: [5, 7], pinOut: 9, pullOff: [22, 27], hooked: 43.2, clear: 75.5, wave: [75.5, 83]});
/** The tractor leaves while the aircraft, far away by then, covers these metres of its route: at most about 10 km/h. 示意 */
const LEAVES = [105, 575];               // after the end of the push-back
/** The traffic of the nose road is held from this many metres before it to this many behind it, 示意. */
const ROAD_ROOM = {before: 20, behind: 2};
/** While the tractor lets go and waits, it and its people are in front of the aircraft: up to these metres of the route, 示意. */
const AHEAD = 45;

/** The drives on tugWays() in the two stages, in order: {at: second, until, way, from, to: metres on it, top, rolledBefore}. */
export function tugDrives(ways) {
  const {work, creep} = TUG_SPEEDS, {arrival, trialAt} = ways;
  const drive = (at, way, from, to, top = work, rolledBefore = 0) => Object.freeze({at, until: at + lasts(to - from, top), way, from, to, top, rolledBefore});
  const coupling = [
    drive(12, arrival, 0, trialAt), drive(35, arrival, trialAt, arrival.metres - CREEP),
    drive(COUPLING.creep, arrival, arrival.metres - CREEP, arrival.metres, creep)
  ];
  let rolled = arrival.metres + ways.push.rolledInAll;
  const uncoupling = [[10.5, ways.turnBack], [20.9, ways.turnOn], [30.7, ways.toBar], [45.2, ways.toWait]].map(([at, way]) => {
    const row = drive(at, way, 0, way.metres, work, rolled);
    rolled += way.sign * way.metres;
    return row;
  });
  return Object.freeze({coupling, uncoupling, rolledAtWait: rolled});
}
/** The drive that is going on or was the last one. */
function driveAt(drives, seconds) {
  let i = drives.length - 1;
  while (i > 0 && seconds < drives[i].at) i--;
  return drives[i];
}

// ---- the parts ----
/** What place() of a plan writes into, with the kind of this plan; one of these can be used for every picture. */
export const newTugPlace = kind => ({
  kind,                                  // see tugKindOf()
  u: 0, v: 0, heading: 0,                // middle of the tractor; heading of its cab end
  steer: 0, rearSteer: 0,                // radians of the front and of the rear wheels, clockwise from above
  rolled: 0,                             // metres rolled forward since it stood ready; backwards counts as less
  beacon: false,
  needsRoad: false,                      // it is on the nose road or about to drive onto it: the traffic has to wait
  gate: 0, lift: 0,                      // of a cradle: 1 = shut around the nose wheels, and metres that it is raised
  // End at the axle of the nose wheels, heading towards the pin; wheels 1 = down. null: this tractor has no bar.
  bar: kind === "bar" ? {u: 0, v: 0, heading: 0, wheels: 1, rolled: 0} : null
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
function barOnNose({route}, way, off, wheels, out) {
  pinOf(poseAt(route, way, pose), pin);
  const {bar} = out;
  bar.heading = pin.heading;
  bar.u = pin.u + cos(pin.heading) * (off - TUG.bar);
  bar.v = pin.v + sin(pin.heading) * (off - TUG.bar);
  bar.wheels = wheels;
  bar.rolled = off;
}
/** The pin of the bar leads the tractor. */
function pushing(ways, way, out) {
  const {push, arrival} = ways;
  barOnNose(ways, way, 0, 0, out);
  out.heading = column(push, push.heading, way);
  out.steer = column(push, push.steer, way);
  out.rolled = arrival.metres + column(push, push.rolled, way);
  out.u = pin.u - cos(out.heading) * TUG.hitch;
  out.v = pin.v - sin(out.heading) * TUG.hitch;
}
const share = (seconds, window) => travelled(within(seconds, window));

function coupling(ways, drives, seconds, out) {
  barOnNose(ways, 0, BAR_ROOM * (1 - share(seconds, COUPLING.pushOn)), 1 - share(seconds, COUPLING.wheelsUp), out);
  const drive = driveAt(drives.coupling, seconds);
  onWay(drive.way, drive.from + driven(seconds - drive.at, drive.to - drive.from, drive.top), 0, out);
}
function uncoupling(ways, {uncoupling: drives}, seconds, out) {
  const {pushEnd} = ways.route, drive = driveAt(drives, seconds);
  if (seconds < drives[0].at) pushing(ways, pushEnd, out);
  // Taken off the aircraft, it lies where the tractor comes to fetch it.
  if (!drive.way.towing || seconds < drive.at)
    barOnNose(ways, pushEnd, BAR_ROOM * share(seconds, UNCOUPLING.pullOff), share(seconds, UNCOUPLING.wheelsDown), out);
  if (seconds >= drives[0].at) onWay(drive.way, driven(seconds - drive.at, drive.to, drive.top), drive.rolledBefore, out);
}
/**
 * Waits until the aircraft has left, then goes back to the nose road. The metres of the aircraft lead it: they are all that a
 * saved flight keeps.
 */
function leaving({toPark, route}, drives, way, out) {
  const done = within(way - route.pushEnd, LEAVES);
  onWay(toPark, toPark.metres * travelled(done), drives.rolledAtWait, out);
  out.beacon = done < 1;
}
/** It crosses the nose road to the aircraft and stands on it while it connects; on the way back it crosses it again. */
function onNoseRoad({route, road: [north, south]}, way, out) {
  const {before, behind} = ROAD_ROOM, end = out.v + TUG.length / 2; // while pushing its rear, on the way back its front
  return way > route.pushEnd ? end > north - before && out.bar.v < south + behind : end > north - behind;
}

const BEFORE = ["parked", "clearing", "askPushback"];
/** The plan with a tow bar, see tugPlan(). */
function barPlan(stand) {
  const ways = tugWays(stand), drives = tugDrives(ways);
  return Object.freeze({
    kind: "bar", ahead: AHEAD, brakeUntil: COUPLING.creep,
    seconds: Object.freeze({coupling: TIMES.towArrive.value + TIMES.towPrepare.value, uncoupling: TIMES.towDisconnect.value}),
    place(stage, seconds, way, out) {
      const waits = BEFORE.includes(stage);
      out.beacon = !waits;
      if (waits) coupling(ways, drives, 0, out);
      else if (stage === "coupling") coupling(ways, drives, seconds, out);
      else if (stage === "pushback" || stage === "pushed") pushing(ways, way, out);
      else if (stage === "uncoupling") uncoupling(ways, drives, seconds, out);
      else leaving(ways, drives, way, out);
      out.rearSteer = -out.steer;
      out.needsRoad = !waits && onNoseRoad(ways, way, out);
      return out;
    },
    placeCrew: crewBeside(ways.route, BAR_CREW)
  });
}

const PLANS = {bar: barPlan}, built = new Map(); // always the same for a stand, so it is no part of the state
/**
 * The plan for a row of STANDS, the same shape for every kind of tractor:
 * - kind: see tugKindOf(); seconds: {coupling, uncoupling}, how long these stages last
 * - brakeUntil: second of "coupling" at which the tractor stands just before the aircraft; it connects only to one with its parking
 *   brake set. Tractor and people stand still at this second, so that it may last any time
 * - ahead: metres of the route before the aircraft that tractor and people use in "uncoupling" and "afterStart"
 * - place(stage, seconds, way, out): places the tractor. stage, seconds: of s.departure; way: s.motion.way; out: newTugPlace(kind)
 * - placeCrew(who, stage, seconds, way, groundSpeed, out): places one person, see crewBeside() in tug-crew-logic.mjs
 * Built once, which takes some hundredths of a second: ask for it while loading. The two functions make no list or object.
 */
export function tugPlan(stand) {
  if (!built.has(stand)) {
    const kind = tugKindOf(stand);
    if (!PLANS[kind]) throw Error("there are no rules yet for a tractor of the kind " + kind);
    built.set(stand, PLANS[kind](stand));
  }
  return built.get(stand);
}
