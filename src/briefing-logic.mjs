// SPDX-License-Identifier: GPL-2.0-only
// When the take-off briefing is worth a small button: the fuel is in and the passengers are boarding, so a real crew has its flight deck ready and
// still has time. What it says is in tablet-briefing-logic.mjs. Nobody has to read it and nothing waits for it. Pure rules.
//
// s.briefing = {seen}: it has been on show for the flight that is being prepared.
import {engineRunning} from "./engine-logic.mjs";
import {sheetNeeds} from "./loadsheet-logic.mjs";

/** Its places on the tablet, one part after the other: the first is where a button leads. The order of all parts is that of tablet-departure-logic.mjs. */
export const BRIEFING = Object.freeze({page: "departure", part: 2, parts: 3, title: "起飛簡報"});
export const initialBriefing = () => ({seen: false});
/** Once an engine runs, the next briefing is one for another flight. */
export function settleBriefing(s) {
  if (engineRunning(s, 0) || engineRunning(s, 1)) s.briefing.seen = false;
}
export function lookAtBriefing(s) {
  s.briefing.seen = true;
}
const board = s => !!s.ground.services.boarding || !!s.load.ended.boarding;
export const briefingIsOffered = s => !s.briefing.seen && s.departure.stage === "parked" && board(s) && sheetNeeds(s).fuel && !engineRunning(s, 0) && !engineRunning(s, 1);
