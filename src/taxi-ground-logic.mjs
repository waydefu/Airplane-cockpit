// SPDX-License-Identifier: GPL-2.0-only
// What our aircraft can roll on and what it must not touch while it leaves the painted line: the pavement under each wheel,
// everything solid beside it, and the two runway-holding markings. Pure rules in the runway frame of airport-logic.mjs, metres.
//
// The pavement is the one that is drawn, pavement-logic.mjs. Solid is what is drawn as well, as lines with a radius. The way of
// the vehicles counts as solid, 示意: they keep to it, so nobody has to look out for the other.
import {NOSE_OVERHANG, OUTER_WHEEL, OUTLINE, WHEELBASE, parkedAt, pointOf} from "./aircraft-size-logic.mjs";
import {OBSTACLES, OUR_STAND, RUNWAY, STANDS} from "./airport-logic.mjs";
import {layoutPavement} from "./pavement-logic.mjs";
import {leftToHolding} from "./tow-route-logic.mjs";
import {VEHICLES, WAY} from "./traffic-logic.mjs";
import {TUG_CREW, newPersonPlace} from "./tug-crew-logic.mjs";
import {newTugPlace, tugPlan} from "./tug-logic.mjs";

// ---- pavement ----
const CELL = 20;                         // metres
const keyOf = (u, v) => Math.floor(u / CELL) * 4096 + Math.floor(v / CELL);
let layout = null, cells = null;         // always the same, so they are no part of the state
/** The areas that the whole pavement is made of, see layoutPavement(). */
export const pavementAreas = () => (layout ||= layoutPavement()).areas;
/** The faces of the pavement by the squares that they may lie in: a look at one place tests only a few of them. */
function sortFaces() {
  const sorted = new Map();
  for (const {faces} of pavementAreas()) for (const face of faces) {
    const us = face.map(([u]) => u), vs = face.map(([, v]) => v);
    for (let u = Math.floor(Math.min(...us) / CELL); u <= Math.floor(Math.max(...us) / CELL); u++)
      for (let v = Math.floor(Math.min(...vs) / CELL); v <= Math.floor(Math.max(...vs) / CELL); v++) {
        const key = u * 4096 + v;
        if (!sorted.has(key)) sorted.set(key, []);
        sorted.get(key).push(face);
      }
  }
  return sorted;
}
const EDGE = 1e-6;                       // two faces that share a side leave nothing between them
const beside = ([a, b], [c, d], u, v) => (c - a) * (v - b) - (d - b) * (u - a);
function inFace([a, b, c], u, v) {
  const x = beside(a, b, u, v), y = beside(b, c, u, v), z = beside(c, a, u, v);
  return x >= -EDGE && y >= -EDGE && z >= -EDGE || x <= EDGE && y <= EDGE && z <= EDGE;
}
/** Whether there is pavement at u, v. The first call takes some hundredths of a second: ask while loading. */
export function onPavement(u, v) {
  cells ||= sortFaces();
  const faces = cells.get(keyOf(u, v));
  if (faces) for (const face of faces) if (inFace(face, u, v)) return true;
  return false;
}
const WHEELS = [[WHEELBASE, 0], [0, -OUTER_WHEEL], [0, OUTER_WHEEL]];
/** How many of the three legs stand on pavement. */
export function legsOnPavement(pose) {
  let count = 0;
  for (const [ahead, right] of WHEELS) if (onPavement(...pointOf(pose, ahead, right))) count++;
  return count;
}

// ---- solid ----
// OUTLINE leaves out the engines, which stand up to 3 m before the edge of the wing: [metres ahead, right], read from the drawn aircraft.
const ENGINE = [[5.9, 4.3], [5.9, 7.1], [1.8, 7.3]];
const OUTER = (() => {
  const right = OUTLINE.findIndex(([, side]) => side > 10), left = OUTLINE.findLastIndex(([, side]) => side < -10) + 1;
  return [...OUTLINE.slice(0, right), ...ENGINE, ...OUTLINE.slice(right, left), ...ENGINE.map(([ahead, side]) => [ahead, -side]).reverse(), ...OUTLINE.slice(left)];
})();
/** The aircraft at `pose` seen from above, with its engines. */
export const outlineAt = pose => OUTER.map(([ahead, right]) => pointOf(pose, ahead, right));
const ring = points => [...points, points[0]];
const box = ([u0, u1, v0, v1]) => ring([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
const ROOM_FOR_VEHICLES = 1 + Math.max(...VEHICLES.map(({half}) => half));
/** Lamp posts, and what the ground crew has left beside stand 72: lines as drawn, which the tests compare. */
const THINGS = [[1374.5, 381.6], [1440, 377.6], [1490.6, 369.6], [1448.5, 317.5]].map(at => [at, at]).concat([
  [[1453, 300], [1459, 300]], [[1478.5, 301], [1476, 305.5]], [[1459, 305.5], [1464, 307.5]], [[1477, 320.5], [1477, 320.5]]]);
/** Where the vehicles and the crew of the stand we have left wait, with some room, 示意: the tests look whether everybody is within. */
const AT_OUR_STAND = [{radius: 9.5, line: [[1370.5, 239], [1370.5, 271]]}, {radius: 6.5, line: [[1360, 281.5], [1415, 281.5]]}];
/** {id, what, line, radius}: `what` is a key of NEAR_TEXT in taxi-texts.mjs. */
export const SOLIDS = Object.freeze([
  ...["90", "72"].map(id => ({id: "stand " + id, what: "aircraft", radius: 0, line: ring(outlineAt(parkedAt(STANDS[id])))})),
  ...OBSTACLES.map(({id, box: sides, line}) => ({id, what: line ? "fence" : "building", radius: .3, line: line || box(sides)})),
  ...THINGS.map((line, i) => ({id: "thing " + i, what: "thing", radius: 2, line})),
  ...AT_OUR_STAND.map((area, i) => ({id: "our stand " + i, what: "stand", ...area})),
  {id: "vehicles", what: "vehicles", radius: ROOM_FOR_VEHICLES, line: ring(WAY)}
].map(Object.freeze));

/** Pieces of all lines. */
const PIECES = SOLIDS.flatMap(({line, radius, what}) => line.slice(1).map((b, i) => ({a: line[i], b, radius, what})));
const TUG_ROOM = 2, PERSON_ROOM = 1;      // metres around the middle of the tractor and its bar, and around a person, 示意
const place = newTugPlace("bar"), person = newPersonPlace();
/** The tractor and the people of the push-back when the aircraft has gone `way` metres: first beside it, then where they stay. */
function tugPieces(way) {
  const plan = tugPlan(OUR_STAND), {u, v, heading, bar} = plan.place("taxi", 0, way, place), front = [u + 3 * Math.cos(heading), v + 3 * Math.sin(heading)];
  return [{a: front, b: [bar.u, bar.v], radius: TUG_ROOM, what: "tug"}, ...TUG_CREW.flatMap(who => {
    plan.placeCrew(who, "taxi", Infinity, way, 0, person);
    return person.gone ? [] : {a: [person.u, person.v], b: [person.u, person.v], radius: PERSON_ROOM, what: "people"};
  })];
}
const latest = {way: NaN, own: [], all: []}; // only so that nothing is worked out twice
function lookAt(way) {
  if (latest.way !== way) {
    const own = tugPieces(way);
    Object.assign(latest, {way, own, all: [...PIECES, ...own]});
  }
  return latest;
}
/** What is solid while the aircraft has been `way` metres along the route, as {a, b, radius, what}: for clearance(). */
export const solidsNow = way => lookAt(way).all;
/** Only what belongs to the push-back, and so is not in SOLIDS. */
export const tugNow = way => lookAt(way).own;

function toPiece(pu, pv, a, b) {
  const du = b[0] - a[0], dv = b[1] - a[1], t = Math.max(0, Math.min(1, ((pu - a[0]) * du + (pv - a[1]) * dv) / (du * du + dv * dv || 1)));
  return Math.hypot(pu - a[0] - t * du, pv - a[1] - t * dv);
}
const crosses = (a, b, c, d) => beside(a, b, ...c) * beside(a, b, ...d) < 0 && beside(c, d, ...a) * beside(c, d, ...b) < 0;
const apart = (a, b, c, d) => crosses(a, b, c, d) ? 0 : Math.min(toPiece(...a, c, d), toPiece(...b, c, d), toPiece(...c, a, b), toPiece(...d, a, b));

/** How far the outline reaches from the main wheels: whatever is farther away than that cannot be touched. */
export const REACH = Math.max(...OUTLINE.map(([ahead, right]) => Math.hypot(ahead, right)));
const beyondReach = ({u, v}, {a, b, radius}, metres) => toPiece(u, v, a, b) - radius - REACH >= metres;
/** Only what can be touched, or come nearer than `metres`, before the main wheels have moved `metres`: mostly nothing. */
export const solidsNear = (pose, solids, metres) => solids.filter(thing => !beyondReach(pose, thing, 2 * metres));
const within = (outline, u, v) => outline.reduce((is, b, i) => {
  const a = outline.at(i - 1);
  return (a[1] > v) !== (b[1] > v) && u < a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]) ? !is : is;
}, false);
/** Metres to the closest solid thing as {metres, what}; `most` and "" when there is nothing nearer than that. */
export function clearance(pose, solids, most = 30) {
  let metres = most, what = "", outline = null;
  for (const thing of solids) {
    if (beyondReach(pose, thing, metres)) continue;
    outline ||= outlineAt(pose);
    for (let i = 0; i < outline.length; i++) {
      const room = apart(outline[i], outline[(i + 1) % outline.length], thing.a, thing.b) - thing.radius;
      if (room < metres) {metres = room; what = thing.what;}
    }
    if (metres > 0 && within(outline, ...thing.a)) {metres = 0; what = thing.what;} // small, and wholly under the aircraft
  }
  return {metres, what};
}

// ---- the runway ----
/** v of the marking on CC, chart: see HOLDING in pavement-logic.mjs. */
const CC_MARKING = 89.2, WEST_OF = 400;
/** "" or the taxiway, "W" or "CC", whose holding marking the nose has crossed towards the runway. */
export function beyondHolding(pose) {
  const [u, v] = pointOf(pose, WHEELBASE + NOSE_OVERHANG);
  return u < WEST_OF ? leftToHolding(u, v) < 0 ? "W" : "" : v < CC_MARKING ? "CC" : "";
}
/** Whether a part of the aircraft may be over the runway: its nose is `room` metres from the edge or nearer. */
export const onRunway = (pose, room = 0) => pointOf(pose, WHEELBASE + NOSE_OVERHANG)[1] < RUNWAY.width / 2 + room;
