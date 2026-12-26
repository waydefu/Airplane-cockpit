// SPDX-License-Identifier: GPL-2.0-only
// Which lamps of a vehicle on the apron are lit now. Pure rules, no three.js.
// Whoever drives has headlights, tail lights and the amber beacon on; red is brighter while it stops or backs. The lamps at the steps, the belt and the
// box burn while the crew works there. A vehicle that waits for its turn is dark. 示意.
import {VEHICLES} from "./ground-layout.mjs";
import {serviceById} from "./ground-services.mjs";

/** Numbers of the lamps of one vehicle, as LAMP in scripts/ground/vehicle-kit.mjs less one: head, tail, work and panels, beacon. */
export const LAMP_KINDS = 4;
const STARTS = 3; // seconds before it sets out at which its lights go on
const BRIGHT = 1.8; // brake lights against tail lights

const beam = long => ({kind: "head", ahead: long / 2 + 5.4, side: 0, long: 5.5, wide: 2.8}), turns = {kind: "beacon", ahead: 0, side: 0, long: 6.5, wide: 5.5};
const works = (ahead, side, long, wide = long) => ({kind: "work", ahead, side, long, wide});
/** Where the lamps of each vehicle light the apron: metres ahead of its middle and to the right, half the length and the width of the light. 示意. */
export const LIT_APRON = Object.freeze(Object.fromEntries(Object.entries({
  stairs: [works(-4.6, 0, 3.4)], catering: [works(4.6, 0, 3.4), works(0, 2, 4, 2.6)], loaderForward: [works(-4.4, .4, 3.6), works(2.6, 0, 2.6)], loaderAft: [works(-4.4, .4, 3.6), works(2.6, 0, 2.6)],
  tractorForward: [], tractorAft: [], fuelTruck: [works(2, -2.6, 3.6, 3)]
}).map(([id, pools]) => [id, Object.freeze([beam(VEHICLES[id].size[0]), turns, ...pools])]).concat([["gpu", [works(0, -1.4, 2.4, 1.8)]]])));

/** Writes {head, tail, work, beacon}: 0 off, 1 on. now: {driven, back, lifting}, what it did since the last picture. */
export function lampsOf(id, stay, {driven, back, lifting}, out) {
  const {service, arriving, leaving} = VEHICLES[id], {phase, seconds = 0, next} = stay || {};
  out.head = out.tail = out.work = out.beacon = 0;
  if (!service) {
    if (id === "gpu") out.work = 1; // the gauges of the power unit: it always runs
    return out;
  }
  if (!stay || next === "arriving") return out;
  const at = phase === "arriving" ? arriving.drive : phase === "leaving" ? leaving.drive : null;
  const begins = phase === "arriving" ? 0 : at && at[0] - STARTS, there = phase === "arriving" ? Math.max(at[1], arriving.dock?.[1] || 0) + STARTS : Infinity;
  const road = !!at && seconds >= begins && seconds < there;
  out.head = road ? 1 : 0;
  out.tail = road ? (driven && !back ? 1 : BRIGHT) : 0;
  out.beacon = driven || lifting ? 1 : 0;
  // From the moment the crew has got out until it drives off.
  out.work = phase === "arriving" ? (seconds >= at[1] ? 1 : 0) : phase === "leaving" ? (seconds < serviceById(service).way.leaving[0] ? 1 : 0) : 1;
  return out;
}
