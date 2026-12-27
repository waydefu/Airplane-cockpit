// SPDX-License-Identifier: GPL-2.0-only
// Before the take-off: the report of the purser, the call to the cabin, and who is to be called next on the radio.
import test from "node:test";
import assert from "node:assert/strict";
import {FOOT} from "../src/air-logic.mjs";
import {createCrewTalk} from "../src/crew-talk-logic.mjs";
import {openNeeds, startDeparture} from "../src/departure-logic.mjs";
import {restoreDeparture} from "../src/departure-save-logic.mjs";
import {departureView, saidNow} from "../src/departure-view-logic.mjs";
import {handover} from "../src/handover-logic.mjs";
import {setWeather} from "../src/departure-logic.mjs";
import {HANDOVERS} from "../src/tower-calls.mjs";
import {createTowerTalk} from "../src/tower-logic.mjs";
import {ourRoute} from "../src/tow-route-logic.mjs";
import {atStage, readyWithApu, until, wait} from "./motion-kit.mjs";

/** Listens to everybody; free(s): whether nobody else speaks. */
function listen(s) {
  const crew = createCrewTalk(), tower = createTowerTalk(), heard = [];
  crew.next(s, {free: true}); tower.next(s, {free: true});
  return {heard, hear: () => {for (const talk of [crew, tower]) {const item = talk.next(s, {free: true, seconds: .25}); if (item) heard.push({id: item.id, stage: s.departure.stage, way: s.motion.way, feet: s.motion.height / FOOT, seconds: s.departure.seconds, lines: item.lines.map(({id}) => id)});}}};
}
const taxiing = () => {const flight = readyWithApu(); startDeparture(flight.s); until(flight, atStage("taxi"), 1800); return flight;};

test("the purser reports on the way, the captain answers and later calls the cabin; ground and tower hand the aircraft on", () => {
  const flight = taxiing(), {s} = flight, {heard, hear} = listen(s), shown = []; until(flight, atStage("over"), 1800, () => {hear(); const said = saidNow(s); if (said && said !== shown.at(-1)) shown.push(said);});
  const at = id => heard.find(row => row.id === id), order = heard.map(({id}) => id);
  assert.deepEqual(at("crew-cabin-ready").lines, ["cabin-ready", "cabinready-2"]); assert.equal(at("crew-cabin-ready").stage, "taxi"); assert.equal(at("crew-liningup-1").stage, "liningUp");
  const {hold} = ourRoute().route; assert.ok(at("tower-toTower").way > hold - 160 && at("tower-toTower").way < hold - 100); assert.ok(at("tower-toApproach").feet >= 1000 && at("tower-toApproach").feet < 1300);
  const wanted = ["crew-cabin-ready", "tower-toTower", "tower-lineUp-ask", "tower-lineUp-answer", "crew-liningup-1", "tower-takeoff-answer", "crew-fly-thrustSet", "crew-fly-hundred", "tower-toApproach"];
  assert.deepEqual(order.filter(id => wanted.includes(id)), wanted, "each once and in this order");
  for (const words of [/座艙長.*客艙準備好起飛/, /機長：「收到/, /地面席.*松山塔台/, /機長.*客艙組員/, /塔台.*近場台/]) assert.equal(shown.filter(text => words.test(text)).length, 1, words + " is shown to whoever hears nothing");
  assert.ok(shown.every(text => !/\d{3}\.\d/.test(text)), "no frequency");
});
test("without the report nobody asks for the runway, and it always comes, also after the flight was opened again there", () => {
  const flight = taxiing(), {s} = flight; until(flight, atStage("holding"), 900); assert.ok(s.departure.cabin >= 0, "it came on the way");
  for (const said of [false, true]) {
    restoreDeparture(s, JSON.parse(JSON.stringify(s))); assert.equal(s.departure.stage, "holding"); assert.equal(s.departure.cabin, -1);
    if (said) {s.departure.stoppedByUser = false; until(flight, atStage("askLineUp"), 20);} else {assert.ok(openNeeds(s).some(({text}) => /座艙長/.test(text))); assert.match(departureView(s).detail, /座艙長/); wait(flight, 1); assert.equal(s.departure.stage, "holding");}
  }
});
test("opened again after the runway was asked for, the report counts as given: it is not said after the clearance, and only the call to the cabin comes", () => {
  for (const stage of ["askLineUp", "liningUp"]) for (const older of [false, true]) {
    const flight = taxiing(), {s} = flight; until(flight, atStage(stage), 900); const raw = JSON.parse(JSON.stringify(s)); if (older) delete raw.departure.cabin;
    restoreDeparture(s, raw); assert.equal(s.departure.stage, stage); assert.ok(s.departure.cabin >= 0, stage + " without its report"); assert.doesNotMatch(saidNow(s), /座艙長/);
    s.departure.stoppedByUser = false; const {heard, hear} = listen(s); until(flight, atStage("lineUp"), 400, hear); const order = heard.map(({id}) => id);
    assert.ok(!order.includes("crew-cabin-ready")); assert.ok(order.includes("crew-liningup-1"));
    restoreDeparture(s, JSON.parse(JSON.stringify(s))); assert.ok(s.departure.cabin >= 0, "on the runway too");
  }
});
test("in the taxiing too a flight that is opened again hears it once more", () => {
  const flight = taxiing(), {s} = flight; wait(flight, 20); restoreDeparture(s, JSON.parse(JSON.stringify(s))); s.departure.stoppedByUser = false; wait(flight, 55); assert.equal(s.departure.cabin, -1); wait(flight, 10); assert.ok(s.departure.cabin >= 0);
  until(flight, atStage("lineUp"), 900);
});
test("a flight that ends in low clouds is not handed on any more, and nothing is said before the lift-off", () => {
  const flight = readyWithApu(), {s} = flight; setWeather(s.departure, "fog"); startDeparture(s); until(flight, atStage("takeoff"), 1800); let handed = false;
  assert.equal(handover(s), ""); until(flight, atStage("over"), 400, () => {handed ||= handover(s) !== "";}); assert.equal(handed, false);
});
test("whoever is handed on says whom he calls, and nobody names a frequency", () => {
  for (const {answer: [said, back]} of Object.values(HANDOVERS)) {
    const station = said.cues[0].en.match(/contact (.*)\./)[1]; assert.ok(back.cues[0].en.includes(station)); assert.equal(back.role, "pilot"); assert.doesNotMatch(said.cues[0].en + back.cues[0].en, /decimal|\d\.\d/);
  }
});
