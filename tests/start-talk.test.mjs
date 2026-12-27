// SPDX-License-Identifier: GPL-2.0-only
// The question and the answer before each engine start in the push-back.
import test from "node:test";
import assert from "node:assert/strict";
import {createCrewTalk} from "../src/crew-talk-logic.mjs";
import {stageText, startDeparture} from "../src/departure-logic.mjs";
import {restoreDeparture} from "../src/departure-save-logic.mjs";
import {departureView, saidNow} from "../src/departure-view-logic.mjs";
import {engineRunning, engineStarting} from "../src/engine-logic.mjs";
import {P} from "../src/person-pose-logic.mjs";
import {operate, selectPosition} from "../src/sim.mjs";
import {ANSWERS, SIGNALLED, startAllowed, startTalk} from "../src/start-talk-logic.mjs";
import {placeTugPerson} from "../src/tug-people-logic.mjs";
import {atStage, follower, readyWithApu, until, untilPush, wait} from "./motion-kit.mjs";

const START = 2, NORM = 1, MASTER = ["Lcutoff", "Rcutoff"];
/** A flight in the push-back, and what is heard and shown from then on. */
function pushing() {
  const flight = readyWithApu(), {s} = flight; startDeparture(s); untilPush(flight); flight.user = null; selectPosition(s, "eng_mode", NORM);
  const talk = createCrewTalk(), heard = [], shown = []; talk.next(s, {free: true});
  const hear = () => {
    const item = talk.next(s, {free: true, seconds: .25}), said = saidNow(s); if (item) heard.push(...item.lines.map(({id}) => id));
    if (said && said !== shown.at(-1)) shown.push(said);
  };
  return {flight, s, heard, shown, hear, go: seconds => wait(flight, seconds, hear)};
}
const starts = heard => heard.filter(id => id.startsWith("start-"));

test("before engine 2 and before engine 1 the captain asks, and the headset person answers", () => {
  const {flight, s, heard, shown, hear, go} = pushing(); go(6);
  assert.deepEqual(starts(heard), [], "nobody has touched ENG MODE yet"); assert.match(departureView(s).detail, /ENG MODE.*IGN\/START/); assert.equal(startAllowed(s), 0);
  selectPosition(s, "eng_mode", START); go(1); assert.deepEqual(starts(heard), ["start-ask-2"]); assert.match(departureView(s).detail, /^機長：「2 號/); assert.match(stageText(s), /等耳機員/);
  go(ANSWERS); assert.deepEqual(starts(heard), ["start-ask-2", "start-clear-2"]); assert.match(departureView(s).detail, /^耳機員：「2 號/); assert.equal(startAllowed(s), 2); assert.match(stageText(s), /可以啟動 2 號/);
  operate(s, MASTER[1]); assert.ok(engineStarting(s, 1)); assert.doesNotMatch(s.last, /注意/);
  go(8); assert.equal(stageText(s), "後推中，引擎啟動中"); until(flight, () => engineRunning(s, 1), 200, hear); assert.equal(starts(heard).length, 2, "not before engine 2 is stable");
  go(ANSWERS + 1); assert.deepEqual(starts(heard), ["start-ask-2", "start-clear-2", "start-ask-1", "start-clear-1"]); operate(s, MASTER[0]); assert.doesNotMatch(s.last, /注意/);
  until(flight, () => engineRunning(s, 0), 200, hear); go(20); assert.equal(starts(heard).length, 4, "each once"); assert.equal(shown.filter(line => /號引擎/.test(line)).length, 4, "the bar shows all of it, for whoever hears nothing");
});
test("whoever starts at once is told so, is not refused, and still hears the answer; the question is left out", () => {
  const {flight, s, heard, hear, go} = pushing(); go(3); s.engineMode = 1; operate(s, MASTER[1]);
  assert.ok(engineStarting(s, 1)); assert.match(s.last, /注意：耳機員還沒有回報 2 號/); go(1); assert.match(departureView(s).detail, /耳機員正在看 2 號/);
  go(ANSWERS + 1); assert.deepEqual(starts(heard), ["start-clear-2"]); until(flight, () => engineRunning(s, 1), 200, hear);
  flight.user = follower(); until(flight, atStage("askTaxi"), 900, hear); assert.deepEqual(starts(heard), ["start-clear-2", "start-ask-1", "start-clear-1"]);
});
test("the other order, a change of mind and a stop of the tractor work too", () => {
  const {s, heard, go} = pushing(); go(3); s.departure.stoppedByUser = true; selectPosition(s, "eng_mode", START); go(1); selectPosition(s, "eng_mode", NORM); go(1); assert.equal(startTalk(s), ""); go(20); assert.deepEqual(starts(heard), ["start-ask-2"]);
  selectPosition(s, "eng_mode", START); go(ANSWERS + 1); assert.deepEqual(starts(heard), ["start-ask-2", "start-ask-2", "start-clear-2"]);
  operate(s, MASTER[0]); assert.match(s.last, /注意.*1 號/); go(ANSWERS + 1); assert.equal(starts(heard).at(-1), "start-clear-1");
});
test("a flight that is opened again in the middle asks once more, and fast time or no voices change nothing", () => {
  const {flight, s, go} = pushing(); go(3); selectPosition(s, "eng_mode", START); go(1); assert.equal(startTalk(s), "asks");
  restoreDeparture(s, JSON.parse(JSON.stringify(s))); assert.equal(startTalk(s), ""); assert.equal(s.departure.stage, "pushback"); s.departure.stoppedByUser = false;
  wait(flight, 4 + ANSWERS); assert.equal(startAllowed(s), 2); flight.user = follower(); until(flight, atStage("askTaxi"), 900);
});
test("engines that are started at the stand or run already are not asked about", () => {
  const flight = readyWithApu(), {s} = flight; selectPosition(s, "eng_mode", START); operate(s, MASTER[1]); assert.ok(engineStarting(s, 1)); assert.doesNotMatch(s.last, /耳機員還沒有回報/); wait(flight, 5); assert.equal(startTalk(s), "");
  until(flight, () => engineRunning(s, 1), 200); startDeparture(s); untilPush(flight); flight.user = null; wait(flight, 4 + ANSWERS); assert.equal(startAllowed(s), 1);
});
test("he looks at that engine and gives the start signal for it, walking or standing", () => {
  const at = (engine, asked, speed = 0, stage = "pushed") => placeTugPerson(0, {stage, seconds: 3, way: 128, speed, turning: false, engine, asked}, 0, {});
  const before = at(-1, 0).heading, turn = asked => engine => ((at(engine, asked).heading - before + 540) % 360) - 180;
  assert.ok(turn(3)(1) < -40, "engine 2 is on the right of the aircraft"); assert.ok(turn(3)(0) > 5); assert.ok(Math.abs(turn(0)(1)) < .1); assert.ok(Math.abs(turn(SIGNALLED)(1)) < .1);
  for (const [engine, first] of [[1, P.circle0], [0, P.across0]]) {
    for (const asked of [6, 7.1]) {const {a, b} = at(engine, asked); assert.ok(a >= first && a < first + 4 && b >= first && b < first + 4);}
    const {arms, armed, a} = at(engine, 7, 1, "pushback"); assert.equal(arms, first); assert.ok(armed > .9 && a >= P.walk0 && a < P.walk0 + 12);
  }
  assert.equal(at(1, SIGNALLED + 1).arms, -1);
  let was = at(1, 0); for (let t = 0; t < SIGNALLED + 1; t += .05) {const now = {...at(1, t)}; assert.ok(Math.abs(now.heading - was.heading) < 9); was = now;}
});
