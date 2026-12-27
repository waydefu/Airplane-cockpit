// SPDX-License-Identifier: GPL-2.0-only
// When the aircraft is handed on to the next controller: by the ground controller shortly before the holding point, and by the tower
// in the climb. Pure rules; the words are in tower-calls.mjs, and what the bar shows in departure-texts.mjs. 示意: metres and heights.
import {FOOT} from "./air-logic.mjs";
import {inTakeoff} from "./motion-logic.mjs";
import {ourRoute} from "./tow-route-logic.mjs";

const BEFORE_HOLDING = 150;                  // metres of the route: about twenty seconds, before anybody calls the tower
const CLIMBED = 1000 * FOOT, SHOWN = 1600 * FOOT, ROOM = 1800 * FOOT; // where the tower speaks, how long the bar shows it, and how high the flight has to go for it

/** "toTower", "toApproach" or "": who has said last that another one is to be called, in this part of the flight. */
export function handover(s) {
  const {stage} = s.departure, m = s.motion;
  if (stage === "taxi" || stage === "holding") return m.way >= ourRoute().route.hold - BEFORE_HOLDING ? "toTower" : "";
  return stage === "takeoff" && inTakeoff(s) && m.height >= CLIMBED && m.plan?.endAt >= ROOM ? "toApproach" : "";
}
/** The same while the bar shows it. */
export const handoverShown = s => {const now = handover(s); return now === "toApproach" && s.motion.height >= SHOWN || s.departure.stage === "holding" ? "" : now;};
