// SPDX-License-Identifier: GPL-2.0-only
// When the crew and the tower are heard: with what the aircraft really does. A permission is said once the departure has it, never before,
// and nobody talks over another voice. Pure rules; tower-calls.mjs has the words, departure-logic.mjs the stages.
import {STAGES, stageSeconds} from "./departure-logic.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {CALLS} from "./tower-calls.mjs";

const FRESH_SECONDS = 15;    // an answer that could not be said this long after the next stage began is left out
const RADIO = STAGES.map(({radio}, at) => ({radio, at})).filter(({radio}) => radio);
/** Every moment in its order: [{id, call, part, at}]; at: the stage it belongs to. The first is nothing at all. */
const MOMENTS = [{id: ""}, {id: "delivery", call: "delivery", part: "answer", at: 0},
  ...RADIO.flatMap(({radio, at}) => ["ask", "answer"].map(part => ({id: radio + "-" + part, call: radio, part, at})))];
const stageAt = s => STAGES.findIndex(({id}) => id === s.departure.stage);

/** The number of the last moment that has come. The clearance is asked for once everybody is on board, or the stand is clear. */
function momentAt(s) {
  const stage = stageAt(s), last = RADIO.findLast(({at}) => at <= stage);
  if (!last) return hasAc(s) && (s.load.ended.boarding || s.ground.startClearance) || stage > 0 ? 1 : 0;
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
 * fast. What waits is replaced by what comes after it. A jump, or a flight that is opened again, says nothing.
 */
export function createTowerTalk() {
  let last = null, due = null;
  return {
    next(s, {free}) {
      const now = momentAt(s);
      if (last === null || now < last || now > last + 2) due = null;
      else if (now !== last) due = MOMENTS[now];
      last = now;
      if (due && !isFresh(s, due)) due = null;
      if (!due || !free) return null;
      const {id, call, part} = due, lines = CALLS[call][part];
      due = null;
      return lines.length ? {id: "tower-" + id, lines} : null;
    }
  };
}
