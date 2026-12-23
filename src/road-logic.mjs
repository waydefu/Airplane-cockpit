// SPDX-License-Identifier: GPL-2.0-only
// What the wheels roll over: joints of the concrete, cracks in the asphalt, lamps in the centre line of the runway. One list
// for eye and ear, so a joint that shakes the wing is the joint that is heard, just as strong and in the same moment. Pure
// rules, no three.
//
// Everything lies at fixed metres of `rolled`, which only grows while the aircraft moves: along the route it is `motion.way`.
// Off the route, on the runway and in the air, `way` stands still and `u`, metres along the runway, goes on. A landing keeps to
// the same: another phase than those of the route, `u` growing on the runway, `way` growing on the taxiways after it.
import {STRUT_TRAVEL, WHEELBASE} from "./airframe-logic.mjs";
import {RUNWAY} from "./airport-logic.mjs";
import {ourRoute} from "./tow-route-logic.mjs";

export {WHEELBASE};
export const SLAB = 6.1;       // m, the longest usual slab (FAA AC 150/5320-6G); those at Songshan are not published
export const LAMP_ROW = 30;    // m between the lamps in the centre line of the runway
const CRACKS = 23, CRACKED = .4; // m; share of them that has a crack: the runway is mostly asphalt, without regular joints. 示意
const WAVE = 2.3, ON_ASPHALT = .5;             // m from one unevenness to the next, joint or not, and how much of it the runway has: not heard, but the wings feel it. 示意
const LAMPS_MET = .5;          // the pilots steer beside about every second lamp, 示意
const ON_CENTRE = .3;          // m beside the centre line at most, to meet a lamp
const FARTHEST = 1000;         // m at once; more is a jump
const ON_ROUTE = ["parked", "pushback", "taxiing", "standing"];

/** The same whole number always gives the same share, 0 to 1. */
export function chance(n, seed = 0) {
  let x = Math.imul(n ^ seed * 7919, 0x9E3779B1);
  x ^= x >>> 15; x = Math.imul(x, 0x85EBCA6B); x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35);
  return ((x ^ x >>> 16) >>> 0) / 4294967296;
}

let lineUp = null;
const lineUpAt = () => {
  if (lineUp === null) {const {route} = ourRoute(); lineUp = route.u[route.count - 1];}
  return lineUp;
};
/**
 * Where the aircraft is on the road, written into `out`. rolled: m; pavement: "slabs" (taxiways and aprons are concrete by the
 * airport publication) or "runway"; lampsFrom: `rolled` at which the runway begins; centred: on its centre line;
 * backwards: it is being pushed, the main wheels go first.
 */
export function roadOf(s, out = {}) {
  const m = s.motion || {}, u = m.u ?? -1, v = Math.abs(m.v ?? 1e4);
  out.rolled = (m.way || 0) + (!m.phase || ON_ROUTE.includes(m.phase) ? 0 : u - lineUpAt());
  out.pavement = v <= RUNWAY.width / 2 && u >= 0 && u <= RUNWAY.length ? "runway" : "slabs";
  out.lampsFrom = out.rolled - u;
  out.centred = v < ON_CENTRE;
  out.backwards = m.phase === "pushback";
  return out;
}
/** Whether nose and main wheels are on the ground: they stay there until their struts are fully out. */
export const noseOnGround = (height, pitch) => height + pitch * WHEELBASE < STRUT_TRAVEL[0];
export const mainOnGround = height => height < STRUT_TRAVEL[1];

/**
 * All that the wheels meet while `rolled` goes from `from` to `to`, in order: {at: m, kind: "joint", "crack", "lamp" or
 * "wave", wheel: 0 nose, 1 main, number, strength: 1 is usual, for a wave -1 to 1}. Whether these wheels are on the ground is not asked here.
 */
export function roadBetween(road, from, to, out = []) {
  out.length = 0;
  if (!road.pavement || !(to > from) || to - from > FARTHEST) return out;
  const lead = road.backwards ? -WHEELBASE : WHEELBASE;
  const row = (size, shift, spread, add) => {
    for (let k = Math.floor((from + shift) / size) - (spread ? 1 : 0); k * size - shift <= to; k++) {
      const at = k * size - shift + (spread ? size * chance(k, 7) : 0);
      if (at > from && at <= to) add(k, at);
    }
  };
  for (const wheel of [0, 1]) {
    const shift = wheel ? 0 : lead;
    if (road.pavement === "slabs") row(SLAB, shift, false, (k, at) => out.push({at, kind: "joint", wheel, number: k, strength: .7 + .6 * chance(k, 1)}));
    else row(CRACKS, shift, true, (k, at) => {
      const c = chance(k, 2);
      if (c < CRACKED) out.push({at, kind: "crack", wheel, number: k, strength: .5 + 2 * c});
    });
  }
  row(WAVE, 0, false, (k, at) => out.push({at, kind: "wave", wheel: 1, number: k, strength: (2 * chance(k, 8) - 1) * (road.pavement === "runway" ? ON_ASPHALT : 1)}));
  // The main wheels run almost four metres beside the centre line.
  if (road.pavement === "runway" && road.centred) row(LAMP_ROW, lead - road.lampsFrom, false, (k, at) => {
    if (chance(k, 3) < LAMPS_MET) out.push({at, kind: "lamp", wheel: 0, number: k, strength: .5 + chance(k, 4)});
  });
  return out.sort((a, b) => a.at - b.at);
}
