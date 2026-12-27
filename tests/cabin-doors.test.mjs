// SPDX-License-Identifier: GPL-2.0-only
// The end of the boarding: the purser asks, the captain, who is the user, agrees, the door shuts, and then the stairs leave. In this order on every way there.
import test from "node:test";
import assert from "node:assert/strict";
import {createCrewTalk} from "../src/crew-talk-logic.mjs";
import {createTower} from "../src/tower.mjs";
import {advanceDeparture, startDeparture} from "../src/departure-logic.mjs";
import {departureView, saidNow} from "../src/departure-view-logic.mjs";
import {nextStep} from "../src/guide.mjs";
import {boardAll} from "../src/load-logic.mjs";
import {advance, initialState, operateDoor, requestService} from "../src/sim.mjs";
import {restoreState} from "../src/state-save-logic.mjs";
import {PURSER_CLOSES, asksToClose} from "../src/cabin-door-logic.mjs";
import {onGroundPower, run, withoutCable} from "./aircraft-kit.mjs";
import {readyWithApu} from "./motion-kit.mjs";

/** The stairs are at the open door, everybody has come and sits. */
function boarded(s = onGroundPower()) {
  requestService(s, "stairs"); run(s, 150); assert.equal(s.doors.L1, 1); assert.equal(s.ground.services.stairs.phase, "active");
  return boardAll(s);
}
/** What happens, in order: the words as they become due, the door, the stairs. */
function watch(s, seconds, each = () => {}) {
  const talk = createCrewTalk(), order = [], once = (id, is) => {if (is && !order.includes(id)) order.push(id);};
  const look = () => {
    const item = talk.next(s, {free: true, seconds: .25}); for (const {id} of item?.lines ?? []) order.push(id);
    once("door", s.doorTargets.L1 === 0); once("stairs", !s.ground.services.stairs || s.ground.services.stairs.phase === "leaving");
  };
  look();
  for (let t = 0; t < seconds; t += .25) {each(s, t); look(); advance(s, .25); advanceDeparture(s, .25);}
  return order;
}
const after = (order, ...ids) => assert.deepEqual(order.filter(id => ids.includes(id)), ids, order.join());

test("the guide's way: the step is the purser's question, pressing it is the captain's answer, then the door shuts and then the stairs leave", () => {
  const s = boarded(withoutCable(readyWithApu().s)); assert.ok(asksToClose(s));
  const step = nextStep(s); assert.equal(step.service, "clearance"); assert.ok(step.text.startsWith(PURSER_CLOSES), step.text);
  const order = watch(s, 60, (_, t) => {if (t === 20) assert.match(requestService(s, "clearance"), /^機長：「.*關艙門/);});
  after(order, "cabin-may-close", "cabin-close", "door", "stairs"); assert.equal(asksToClose(s), false);
});
test("the door does not move before the words are over", () => {
  const s = boarded(); requestService(s, "clearance"); run(s, 5); assert.equal(s.doorTargets.L1, 1); assert.equal(s.ground.services.stairs.phase, "active"); assert.match(s.ground.services.clearance.wait, /座艙長/);
  run(s, 5); assert.equal(s.doorTargets.L1, 0); run(s, 120); assert.equal(s.ground.startClearance, true);
});
test("who begins the push-back at once hears the same order, and the words are not said a second time", () => {
  const s = boarded(readyWithApu().s);
  after(watch(s, 60, (_, t) => {if (t === 1) startDeparture(s); if (t === 2) {assert.equal(s.departure.stage, "clearing"); assert.match(departureView(s).detail + saidNow(s), /機長：「.*關艙門/);}}), "cabin-may-close", "cabin-close", "door", "stairs");
  const shut = readyWithApu().s; startDeparture(shut); assert.equal(saidNow(shut), "", "the doors are shut already"); assert.ok(!watch(shut, 5).includes("cabin-close"));
});
test("who asks for the clearance while people still come up: they sit first, the purser asks, the captain answers", () => {
  const s = onGroundPower(); requestService(s, "stairs"); run(s, 150); requestService(s, "boarding"); run(s, 60); requestService(s, "clearance"); assert.ok(s.ground.services.boarding);
  assert.equal(asksToClose(s), false); after(watch(s, 300), "cabin-may-close", "cabin-close", "door", "stairs"); assert.equal(s.ground.startClearance, true);
});
test("a flight that is opened again in the middle goes on in the same order, and one from an older page too", () => {
  const s = boarded(); requestService(s, "clearance"); run(s, 3); const {state} = restoreState(JSON.parse(JSON.stringify(s)));
  assert.equal(state.doorTargets.L1, 1); assert.ok(run(state, 130)); assert.equal(state.ground.startClearance, true); assert.equal(state.ground.services.stairs, undefined);
  const old = JSON.parse(JSON.stringify(boarded(readyWithApu().s))); old.departure.stage = "clearing"; // older pages had sent nobody away yet
  const from = restoreState(old).state; after(watch(from, 60), "cabin-close", "door", "stairs");
  const shut = JSON.parse(JSON.stringify(s)); shut.doorTargets.L1 = 0; shut.ground.services.clearance.progress = 0; const late = restoreState(shut).state; assert.ok(!watch(late, 60).includes("cabin-close"), "the door shuts already");
});
test("without anybody on board nobody asks, without an open door nobody speaks, and a cancelled check shuts nothing", () => {
  const empty = onGroundPower(); requestService(empty, "stairs"); run(empty, 150); assert.equal(asksToClose(empty), false);
  after(watch(empty, 40, (_, t) => {if (t === 1) requestService(empty, "clearance");}), "cabin-close", "door", "stairs");
  const shut = initialState(); assert.doesNotMatch(requestService(shut, "clearance"), /機長/); run(shut, 21); assert.equal(shut.ground.startClearance, true);
  const cancelled = boarded(); requestService(cancelled, "clearance"); run(cancelled, 3); requestService(cancelled, "clearance"); run(cancelled, 60); assert.equal(cancelled.doorTargets.L1, 1); assert.ok(asksToClose(cancelled), "she still waits for an answer");
});
test("a cargo door and a vehicle need no word of the purser", () => {
  const s = boarded(); operateDoor(s, "cargoFwd"); run(s, 60); assert.ok(s.doors.cargoFwd > .9); requestService(s, "clearance"); run(s, .25); assert.equal(s.doorTargets.cargoFwd, 0); assert.equal(s.doorTargets.L1, 1);
});
test("without an open door the purser has nothing to ask, whatever is pressed next", () => {
  const {s} = readyWithApu(); assert.equal(s.doorTargets.L1, 0); assert.equal(asksToClose(s), false); assert.doesNotMatch(departureView(s).detail, /艙門/); startDeparture(s); assert.equal(asksToClose(s), false);
});
/** The page with its one player, which somebody else holds from `from` to `to`, seconds; a line of the crew takes `line` seconds. */
function page(s, {from, to, pressed, seconds = 90, line = 2.5, hurry = false, hidden = false}) {
  let now = 0, until = 0; const order = [], once = id => order.includes(id) || order.push(id);
  const player = {get playing() {return now < until ? "crew" : now >= from && now < to ? "another" : null;}, play({lines}) {assert.equal(this.playing, null, "nobody talks over another voice"); order.push(...lines.map(({id}) => id)); until = now + lines.length * line;}};
  const tower = createTower({player}); tower.tick(s, hurry, hidden, .25);
  for (; now < seconds; now += .25) {
    if (now === pressed) requestService(s, "clearance"); if (s.doorTargets.L1 === 0) once("door"); if (!s.ground.services.stairs || s.ground.services.stairs.phase === "leaving") once("stairs");
    advance(s, .25); advanceDeparture(s, .25); tower.tick(s, hurry, hidden, .25);
  }
  return order;
}
test("while another voice is heard the doors wait for the captain's answer, and for a question that could not be said yet", () => {
  after(page(boarded(), {from: 10, to: 37, pressed: 11}), "cabin-may-close", "cabin-close", "door", "stairs"); // as long as the clearance on the radio
  const both = page(boarded(), {from: 0, to: 12, pressed: 2}); after(both, "cabin-may-close", "cabin-close", "door", "stairs"); assert.ok(!both.includes("cabin-stand-by"), "nobody is asked for patience any more");
});
test("nobody waits for words for ever: a player that is never free, fast time and a hidden page shut the doors as well", () => {
  after(page(boarded(), {from: 10, to: Infinity, pressed: 11}), "cabin-may-close", "door", "stairs");
  for (const how of [{hurry: true}, {hidden: true}]) {const s = boarded(); page(s, {from: 0, to: Infinity, pressed: 1, seconds: 15, ...how}); assert.equal(s.doorTargets.L1, 0, "without any delay");}
  const s = boarded(); page(s, {from: 0, to: Infinity, pressed: 1, seconds: 15}); assert.equal(s.doorTargets.L1, 1); assert.match(saidNow(s), /機長：「.*關艙門/, "who hears nothing reads it");
  const {state} = restoreState(JSON.parse(JSON.stringify(s))); run(state, 15); assert.equal(state.doorTargets.L1, 0, "opened again, nobody speaks");
});
