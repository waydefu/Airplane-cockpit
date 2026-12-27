// SPDX-License-Identifier: GPL-2.0-only
// The words before each engine start in the push-back: the captain asks, the headset person looks at that engine, points to it and
// answers. Pure rules. 示意: our own words and seconds; the order is the usual one, as is engine 2 before engine 1.
//
// Nobody is held up: whoever starts without waiting is told so, and for that engine nobody asks or answers any more: a permission for
// what turns already would be wrong. After the push-back the parking brake comes first. Engines
// that are started at another place have nothing to do with this. It is not saved: in a flight that is opened again they ask once more.
import {START_TALK} from "./departure-texts.mjs";
import {engineOffered, engineStarting} from "./engine-logic.mjs";

const STAGES = ["pushback", "pushed"], SETTLES = 2; // seconds of the push-back before anybody asks
/** Seconds after the question at which he has looked and answers, and until he has given his signal, 示意. */
export const ANSWERS = 4, SIGNALLED = 10;
export const initialStartTalk = () => ({engine: -1, seconds: 0, early: false, clear: [false, false], noted: [false, false]});

const onTheLead = s => STAGES.includes(s.departure.stage);
/** The push-back is over and the brake is not set yet: that is asked for now, and nothing else. */
const brakeFirst = s => s.departure.stage === "pushed" && !s.parkingBrake;
const answered = talk => talk.seconds >= ANSWERS;
/** The engine that it is about now: the one that turns already, or the next one as soon as ENG MODE is at IGN/START; -1 for none. */
function wanted(s) {
  const turning = [0, 1].filter(i => engineStarting(s, i));
  const {clear, noted} = s.departure.start;
  if (turning.length) return turning.find(i => !clear[i] && !noted[i]) ?? turning[0];
  return s.engineMode === 1 && (s.departure.stage !== "pushback" || s.departure.seconds >= SETTLES) ? engineOffered(s) : -1;
}

/** Lets the talk go on. s.departure.start: {engine: asked about last or -1, seconds: since then, early: it turned before the answer, clear: by engine, the answer has come;
 * noted: by engine, it turns without an answer and he has looked at it. That permits nothing: once it is cut off, the next start is asked about} */
export function advanceStartTalk(s, seconds) {
  if (!onTheLead(s)) {
    if (s.departure.start.engine >= 0) s.departure.start = initialStartTalk();
    return;
  }
  const talk = s.departure.start;
  for (const i of [0, 1]) if (!engineStarting(s, i)) talk.noted[i] = false;
  const engine = wanted(s);
  const turns = engine >= 0 && engineStarting(s, engine);
  if (engine >= 0 && !talk.clear[engine] && !talk.noted[engine] && talk.engine !== engine) {
    if (turns || !brakeFirst(s)) Object.assign(talk, {engine, seconds: 0, early: turns});
    return;
  }
  if (talk.engine < 0) return;
  // Nobody wants to start any more, or what was started early is cut off or runs: the question comes anew.
  if (!answered(talk) && engine !== talk.engine || talk.early && !engineStarting(s, talk.engine)) talk.engine = -1;
  else {
    if (turns && !answered(talk)) talk.early = true;
    talk.seconds += seconds;
    if (answered(talk)) (talk.early ? talk.noted : talk.clear)[talk.engine] = true;
  }
}
/** "asks" while the captain's question is open or, after an early start, he looks at the engine; "clear" from the answer until the signal is over, "" else. */
export function startTalk(s) {
  const {engine, seconds, early} = s.departure.start;
  return !onTheLead(s) || engine < 0 || seconds >= (early ? ANSWERS : SIGNALLED) ? "" : seconds < ANSWERS ? "asks" : "clear";
}
/** What the bar shows of it: "機長：「…」", or "". */
export function startTalkText(s) {
  const {engine, early} = s.departure.start, now = startTalk(s);
  return now === "clear" ? START_TALK.clear(engine + 1) : now === "asks" ? early ? START_TALK.early(engine + 1) : START_TALK.ask(engine + 1) : "";
}
/** The engine that may be started now, 1 or 2, because the answer has come; 0 for none. */
export const startAllowed = s => {const i = wanted(s); return i >= 0 && !engineStarting(s, i) && s.departure.start.clear[i] ? i + 1 : 0;};
/** "" or what is told to somebody who starts engine i before the answer. */
export const startedEarly = (s, i) => s.departure && onTheLead(s) && !s.departure.start.clear[i] ? START_TALK.notYet(i + 1) : "";
