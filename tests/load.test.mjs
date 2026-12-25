// SPDX-License-Identifier: GPL-2.0-only
// How many passengers, bags, trolleys and kg of fuel: what the user may choose, how long it takes, and what the aircraft weighs with what is
// really on board.
import {readFileSync} from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import {advance, initialState, requestService} from "../src/sim.mjs";
import {totalFuel} from "../src/fuel-logic.mjs";
import {amountStatus} from "../src/ground-panel-logic.mjs";
import {serviceById} from "../src/ground-services.mjs";
import {phaseSeconds, secondsLeft} from "../src/ground-time-logic.mjs";
import {
  EMPTY_KG, GREATEST_KG, LOADS, LOAD_IDS, TASKS, bagsAboard, boardAll, changeLoad, initialLoad, mostOf, payloadKg
} from "../src/load-logic.mjs";
import {restoreState} from "../src/state-save-logic.mjs";
import {MASS_WITHOUT_FUEL, aircraftMass} from "../src/takeoff-speeds-logic.mjs";

const STEP = .25;
const ready = () => { const s = initialState(); s.externalPower = true; advance(s, STEP); return s; };
function run(s, until, limit = 2500) {
  for (let t = 0; t < limit; t += STEP) { if (until(s)) return t; advance(s, STEP); }
  throw Error("not reached: " + JSON.stringify(s.ground.services));
}
const gone = id => s => !s.ground.services[id], active = id => s => s.ground.services[id]?.phase === "active";
const board = s => { requestService(s, "stairs"); run(s, active("stairs")); requestService(s, "boarding"); return s; };

test("a cold aircraft is empty, and one that starts further on has everybody on board", () => {
  const s = initialState(); assert.equal(payloadKg(s), 0); assert.equal(aircraftMass(s), EMPTY_KG + totalFuel(s));
  boardAll(s); assert.equal(aircraftMass(s), MASS_WITHOUT_FUEL + totalFuel(s)); assert.equal(MASS_WITHOUT_FUEL, 58000);
});
test("without any choice the usual flight comes on board, in whole people and bags", () => {
  const s = board(ready()); for (const id of ["loadForward", "loadAft"]) requestService(s, id);
  const wasFuel = totalFuel(s); run(s, x => ["boarding", "loadForward", "loadAft"].every(id => gone(id)(x)));
  assert.deepEqual(s.load.aboard, {passengers: 144, bagsForward: 62, bagsAft: 82}); assert.equal(aircraftMass(s), MASS_WITHOUT_FUEL + wasFuel);
  for (const id of ["boarding", "loadForward", "loadAft"]) { assert.equal(s.load.ended[id], true); assert.match(requestService(s, id), /請先增加/); }
});
test("only what has come in counts for the weight, not what was chosen", () => {
  const s = board(ready()); changeLoad(s, "passengers", 1); assert.equal(payloadKg(s), 0);
  run(s, x => x.load.aboard.passengers >= 20); assert.ok(payloadKg(s) < 21 * LOADS.passengers.kg && payloadKg(s) >= 20 * LOADS.passengers.kg);
});
test("each choice has its limits and says when they are reached", () => {
  for (const id of LOAD_IDS) {
    const s = initialState(), {least, most, step, usual} = LOADS[id]; assert.equal((most - least) % step, 0, id); assert.equal((usual - least) % step, 0, id);
    for (let i = 0; i < 60; i++) changeLoad(s, id, -1); assert.equal(s.load.wanted[id], least); assert.match(changeLoad(s, id, -1), /最少/);
    for (let i = 0; i < 60; i++) changeLoad(s, id, 1); assert.equal(s.load.wanted[id], most, id); assert.match(changeLoad(s, id, 1), /最多/);
  }
});
test("no choice makes the aircraft heavier than it may be", () => {
  const s = initialState(); s.fuel.kg = [6000, 4000, 6000];
  for (let i = 0; i < 40; i++) for (const id of LOAD_IDS) changeLoad(s, id, 1);
  assert.match(changeLoad(s, "fuel", 1), /最大起飛重量/); assert.ok(mostOf(s, "fuel") <= LOADS.fuel.most);
  board(s); s.externalPower = true; for (const id of ["loadForward", "loadAft", "fuelling"]) requestService(s, id);
  run(s, x => ["boarding", "loadForward", "loadAft", "fuelling"].every(id => gone(id)(x))); assert.ok(aircraftMass(s) <= GREATEST_KG + 1, aircraftMass(s) + " kg");
});
test("more takes longer, by what one of them takes, and the countdown knows it", () => {
  const seconds = (id, load, presses) => {
    const s = id === "boarding" ? board(ready()) : ready(); if (id === "boarding") delete s.ground.services.boarding;
    for (let i = 0; i < Math.abs(presses); i++) changeLoad(s, load, Math.sign(presses)); requestService(s, id);
    const stay = s.ground.services[id], told = secondsLeft(s, serviceById(id), stay), took = run(s, gone(id)); assert.ok(Math.abs(told - took) < 15, `${id}: ${told} told, ${took} taken`);
    return took;
  };
  for (const [id, load] of [["boarding", "passengers"], ["catering", "trolleys"], ["fuelling", "fuel"]])
    assert.ok(Math.abs(seconds(id, load, 2) - seconds(id, load, 0) - 2 * LOADS[load].step * TASKS[id].each) < 1.5, id);
});
test("the panel shows the number, what it means, and which of − and ＋ changes something", () => {
  const s = ready(); assert.deepEqual(amountStatus(s, "passengers"), {text: "每位以 84 公斤計，含手提行李", value: "144 人", less: true, more: true});
  assert.equal(amountStatus(s, "fuel").value, "5,000 公斤"); assert.match(amountStatus(s, "fuel").text, /現有 6,000 公斤/); assert.match(amountStatus(s, "trolleys").text, /重量不計（示意）/);
  for (let i = 0; i < 20; i++) changeLoad(s, "trolleys", 1); assert.deepEqual([amountStatus(s, "trolleys").less, amountStatus(s, "trolleys").more], [true, false]);
  requestService(s, "catering"); const {text, less, more} = amountStatus(s, "trolleys"); assert.match(text, /正在/); assert.deepEqual([less, more], [false, false]);
});
test("a number that is being worked on stays as it is; more can be asked for afterwards", () => {
  const s = ready(); requestService(s, "catering"); assert.match(changeLoad(s, "trolleys", 1), /做完才能改/); assert.equal(s.load.wanted.trolleys, 4);
  board(s); run(s, gone("boarding")); changeLoad(s, "passengers", 1); assert.equal(s.load.ended.boarding, undefined);
  requestService(s, "boarding"); assert.equal(s.ground.services.boarding.amount, 12); run(s, gone("boarding")); assert.equal(s.load.aboard.passengers, 156);
});
test("boarding that is ended early lets in those who are on their way, and nobody vanishes", () => {
  const s = board(ready()); run(s, x => x.load.aboard.passengers >= 30); const before = s.load.aboard.passengers;
  assert.match(requestService(s, "boarding"), /已經在路上/); run(s, gone("boarding"));
  const {passengers} = s.load.aboard; assert.ok(Number.isInteger(passengers) && passengers > before + 8 && passengers < before + 16, passengers + " on board");
});
test("the stairs wait for the passengers, and the clearance waits until they sit", () => {
  const s = board(ready()); run(s, x => x.load.aboard.passengers >= 5); requestService(s, "clearance"); let last = 0;
  run(s, x => { if (x.load.aboard.passengers > last) { last = x.load.aboard.passengers; assert.ok(x.doors.L1 > .9, "the door is open while people come in"); } return x.ground.startClearance; });
  assert.ok(!s.ground.services.boarding && !s.ground.services.stairs && s.doors.L1 === 0);
});
test("nobody boards without stairs or beside a running engine", () => {
  const s = ready(); assert.match(requestService(s, "boarding"), /請先呼叫登機梯/); assert.equal(s.ground.services.boarding, undefined);
  requestService(s, "stairs"); s.engines[0].phase = "idle"; s.engines[0].n1 = 19; s.engines[0].n2 = 60; assert.match(requestService(s, "boarding"), /引擎運轉中/);
});
test("half a load is kept over a reload, and one from an older page still opens", () => {
  const s = board(ready()); run(s, x => x.load.aboard.passengers >= 50); changeLoad(s, "bags", 1);
  const kept = () => JSON.parse(JSON.stringify(s)), {state, dropped} = restoreState(kept()); assert.deepEqual(dropped, []);
  assert.deepEqual(state.load, s.load); assert.equal(state.ground.services.boarding.amount, 144);
  const old = kept(); delete old.load; delete old.ground.services.stairs.amount; const from = restoreState(old); assert.deepEqual(from.state.load, initialLoad(), "at the stand it is still to be loaded");
});
test("the rate of one bag is that of the loose loading in the time table", () => {
  const stay = {phase: "active", amount: 62}; assert.ok(Math.abs(phaseSeconds(serviceById("loadForward"), stay) - 344) < .5); assert.equal(bagsAboard({load: initialLoad()}), 0);
});

test("the manual has the numbers that can be chosen", () => {
  const manual = readFileSync(new URL("../docs/MANUAL.zh-TW.md", import.meta.url), "utf8"), tell = n => n.toLocaleString("en-US");
  for (const id of ["passengers", "bags", "trolleys", "fuel"]) {
    const {usual, unit, least, most} = LOADS[id];
    assert.ok(manual.includes(`| ${tell(usual)} ${unit} | ${tell(least)}–${tell(most)} |`), id);
  }
});
