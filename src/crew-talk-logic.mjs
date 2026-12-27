// SPDX-License-Identifier: GPL-2.0-only
// When the crew, the purser and the headset person are heard: with what the aircraft really does, its own speed and height in the take-off.
// Pure rules; crew-calls.mjs has the words. What comes too late to be true is left out; nobody talks over another voice.
import {airAt} from "./air-logic.mjs";
import {BRAKE_SET, CABIN_CALLS, CABIN_READY, CHECK_CALLS, CHECK_DONE, STAGE_CALLS, START_CALLS, TAKEOFF_CALLS} from "./crew-calls.mjs";
import {checkNow} from "./checklist-read-logic.mjs";
import {STAGES, openNeeds} from "./departure-logic.mjs";
import {inTakeoff} from "./motion-logic.mjs";
import {callsBetween, heard} from "./takeoff-program-logic.mjs";
import {agreedToClose, answerComes, asksToClose} from "./cabin-door-logic.mjs";
import {cabinReportText, cabinReported} from "./cabin-report-logic.mjs";
import {engineStarting} from "./engine-logic.mjs";
import {ANSWERS, startTalk} from "./start-talk-logic.mjs";
import {asksToBoard, fuelToCome} from "./turnaround-logic.mjs";

const LATE = 12, LATE_NEXT = 6;  // seconds in the same stage, and in the next one
const PATIENCE = 12;             // seconds in which nobody speaks, 示意: so long the purser waits for the user before the captain asks for patience
const AT_ONCE = 1.5;             // seconds: later than that nobody permits a start that is under way already
const LATE_FLYING = 3;           // seconds: a speed that is long gone is not called
const stageAt = s => STAGES.findIndex(({id}) => id === s.departure.stage);
const MOMENTS = STAGE_CALLS.map(call => ({...call, at: STAGES.findIndex(({id}) => id === call.stage)}));
const lastMoment = s => MOMENTS.findLastIndex(({at, from}) => at < stageAt(s) || at === stageAt(s) && s.departure.seconds >= from);
const isFresh = (s, {at, from}) => {
  const later = stageAt(s) - at, {seconds} = s.departure;
  return later === 0 ? seconds < from + LATE : later === 1 && seconds < LATE_NEXT;
};
/** Too early for the passengers: the fuel comes first, or the user has not answered. No question is left without an answer. */
const boardsLater = (s, waited) => asksToBoard(s) && (fuelToCome(s) || waited > PATIENCE);
/** The brake is set, but the engines still hold up what follows. */
const brakeWaits = s => s.departure.stage === "pushed" && s.parkingBrake && openNeeds(s).length > 0;
const ASKS_TO_CLOSE = "crew-may-close";
const FLYING = Object.values(TAKEOFF_CALLS).flat();

/** What is said when a list goes on from `was` to `now`, both as checkNow() returns them. */
function checkLines(was, now, left) {
  const {title, items} = CHECK_CALLS[now.list.id], goesOn = was?.list === now.list && now.at > was.at;
  const asks = items[now.at] ? [items[now.at].ask] : left?.bad ? [] : [CHECK_DONE];
  if (goesOn) return left ? asks : [items[now.at - 1].answer, ...asks];
  return now.at ? asks : [title, ...asks];
}

/**
 * next(state, {free, seconds}): seconds since the last call; the item for the speech player that is due now, {id, lines, ...}, or null; free as in tower-logic.mjs. least: how much of the
 * background stays, where the engines have to be heard. ahead(state): the lines to fetch before they are needed.
 */
export function createCrewTalk() {
  let was = null, moment = -1, stand = {}, agreed = false, start = {}, reported = false, brake = false, check = null, before = null, queue = [], said = null;
  const add = (id, lines, holds, more) => queue.push({id: "crew-" + id, lines, holds, ...more});
  function atStand(s, seconds) {
    const waited = asksToBoard(s) ? (stand.waited || 0) + seconds : 0;
    const now = {waited, board: asksToBoard(s), called: !!s.ground.services.boarding, close: asksToClose(s), later: boardsLater(s, waited)};
    if (now.board && !stand.board) add("may-board", now.later ? [CABIN_CALLS.mayBoard, CABIN_CALLS.standBy] : [CABIN_CALLS.mayBoard], asksToBoard); // in one: the subtitle stays
    else if (now.later && !stand.later) add("board-later", [CABIN_CALLS.standBy], asksToBoard);
    if (now.called && !stand.called && stand.board) add("board", [CABIN_CALLS.board], t => !!t.ground.services.boarding);
    if (now.close && !stand.close) add("may-close", answerComes(s) ? [CABIN_CALLS.mayClose] : [CABIN_CALLS.mayClose, CABIN_CALLS.standBy], asksToClose);
    stand = now;
  }
  /** The answer to the purser, at the stand or with the button that begins the departure. */
  function agree(s) {
    const now = agreedToClose(s);
    if (now && !agreed) { // a question that could not be said yet comes with it
      const asked = !queue.some(({id}) => id === ASKS_TO_CLOSE);
      add("close", asked ? [CABIN_CALLS.close] : [CABIN_CALLS.mayClose, CABIN_CALLS.close], agreedToClose, {first: true});
    }
    agreed = now;
  }
  /** Before an engine is started in the push-back. When it turns already nobody asks any more. */
  function engines(s) {
    const {engine, early} = s.departure.start, talk = startTalk(s), about = t => startTalk(t) !== "" && t.departure.start.engine === engine;
    if (talk && (talk !== start.talk || engine !== start.engine)) {
      if (talk === "asks" && !early) add("start-ask", [START_CALLS[engine].ask], t => about(t) && !t.departure.start.early);
      if (talk === "clear") add("start-clear", [START_CALLS[engine].clear], t => about(t) && (!engineStarting(t, engine) || t.departure.start.seconds < ANSWERS + AT_ONCE));
    }
    start = {talk, engine};
  }
  /** The purser reports that the cabin is ready for the take-off. */
  function cabin(s) {
    const now = cabinReported(s);
    if (now && !reported) add("cabin-ready", CABIN_READY, t => cabinReportText(t) !== "");
    reported = now;
  }
  function onTheWay(s) {
    const now = lastMoment(s);
    if (now > moment) for (const call of MOMENTS.slice(moment + 1, now + 1)) add(call.line.id, [call.line], t => isFresh(t, call));
    moment = now;
    const set = brakeWaits(s);
    if (set && !brake) add("brake-set", [BRAKE_SET], brakeWaits);
    brake = set;
  }
  function checklists(s) {
    const now = checkNow(s);
    if (now && (now.list !== check?.list || now.at !== check.at)) {
      queue = queue.filter(({reads}) => !reads); // only what is read now
      const lines = checkLines(check, now, s.departure.check?.left && s.departure.check);
      if (lines.length) add("check", lines, t => checkNow(t)?.list === now.list && checkNow(t).at === now.at, {reads: true});
    }
    check = now;
  }
  function flying(s) {
    const {motion: m} = s, now = inTakeoff(s) && m.plan ? heard(m, airAt(m.plan.weather, m.height), 0) : null;
    if (now && before) for (const id of callsBetween(before, now, m.plan)) if (TAKEOFF_CALLS[id]) {
      const at = m.seconds;
      add("fly-" + id, TAKEOFF_CALLS[id], t => inTakeoff(t) && t.motion.phase !== "stopping" && t.motion.phase !== "stopped" && t.motion.seconds - at < LATE_FLYING, {least: .3});
    }
    before = now;
  }
  return {
    next(s, {free, seconds = 0}) {
      if (s !== was) {            // another flight, or one that is opened again: what lies behind it is not said
        was = s; queue = []; said = null; before = null; check = checkNow(s); moment = lastMoment(s); brake = brakeWaits(s); agreed = agreedToClose(s); start = {talk: startTalk(s), engine: s.departure.start.engine}; reported = cabinReported(s);
        stand = {board: false, called: !!s.ground.services.boarding, close: false};
      }
      if (stageAt(s) === 0) atStand(s, free ? seconds : 0); else stand = {};
      agree(s); onTheWay(s); engines(s); cabin(s); checklists(s); flying(s);
      queue = queue.filter(({holds}) => holds(s));
      if (!free || !queue.length) return null;
      said = queue.shift();
      const {holds, reads, first, ...item} = said;
      return item;
    },
    /** Something is due that has to be heard before the crew goes on. */
    get waits() {return queue.some(({first}) => first);},
    again() {if (said) queue.unshift(said); said = null;},
    ahead: s => s.departure.stage === "askTakeoff" || s.departure.stage === "lineUp" ? FLYING : []
  };
}
