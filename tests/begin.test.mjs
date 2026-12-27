// SPDX-License-Identifier: GPL-2.0-only
// Beginning a flight further on than at the cold aircraft: what the aircraft, the crews and the voices are like there, and that it goes on.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {BEGINNINGS, COLD, NOT_THERE, beginText, beginningById, failText, restartText} from "../src/begin-list-logic.mjs";
import {MADE, createBeginning} from "../src/begin-state-logic.mjs";
import {parkedAirframe, writeAirframe} from "../src/airframe-logic.mjs";
import {seated} from "../src/cabin-door-logic.mjs";
import {cabinReported} from "../src/cabin-report-logic.mjs";
import {CHECKLISTS, checkNow} from "../src/checklist-read-logic.mjs";
import {MOTION_STEP, SYSTEM_STEP, newClock, skip} from "../src/clock-logic.mjs";
import {createCrewTalk} from "../src/crew-talk-logic.mjs";
import {STAGES, advanceDeparture, openNeeds, startDeparture} from "../src/departure-logic.mjs";
import {doorsClosed} from "../src/doors-logic.mjs";
import {busSource} from "../src/electrical-logic.mjs";
import {engineRunning, engineTurning} from "../src/engine-logic.mjs";
import {closingText, nextStep, stepList} from "../src/guide.mjs";
import {crewAtStand} from "../src/ground-logic.mjs";
import {irNavigates} from "../src/inertial-logic.mjs";
import {LOADS} from "../src/load-logic.mjs";
import {advanceMotion, arrivedAt, inTakeoff, onStand} from "../src/motion-logic.mjs";
import {PRESETS} from "../src/sky-logic.mjs";
import {advance, initialState, selectPosition} from "../src/sim.mjs";
import {packSave, restoreState} from "../src/state-save-logic.mjs";
import {partDone} from "../src/tablet-checklist-logic.mjs";
import {createTowerTalk} from "../src/tower-logic.mjs";
import {atWork, toCall} from "../src/turnaround-logic.mjs";

const make = (id, options) => { const one = createBeginning(id, options); assert.equal(one.run(), true); return one.state; };
const there = Object.fromEntries(MADE.map(id => [id, make(id)])), at = id => structuredClone(there[id]);
/** Time passes as on the page; user(s): what somebody does each quarter of a second. */
function wait(s, seconds, user = () => {}) {
  const clock = newClock(), steps = {motion: t => { advanceMotion(s, t); }, system: t => { advance(s, t); advanceDeparture(s, t); user(s); }};
  for (let t = 0; t < seconds; t += MOTION_STEP) skip(clock, MOTION_STEP, steps);
}
const bothRun = s => engineRunning(s, 0) && engineRunning(s, 1);

test("the cold aircraft is the first choice and stays what it was", () => {
  assert.equal(BEGINNINGS[0].id, COLD);
  assert.deepEqual(BEGINNINGS.map(({id}) => id), [COLD, ...MADE]);
  assert.deepEqual(make(COLD), initialState());
  assert.equal(beginningById("nonsense").id, COLD);
  assert.throws(() => createBeginning("nonsense"));
  for (const {id, label} of BEGINNINGS) {
    assert.ok(label.length <= 4, label + " has to fit beside three others on a narrow phone");
    assert.match(beginText(id), new RegExp("^從" + label)); assert.match(restartText(id), new RegExp(label + "$"));
  }
});
test("boarding is complete: everybody and everything is on board, and the guide goes on from there", () => {
  const s = at("boarded"), {aboard, wanted} = s.load, step = nextStep(s);
  assert.ok(onStand(s) && seated(s)); assert.deepEqual([toCall(s), atWork(s)], [[], []]);
  assert.deepEqual([aboard.passengers, aboard.bagsForward + aboard.bagsAft, aboard.trolleys, aboard.fuel], [wanted.passengers, wanted.bags, wanted.trolleys, wanted.fuel]);
  assert.equal(wanted.passengers, LOADS.passengers.usual);
  assert.ok(s.fuel.kg.reduce((a, b) => a + b) > 10999, "the fuel of the truck is in the tanks");
  assert.ok([0, 1, 2].every(i => irNavigates(s, i)), "aligned while they boarded"); assert.equal(busSource(s, 0), "EXT");
  assert.ok(!engineTurning(s, 0) && !engineTurning(s, 1) && !s.ground.startClearance && !s.beacon);
  assert.ok(step && !step.waiting, "there is something to do at once"); assert.ok(stepList(s).slice(0, step.index).every(({done}) => done), "nothing before it is left");
});
test("ready for the push-back: the guide and the departure ask for nothing more, and one press sets out", () => {
  const s = at("push");
  assert.ok(onStand(s)); assert.equal(nextStep(s), null); assert.equal(closingText(s), ""); assert.deepEqual(openNeeds(s), []);
  assert.ok(doorsClosed(s) && s.ground.startClearance && s.parkingBrake && s.departure.chocks); assert.equal(crewAtStand(s), "");
  assert.deepEqual(s.ground.services, {}, "every vehicle has gone"); assert.equal(s.externalConnected, false); assert.equal(busSource(s, 0), "APU"); assert.equal(s.apuBleed, true);
  assert.deepEqual([s.load.aboard.passengers, s.load.ended.boarding], [LOADS.passengers.usual, true]); assert.ok(partDone(s, 0), "the first part of the checklist on the tablet");
  wait(s, 60); assert.equal(s.departure.stage, "parked", "nothing sets out by itself");
  startDeparture(s); assert.notEqual(s.departure.stage, "parked");
});
test("at the head of the runway: both engines run, all is done that belongs before, and it stands", () => {
  const s = at("runway"), last = CHECKLISTS.at(-1);
  assert.ok(arrivedAt(s, "lineUp") && bothRun(s)); assert.equal(s.motion.groundSpeed, 0); assert.ok(Math.abs(s.motion.v) < .1, "on the centre line");
  assert.deepEqual(openNeeds(s), []); assert.deepEqual([busSource(s, 0), busSource(s, 1), s.apuMaster, s.apuBleed, s.engineMode], ["GEN1", "GEN2", false, false, 0]);
  assert.ok(s.flaps > 0 && s.exteriorLights.strobe === 2 && s.exteriorLights.nose === 1 && s.exteriorLights.turnoff && s.beacon); assert.deepEqual(s.exteriorLights.landing, [0, 0], "only after the clearance");
  assert.deepEqual([s.departure.check.id, s.departure.check.at, s.departure.check.bad], [last.id, last.items.length, undefined], "read and answered, not left to somebody"); assert.equal(checkNow(s).at, last.items.length);
  assert.ok(s.fuel.used.every(kg => kg > 20 && kg < 200), "the way there has cost fuel"); assert.equal(s.departure.tug, "away");
});
test("from the runway no take-off begins before the user has done something; then it does", () => {
  const idle = at("runway"); wait(idle, 180); assert.ok(!inTakeoff(idle) && idle.motion.groundSpeed === 0 && idle.departure.stage === "lineUp"); assert.ok(openNeeds(idle).length > 0);
  const s = at("runway"); wait(s, 60, now => { const need = openNeeds(now).find(({control}) => control); if (need) selectPosition(now, need.control, need.position); });
  assert.ok(inTakeoff(s) && s.motion.groundSpeed > 20, s.departure.stage);
});
test("a beginning that is not reached says what it waits for, and that this is no question of the network", () => {
  const stuck = createBeginning("boarded"); Object.defineProperty(stuck.state.batteries, 0, {get: () => false, set() {}}); // a button that does nothing
  assert.throws(() => stuck.run(), error => { assert.match(failText(error), /^到不了這個起點，卡在「.+」。可以先選「冷艙」。$/); return true; });
  assert.equal(failText(Error("404")), NOT_THERE);
});
test("every weather can be begun in", () => {
  for (const weather of [...Object.keys(PRESETS), "fog"]) assert.equal(make("runway", {weather}).departure.conditions.id, weather);
});
test("what is past is not said again, and what comes is", () => {
  const first = (create, s) => create().next(s, {free: true, seconds: .25})?.id ?? null;
  for (const id of MADE) assert.equal(first(createTowerTalk, at(id)), null, id + ": the clearance was given before");
  assert.equal(first(createCrewTalk, at("runway")), null);
  // The question about the doors is open as long as the departure says so: see asksToClose() of cabin-door-logic.mjs. Ready for the push-back they are shut, and nobody asks.
  assert.equal(first(createCrewTalk, at("boarded")), "crew-may-close");
  assert.equal(first(createCrewTalk, at("push")), null);
  const s = at("runway"), tower = createTowerTalk(), heard = []; wait(s, 30, now => { const item = tower.next(now, {free: true}); if (item) heard.push(item.id); });
  assert.deepEqual(heard, ["tower-takeoff-answer"], "the clearance for the take-off, once");
});
test("nobody speaks at the stand before the push-back is asked for", () => {
  const s = at("push"), talks = [createCrewTalk(), createTowerTalk()], heard = [];
  wait(s, 60, now => { for (const talk of talks) { const item = talk.next(now, {free: true, seconds: SYSTEM_STEP}); if (item) heard.push(item.id); } });
  assert.deepEqual(heard, []);
});
test("no engine is started before the headset person has answered, and the cabin has reported ready", () => {
  const one = createBeginning("runway"), asked = new Set(); let early = 0;
  while (!one.run((left => () => left-- > 0)(1))) { const {start} = one.state.departure; if (start.engine >= 0) asked.add(start.engine); early += start.early; }
  assert.deepEqual([...asked], [1, 0]); assert.equal(early, 0); assert.ok(cabinReported(one.state));
});
test("the parts seen outside belong to the beginning before the first picture writes them", () => {
  for (const id of MADE) assert.deepEqual(there[id].airframe, writeAirframe(parkedAirframe(), there[id], Infinity), id);
});
test("a flight that was begun further on can be kept: nothing of it is dropped", () => {
  for (const id of MADE) {
    const {state, dropped} = restoreState(JSON.parse(JSON.stringify(packSave({state: at(id)}, 1).state)));
    assert.deepEqual(dropped, [], id); assert.deepEqual(state.load, there[id].load); assert.deepEqual(state.inertial, there[id].inertial); assert.deepEqual(state.fuel, there[id].fuel);
  }
});
test("made in small pieces it is the same aircraft, and there is a pause after each quarter of a second of the flight", () => {
  const one = createBeginning("runway"); let calls = 0;
  while (!one.run(() => ++calls % 500 !== 0)) assert.ok(one.seconds < 1e4);
  assert.deepEqual(one.state, there.runway); assert.ok(calls >= one.seconds / SYSTEM_STEP);
});
test("the way there follows the rules and names no stage of the departure, so that a new one is taken in", () => {
  const source = fs.readFileSync(new URL("../src/begin-state-logic.mjs", import.meta.url), "utf8").replace('arrivedAt(s, "lineUp")', ""); // a place on the way, see routeGoal()
  for (const {id} of STAGES.slice(1)) assert.doesNotMatch(source, new RegExp('"' + id + '"'), id);
});
