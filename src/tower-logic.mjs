// SPDX-License-Identifier: GPL-2.0-only
// When the crew and the tower are heard: with what the aircraft really does. A permission is said once the departure has it, never before,
// and nobody talks over another voice. Pure rules; tower-calls.mjs has the words, departure-logic.mjs the stages.
import {STAGES, stageSeconds} from "./departure-logic.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {handover} from "./handover-logic.mjs";
import {CALLS, HANDOVERS} from "./tower-calls.mjs";
import {seated} from "./cabin-door-logic.mjs";

const FRESH_SECONDS = 15;    // an answer that could not be said this long after the next stage began is left out
const RADIO = STAGES.map(({radio}, at) => ({radio, at})).filter(({radio}) => radio);
/** The exchange that the aircraft is handed on with, after that of the taxiing and that of the take-off. */
const handedOnAfter = radio => [["taxi", "toTower", "taxi"], ["takeoff", "toApproach", "takeoff"]].filter(([after]) => after === radio)
  .map(([, call, stage]) => ({id: call, call, part: "answer", at: STAGES.findIndex(({id}) => id === stage)}));
/** Every moment in its order: [{id, call, part, at}]; at: the stage it belongs to. The first is nothing at all. */
const MOMENTS = [{id: ""}, {id: "delivery", call: "delivery", part: "answer", at: 0},
  ...RADIO.flatMap(({radio, at}) => [...["ask", "answer"].map(part => ({id: radio + "-" + part, call: radio, part, at})), ...handedOnAfter(radio)])];
const stageAt = s => STAGES.findIndex(({id}) => id === s.departure.stage);

/** The number of the last moment that has come. The clearance is asked for once the passengers are on board and sit, or with the push-back. */
function momentAt(s) {
  const stage = stageAt(s), next = handover(s), last = RADIO.findLast(({at}) => at <= stage);
  if (!last) return hasAc(s) && seated(s) || stage > 0 ? 1 : 0;
  if (next) return MOMENTS.findIndex(({id}) => id === next);
  const waits = last.at === stage && s.departure.seconds < stageSeconds(s);
  return MOMENTS.findIndex(({id}) => id === last.radio + (waits ? "-ask" : "-answer"));
}
/** It still fits what the aircraft does. */
function isFresh(s, {at, call, part}) {
  const later = stageAt(s) - at;
  if (call === "delivery") return later <= 1;
  return later === 0 || part === "answer" && later === 1 && s.departure.seconds < FRESH_SECONDS;
}

/**
 * next(state, {free}): the item for the speech player that is due now, {id, lines}, or null. free: nobody speaks and time does not run
 * fast. What waits is replaced by what comes after it. A jump, or a flight that is opened again, says nothing. The clearance is given
 * once: whatever changes at the stand afterwards, it holds until the aircraft has been away or is another one.
 * again(): what was said last was cut off, so it is due once more, as long as it fits.
 */
export function createTowerTalk() {
  let last = null, due = null, said = null, cleared = false, was = null, wasAway = false;
  return {
    next(s, {free}) {
      const away = stageAt(s) > 0;
      if (s !== was) last = said = null;
      if (s !== was || wasAway && !away) cleared = false;
      was = s;
      wasAway = away;
      const now = Math.max(momentAt(s), cleared ? 1 : 0);
      if (last === null || now > last) cleared ||= now > 0;
      if (last === null || now < last || now > last + 2) due = null;
      else if (now !== last) due = MOMENTS[now];
      last = now;
      if (due && !isFresh(s, due)) due = null;
      if (!due || !free) return null;
      const {id, call, part} = due, lines = (CALLS[call] || HANDOVERS[call])[part];
      said = due;
      due = null;
      return lines.length ? {id: "tower-" + id, lines} : null;
    },
    again() {due ??= said;}
  };
}
