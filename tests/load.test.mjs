// SPDX-License-Identifier: GPL-2.0-only
// How many passengers, bags, trolleys and kg of fuel: what the user may choose, how long it takes, and what the aircraft weighs with what is
// really on board.
import {readFileSync} from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import {advance, initialState, operate, requestService, selectPosition} from "../src/sim.mjs";
import {totalFuel} from "../src/fuel-logic.mjs";
import {amountStatus, serviceStatus} from "../src/ground-panel-logic.mjs";
import {buildGroundPanel} from "../src/ground-panel.mjs";
import {openNeeds} from "../src/departure-logic.mjs";
import {finishedText} from "../src/waits-logic.mjs";
import {atWork, toCall, workingText} from "../src/turnaround-logic.mjs";
import {nextStep} from "../src/guide.mjs";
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
/** As a save of the time when the passengers could be called together with the stairs. */
const early = s => { requestService(s, "stairs"); s.ground.services.boarding = {...s.ground.services.stairs, amount: 144}; return s; };
const board = s => { requestService(s, "stairs"); run(s, active("stairs")); requestService(s, "boarding"); return s; };

test("a cold aircraft is empty, and one that starts further on has everybody on board", () => {
  const s = initialState(); assert.equal(payloadKg(s), 0); assert.equal(aircraftMass(s), EMPTY_KG + totalFuel(s));
  boardAll(s); assert.equal(aircraftMass(s), MASS_WITHOUT_FUEL + totalFuel(s)); assert.equal(MASS_WITHOUT_FUEL, 58000);
});
test("without any choice the usual flight comes on board, in whole people and bags", () => {
  const s = board(ready()); for (const id of ["loadForward", "loadAft"]) requestService(s, id);
  const wasFuel = totalFuel(s); run(s, x => ["boarding", "loadForward", "loadAft"].every(id => gone(id)(x)));
  assert.deepEqual(s.load.aboard, {passengers: 144, bagsForward: 62, bagsAft: 82, trolleys: 0, fuel: 0}); assert.equal(aircraftMass(s), MASS_WITHOUT_FUEL + wasFuel);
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
  const s = ready(); assert.deepEqual(amountStatus(s, "passengers"), {text: "機上 0 人，每位 84 公斤", value: "144 人", less: true, more: true});
  assert.equal(amountStatus(s, "fuel").value, "5,000 公斤"); assert.match(amountStatus(s, "fuel").text, /現有 6,000 公斤/); assert.match(amountStatus(s, "trolleys").text, /重量不計（示意）/);
  for (let i = 0; i < 20; i++) changeLoad(s, "trolleys", 1); assert.deepEqual([amountStatus(s, "trolleys").less, amountStatus(s, "trolleys").more], [true, false]);
  requestService(s, "catering"); const {text, less, more} = amountStatus(s, "trolleys"); assert.match(text, /作業中/); assert.deepEqual([less, more], [false, false]);
});
test("a number that is being worked on stays as it is; more can be asked for afterwards", () => {
  const s = ready(); requestService(s, "catering"); assert.match(changeLoad(s, "trolleys", 1), /做完才能改/); assert.equal(s.load.wanted.trolleys, 4);
  board(s); run(s, gone("boarding")); changeLoad(s, "passengers", 1); assert.equal(s.load.ended.boarding, undefined);
  requestService(s, "boarding"); assert.equal(s.ground.services.boarding.amount, 12); run(s, gone("boarding")); assert.equal(s.load.aboard.passengers, 156);
});
test("boarding that is ended early lets in those who are on their way, and nobody vanishes", () => {
  const s = board(ready()); run(s, x => x.load.aboard.passengers >= 30); const before = s.load.aboard.passengers;
  assert.match(requestService(s, "boarding"), /已經在路上/); run(s, gone("boarding"));
  const {passengers} = s.load.aboard; assert.ok(Number.isInteger(passengers) && passengers > before && passengers < before + 24, passengers + " on board"); assert.equal(passengers % 12, 0, "a group that has begun to get off comes in as a whole");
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
test("nobody and nothing that is on board already can be chosen away", () => {
  const s = boardAll(initialState()); assert.match(changeLoad(s, "passengers", -1), /最少 144 人.*已經有 144 人/); assert.equal(s.load.wanted.passengers, 144); assert.equal(amountStatus(s, "passengers").less, false);
  changeLoad(s, "passengers", 1); assert.equal(amountStatus(s, "passengers").less, true); changeLoad(s, "passengers", -1); assert.equal(s.load.wanted.passengers, 144);
  // Each hold keeps what it has: after 62 bags in front none can be taken from the share of the front.
  for (const [load, aboard, least] of [["bags", {bagsForward: 62, bagsAft: 0}, 144], ["bags", {bagsForward: 0, bagsAft: 41}, 72], ["passengers", {passengers: 36}, 36], ["passengers", {passengers: 37}, 48], ["trolleys", {trolleys: 3}, 3], ["fuel", {fuel: 2300}, 2500]]) {
    const some = initialState(); Object.assign(some.load.aboard, aboard); for (let i = 0; i < 60; i++) changeLoad(some, load, -1);
    assert.equal(some.load.wanted[load], least, load + " " + JSON.stringify(aboard)); for (const id of Object.keys(TASKS)) assert.ok(TASKS[id].load !== load || TASKS[id].open(some) >= 0);
  }
  // An older page may have kept less than is on board: that is said, and one press puts it right.
  const old = boardAll(initialState()); old.load.wanted.passengers = 132; assert.match(changeLoad(old, "passengers", -1), /最少 144 人/); assert.equal(old.load.wanted.passengers, 144);
});
test("those who are still coming in after an early end count too: the number waits for them", () => {
  const s = board(ready()); run(s, x => x.load.aboard.passengers >= 30); requestService(s, "boarding"); assert.match(changeLoad(s, "passengers", -1), /還在路上/); assert.equal(amountStatus(s, "passengers").less, false);
  run(s, x => x.ground.services.boarding.next === "leaving" || x.ground.services.boarding.phase === "leaving"); for (let i = 0; i < 30; i++) changeLoad(s, "passengers", -1);
  run(s, gone("boarding")); assert.equal(s.load.wanted.passengers, s.load.aboard.passengers);
});
test("half a load is kept over a reload, and one from an older page still opens", () => {
  const s = board(ready()); run(s, x => x.load.aboard.passengers >= 50); changeLoad(s, "bags", 1);
  const kept = () => JSON.parse(JSON.stringify(s)), {state, dropped} = restoreState(kept()); assert.deepEqual(dropped, []);
  assert.deepEqual(state.load, s.load); assert.equal(state.ground.services.boarding.amount, 144);
  const old = kept(); delete old.load; delete old.ground.services.stairs.amount; const from = restoreState(old); assert.deepEqual(from.state.load, initialLoad(), "at the stand it is still to be loaded");
});
test("the rate of one bag is that of the loose loading in the time table", () => {
  const stay = {phase: "active", amount: 62}; assert.ok(Math.abs(phaseSeconds(serviceById("loadForward"), stay) - 385) < .5); assert.equal(bagsAboard({load: initialLoad()}), 0);
});

test("the manual has the numbers that can be chosen", () => {
  const manual = readFileSync(new URL("../docs/MANUAL.zh-TW.md", import.meta.url), "utf8"), tell = n => n.toLocaleString("en-US");
  for (const id of ["passengers", "bags", "trolleys", "fuel"]) {
    const {usual, unit, least, most} = LOADS[id];
    assert.ok(manual.includes(`| ${tell(usual)} ${unit} | ${tell(least)}–${tell(most)} |`), id);
  }
});

test("the passengers are asked for by the purser once the stairs are there, and fuel together with them is allowed, with a word", () => {
  const s = ready(); assert.match(requestService(s, "boarding"), /請先呼叫登機梯/); requestService(s, "stairs");
  assert.match(requestService(s, "boarding"), /還沒靠妥/); assert.equal(s.ground.services.boarding, undefined); assert.doesNotMatch(serviceStatus(s, "boarding").text, /可以登機嗎/);
  run(s, active("stairs")); assert.match(serviceStatus(s, "boarding").text, /座艙長：「.*可以登機嗎？」/); assert.equal(serviceStatus(s, "boarding").action, "可以登機");
  assert.doesNotMatch(requestService(s, "boarding"), /另外申請/); assert.match(requestService(s, "fuelling"), /另外申請.*消防車待命（示意）/); assert.ok(s.ground.services.fuelling);
  const other = ready(); requestService(other, "stairs"); run(other, active("stairs")); assert.doesNotMatch(requestService(other, "fuelling"), /另外申請/);
  assert.match(requestService(other, "boarding"), /另外申請.*消防車待命（示意）/); run(other, gone("boarding")); assert.equal(other.load.aboard.passengers, 144);
});
// ---- what a review found ----
test("the end of boarding has its own words, and nobody is said to sit who has not come", () => {
  const s = board(ready()); run(s, gone("boarding")); assert.equal(finishedText(s, "boarding"), "旅客都坐好了");
  const none = early(ready()); const told = [];
  run(none, x => x.ground.services.boarding.next === "active"); told.push(requestService(none, "boarding"), serviceStatus(none, "boarding").text);
  while (none.ground.services.boarding) if (advance(none, STEP)) told.push(none.last);
  assert.equal(none.load.aboard.passengers, 0); assert.doesNotMatch(told.join(), /入座|坐好/); assert.match(told.join(), /還沒開始就取消/); assert.equal(finishedText(none, "boarding"), "旅客登機已取消");
});
test("more that is chosen while a crew leaves is asked for once it has gone, and nothing is locked meanwhile", () => {
  for (const [id, load, seats] of [["fuelling", "fuel"], ["catering", "trolleys"], ["loadAft", "bags"], ["boarding", "passengers", true]]) {
    const s = seats ? board(ready()) : ready(); if (!seats) requestService(s, id); const {step, usual} = LOADS[load];
    run(s, x => x.ground.services[id]?.phase === "leaving"); const wanted = s.load.wanted[load]; assert.match(changeLoad(s, load, 1), /→/, id); assert.equal(s.load.wanted[load], wanted + step);
    assert.deepEqual([amountStatus(s, load).less, amountStatus(s, load).more], [true, true], id); assert.doesNotMatch(amountStatus(s, load).text, /作業中/);
    if (!seats) assert.ok(!atWork(s).includes(id), id); assert.equal(/入座中/.test(workingText(s)), !!seats, id); assert.ok(!toCall(s).includes(id));
    run(s, gone(id)); assert.ok(toCall(s).includes(id), id); assert.deepEqual(s.load.again, {});
    requestService(s, id); if (id !== "loadAft") assert.equal(s.ground.services[id].amount, step, id + " brings the difference");
    run(s, gone(id)); if (load !== "bags") assert.equal(s.load.aboard[load], usual + step, id); assert.ok(!toCall(s).includes(id));
  }
});
test("boarding ended early: those who are asked for meanwhile are not forgotten", () => {
  const s = board(ready()); run(s, x => x.load.aboard.passengers >= 30); requestService(s, "boarding"); changeLoad(s, "passengers", 1); assert.equal(s.load.ended.boarding, true);
  const {state, dropped} = restoreState(JSON.parse(JSON.stringify(s))); assert.deepEqual(dropped, []); assert.deepEqual(state.load, s.load);
  run(s, gone("boarding")); const {passengers} = s.load.aboard; requestService(s, "boarding"); assert.equal(s.ground.services.boarding.amount, 156 - passengers);
  requestService(s, "clearance"); assert.deepEqual(s.load.again, {}, "who wants to leave is not asked");
});
test("the panel says what is really on board, whatever is chosen", () => {
  const s = board(ready()); run(s, x => x.load.aboard.passengers >= 30); requestService(s, "boarding"); run(s, gone("boarding"));
  const at = s.load.aboard.passengers; assert.ok(at < 60); assert.deepEqual([amountStatus(s, "passengers").text, amountStatus(s, "passengers").value], ["機上 " + at + " 人，每位 84 公斤", "144 人"]);
  changeLoad(s, "passengers", -1); assert.match(amountStatus(s, "passengers").text, new RegExp("機上 " + at + " 人")); assert.equal(amountStatus(s, "passengers").value, "132 人");
  requestService(s, "loadForward"); run(s, gone("loadForward")); assert.match(amountStatus(s, "bags").text, /^已裝 62 件/);
  requestService(s, "fuelling"); run(s, gone("fuelling")); assert.match(amountStatus(s, "fuel").text, /^已加 5,000 公斤，油箱現有 11,000 公斤/); assert.match(requestService(s, "fuelling"), /請先增加/);
});
test("passengers who wait for stairs that were sent away are not said to sit down", () => {
  const s = early(ready()); const said = () => openNeeds(s).map(({text}) => typeof text === "function" ? text(s) : text).join();
  assert.match(said(), /旅客還沒有上機，等登機梯靠妥/); run(s, x => x.ground.services.boarding.next === "active"); requestService(s, "stairs");
  run(s, gone("stairs")); assert.match(said(), /請呼叫登機梯，或取消旅客登機/); assert.doesNotMatch(said(), /坐好/);
});
test("a save cannot bring more than can be chosen, nor anything with the stairs", () => {
  for (const [id, amount] of [["stairs", 5], ["boarding", 181], ["catering", 12], ["loadForward", 217]]) {
    const s = board(ready()); for (const one of ["catering", "loadForward"]) requestService(s, one); const raw = JSON.parse(JSON.stringify(s)); raw.ground.services[id].amount = amount;
    const {state, dropped} = restoreState(raw); assert.deepEqual(dropped, [".ground." + id]); advance(state, STEP);
  }
});
test("the guide says that the number can be chosen, as long as it can", () => {
  const s = ready(); for (const id of ["NavLogoLtSwtch"]) selectPosition(s, id, 1); let seen = {};
  for (let i = 0, step; i < 60 && (step = nextStep(s)) && i < 60; i++) {
    if (step.waiting) { run(s, x => !nextStep(x).waiting); continue; }
    if (step.service) {seen[step.service] = step.text; requestService(s, step.service);} else if (step.position !== undefined) selectPosition(s, step.id, step.position); else operate(s, step.id);
    if (Object.keys(seen).length === 6) break;
  }
  for (const id of ["boarding", "loadForward", "fuelling", "catering"]) assert.match(seen[id], /呼叫前可以先選數量/, id);
  for (const id of ["stairs", "loadAft"]) assert.doesNotMatch(seen[id], /先選數量/, id);
});
test("each number stands below the first service that brings it", () => {
  const made = () => ({dataset: {}, children: [], append(...all) { this.children.push(...all); }, setAttribute() {}}), before = globalThis.document; globalThis.document = {createElement: made};
  try {
    const list = made(); buildGroundPanel(list, made()); const names = list.children.map(e => e.dataset.service || "amount");
    assert.equal(names[names.indexOf("loadForward") + 1], "amount"); assert.notEqual(names[names.indexOf("loadAft") + 1], "amount"); assert.equal(names.filter(name => name === "amount").length, 4);
  } finally { globalThis.document = before; }
});
test("boarding that is stopped before anybody has set out ends at once, without anybody", () => {
  for (const after of [.25, 1, 2.75]) {
    const s = board(ready()); run(s, x => x.ground.services.boarding.phase === "active"); for (let t = 0; t < after; t += .25) advance(s, .25); requestService(s, "boarding");
    let t = 0; while (s.ground.services.boarding && t < 1000) { advance(s, .25); t += .25; } assert.ok(t < 130, `${after}: ${t}`); assert.equal(s.load.aboard.passengers, 0);
  }
});
test("a save from before the crews had their duties goes on: no door stays shut for ever, none stays open, and the numbers agree", () => {
  // Such a visit has no `brought`; its door was opened only at the end of arriving, and the first bag came after 3 s, the first passenger after 60 s.
  const old = (id, change) => { const s = ready(); requestService(s, id); const raw = JSON.parse(JSON.stringify(s)); delete raw.ground.services[id].brought; Object.assign(raw.ground.services[id], {phase: "arriving", next: ""}); change(raw.ground.services[id]); return restoreState(raw).state; };
  const finish = (s, id) => { let t = 0; while (s.ground.services[id] && t < 2500) { advance(s, .25); t += .25; } assert.ok(t < 2500, id); };
  for (const id of ["fuelling", "loadForward", "loadAft", "catering"]) finish(old(id, v => { v.progress = .99; }), id);
  for (const [id, had, each, aboard] of [["loadForward", 3, TASKS.loadForward.each, "bagsForward"], ["loadAft", 3, TASKS.loadAft.each, "bagsAft"]]) for (const n of [0, 20]) {
    const s = old(id, v => { v.phase = "active"; v.docked = true; v.progress = (had + n * each) / (had + v.amount * each); }), amount = s.ground.services[id].amount;
    finish(s, id); assert.ok(Math.abs(s.load.aboard[aboard] - (amount - n)) <= 1, `${id} ${n} ${s.load.aboard[aboard]}`);
  }
  const s = ready(); requestService(s, "loadAft"); run(s, x => x.ground.services.loadAft.phase === "active"); const raw = JSON.parse(JSON.stringify(s)); delete raw.ground.services.loadAft.brought; Object.assign(raw.ground.services.loadAft, {phase: "leaving", next: "", progress: .6});
  const {state} = restoreState(raw); finish(state, "loadAft"); for (let i = 0; i < 200; i++) advance(state, .25); assert.equal(state.doors.cargoAft, 0);
});
