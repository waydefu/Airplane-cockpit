// SPDX-License-Identifier: GPL-2.0-only
// The things the crew handles, and where each is now: chocks at the vehicles, the step ladder of the fueller, the trolley of the caterer, the curtains of
// the baggage carts. All of it follows from the marks in ground-duties-logic.mjs. Pure rules, no three.js.
import {trolleySeconds} from "./ground-crew-logic.mjs";
import {AHEAD, CATERING_FLOOR, CHOCKED, DUTIES, LADDER_PLACES, TROLLEY_STANDS} from "./ground-duties-logic.mjs";
import {within, travelled} from "./ground-path-logic.mjs";

const ORDER = ["arriving", "active", "leaving"];
/** Has this moment of the visit gone by? A waiting crew stands at the end of what it did last. */
export function gone(stay, phase, second) {
  if (!stay || stay.next === "arriving") return false;
  if (stay.phase === "leaving" && !stay.docked) return false; // sent away before anything was connected
  const now = stay.phase === "waiting" ? (stay.next === "leaving" ? "active" : "arriving") : stay.phase, a = ORDER.indexOf(now), b = ORDER.indexOf(phase);
  return a !== b ? a > b : stay.phase === "waiting" || stay.seconds >= second;
}
/** Is it so between two moments? */
const during = (stay, from, to) => gone(stay, ...from) && !gone(stay, ...to);

/** The wheel each crew chocks: metres ahead of the middle of its vehicle and to the right, and its radius. */
export const WHEELS = Object.freeze({
  stairs: [-1.65, -1.05, .4], loaderForward: [-1.75, -.84, .32], loaderAft: [-1.75, -.84, .32], fuelTruck: [3.2, -1.18, .48], catering: [3.15, 1.16, .46]
});
export const isChocked = (id, stay) => during(stay, CHOCKED[id].put, ["leaving", CHOCKED[id].away]);

const PUSHES = 3.2; // s for one curtain
const CURTAINS = {cartForward: ["handlerForward", "curtain0"], cartAft1: ["handlerAft", "curtain0"], cartAft2: ["handlerAft", "curtain1"]};
/** 0-1: how far the curtain of this vehicle is open. */
export function curtainOpen(id, stay) {
  if (!CURTAINS[id] || !stay || stay.next === "arriving") return 0;
  const [who, mark] = CURTAINS[id], {active, leaving} = DUTIES[who], opens = active.marks[mark] + .3, shuts = leaving.marks[mark] + .2;
  if (stay.phase === "active") return travelled(within(stay.seconds, [opens, opens + PUSHES]));
  if (!stay.docked || stay.phase === "arriving" || stay.phase === "waiting" && stay.next === "active") return 0;
  return stay.phase === "leaving" ? 1 - travelled(within(stay.seconds, [shuts, shuts + PUSHES - .5])) : 1;
}

const {arriving: FUEL_IN, leaving: FUEL_OUT} = DUTIES.fueller;
/** "used", "carried" or "stowed". */
export function ladderAt(stay) {
  if (during(stay, ["arriving", FUEL_IN.marks.ladderSet], ["leaving", FUEL_OUT.marks.ladderTaken])) return "used";
  const carried = during(stay, ["arriving", FUEL_IN.marks.ladderTaken], ["arriving", FUEL_IN.marks.ladderSet]) || during(stay, ["leaving", FUEL_OUT.marks.ladderTaken], ["leaving", FUEL_OUT.marks.ladderSet]);
  return carried ? "carried" : "stowed";
}
/** Where the bonding wire ends: "", "carried" or "on"; where the hose does: the same, or "back": it is wound up, `share` of it done. */
export function linesAt(stay, out) {
  const IN = FUEL_IN.marks, OUT = FUEL_OUT.marks;
  out.wire = during(stay, ["arriving", IN.wireOn], ["leaving", OUT.wireOff]) ? "on"
    : during(stay, ["arriving", IN.wireTaken], ["arriving", IN.wireOn]) || during(stay, ["leaving", OUT.wireOff], ["leaving", OUT.wireIn]) ? "carried" : "";
  out.hose = during(stay, ["arriving", IN.hoseOn], ["leaving", OUT.hoseOff]) ? "on"
    : during(stay, ["arriving", IN.hoseTaken], ["arriving", IN.hoseOn]) || during(stay, ["leaving", OUT.hoseOff], ["leaving", OUT.hoseBack]) ? "carried"
    : during(stay, ["leaving", OUT.hoseBack], ["leaving", OUT.hoseIn]) ? "back" : "";
  out.share = out.hose === "back" ? within(stay.seconds, [OUT.hoseBack, OUT.hoseIn]) : 0;
  return out;
}
/** Where the plug of the ground power is: "", "carried" or "on". */
export function plugAt(stay) {
  const {arriving: {marks: IN}, leaving: {marks: OUT}} = DUTIES.gpuMan;
  if (stay?.phase === "leaving" && !stay.docked) return "";
  if (during(stay, ["arriving", IN.plugged], ["leaving", OUT.unplugged])) return "on";
  return during(stay, ["arriving", IN.taken], ["arriving", IN.plugged]) || during(stay, ["leaving", OUT.unplugged], ["leaving", OUT.stowed]) ? "carried" : "";
}

const {marks: TROLLEY} = DUTIES.caterer.trolley, BOX_UP = 78, BOX_DOWN = 18; // see `raise` of the catering truck in ground-layout.mjs
/** The trolley: writes {x, y, z, heading}; false while it is not to be seen. caterer: where he is. */
export function placeTrolley(stay, caterer, out) {
  const there = stay && stay.next !== "arriving" && (stay.phase === "arriving" ? stay.seconds > BOX_UP : stay.docked && !(stay.phase === "leaving" && stay.seconds > BOX_DOWN));
  if (!there) return false;
  const t = stay.phase === "active" ? trolleySeconds(stay) : 0;
  if (t >= TROLLEY.inside && t < TROLLEY.outside) return false;
  const moves = t >= TROLLEY.takes && t < TROLLEY.leaves;
  [out.x, out.z, out.heading] = TROLLEY_STANDS;
  if (moves) {
    out.x = caterer.x;
    out.z = caterer.z + AHEAD;
  }
  out.y = CATERING_FLOOR;
  return true;
}
export {LADDER_PLACES};
