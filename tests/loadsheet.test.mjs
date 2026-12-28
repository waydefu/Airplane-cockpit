// SPDX-License-Identifier: GPL-2.0-only
// The last load sheet: it comes when nothing is still to come on board, its numbers are those of the aircraft and never those that were only
// chosen, it is worth nothing once the load changes, and nobody ever has to take it.
import test from "node:test";
import assert from "node:assert/strict";
import {advance, changeLoad, initialState, operateDoor, operateTablet, requestService, settle} from "../src/sim.mjs";
import {openNeeds} from "../src/departure-logic.mjs";
import {totalFuel} from "../src/fuel-logic.mjs";
import {nextStep} from "../src/guide.mjs";
import {EMPTY_KG, GREATEST_KG, LOADS, TASKS, bagsAboard, boardAll} from "../src/load-logic.mjs";
import {EACH_KG, acceptLoadsheet, holdsShut, lookAtSheet, sheetIsOffered, sheetNeeds, sheetWaits, sheetWeights} from "../src/loadsheet-logic.mjs";
import {packSave, restoreState} from "../src/state-save-logic.mjs";
import {PAGES, TABLET, tabletView, touchTabletView} from "../src/tablet-logic.mjs";
import {PHASES} from "../src/tablet-phase-logic.mjs";
import {aircraftMass} from "../src/takeoff-speeds-logic.mjs";
import {follow, onGroundPower, withBothEngines} from "./aircraft-kit.mjs";

const STEP = .25;
/** Lets time pass until then; returns what the user was told. */
function until(s, there, limit = 3000) {
  const told = [];
  for (let t = 0; t < limit; t += STEP) {if (there(s)) return told; if (advance(s, STEP)) told.push(s.last);}
  throw Error("not reached: " + JSON.stringify([s.loadsheet, s.load, s.ground.services]));
}
const call = (s, ...ids) => {for (const id of ids) requestService(s, id); return s;};
/** Everything has been called, the passengers as soon as they may. */
function loading(change = () => {}) {
  const s = onGroundPower(); change(s); call(s, "stairs", "fuelling", "loadForward", "loadAft");
  until(s, x => x.ground.services.stairs.phase === "active"); return call(s, "boarding");
}
const loaded = change => {const s = loading(change); until(s, sheetWaits); return s;};
/** The page as the tablet shows it. */
function page(s) {
  s.scene = {localText: "14:30"}; s.tablet.on = true; operateTablet(s, {part: 1, of: "departure", title: "最後載重表"});
  const view = tabletView(s); assert.match(view.title, /最後載重表/); return view;
}
const values = s => Object.fromEntries(page(s).rows.map(({label, value}) => [label, value]));
const touchRow = (s, i) => touchTabletView(page(s), .5, (218 + i * 110 + 55) / TABLET[1]);

test("a cold aircraft has none, and the page says what is missing instead of what was chosen", () => {
  const s = onGroundPower(); assert.equal(s.loadsheet.out, false); assert.deepEqual(sheetNeeds(s), {passengers: false, bags: false, holds: true, fuel: false});
  assert.deepEqual(values(s), {旅客: "機上 0 人，還沒到齊", 行李: "已裝 0 件，還沒裝完", 燃油: "6.0 公噸，還沒加完", 載重表: "上面都打勾才送來"});
  assert.doesNotMatch(JSON.stringify(page(s).rows), /144|5,000|5\.0/, "nothing of the choice");
  assert.ok(page(s).rows.every(row => !row.touch), "nothing to accept");
});
test("it comes when all are aboard and the holds are shut, before the doors of the cabin shut", () => {
  const s = loading(), told = until(s, sheetWaits);
  assert.match(told.at(-1), /最後載重表送到平板了/); assert.equal(told.filter(text => /載重表/.test(text)).length, 1, "said once");
  assert.ok(holdsShut(s)); assert.equal(s.load.aboard.passengers, 144); assert.equal(bagsAboard(s), 144);
  assert.ok(s.doorTargets.L1 > 0, "the cabin is still open"); assert.equal(s.ground.services.clearance, undefined);
  assert.equal(s.tablet.page, "departure"); assert.equal(s.tablet.part, 1, "the tablet has turned to it by itself");
});
test("each thing that is still to come keeps it back, whatever else is there", () => {
  for (const late of ["fuelling", "loadForward", "loadAft", "boarding"]) {
    const s = onGroundPower(); call(s, "stairs", ...["fuelling", "loadForward", "loadAft"].filter(id => id !== late));
    until(s, x => x.ground.services.stairs.phase === "active"); if (late !== "boarding") call(s, "boarding");
    for (let t = 0; t < 1500; t += STEP) {advance(s, STEP); assert.equal(s.loadsheet.out, false, late);}
    call(s, late); until(s, sheetWaits); assert.equal(s.loadsheet.edition, 1);
  }
});
test("a hold that stands open keeps it back", () => {
  const s = loading(); until(s, x => x.load.ended.loadAft && !x.ground.services.loadAft && !x.ground.services.loadForward); operateDoor(s, "cargoAft");
  until(s, x => !x.ground.services.boarding); assert.equal(s.loadsheet.out, false); assert.match(values(s)["行李"], /貨艙門還開著/);
  operateDoor(s, "cargoAft"); until(s, sheetWaits, 60);
});
test("its numbers are those of the aircraft, for every choice, also when it stays behind the choice", () => {
  const more = (id, times, way = 1) => s => {for (let i = 0; i < times; i++) changeLoad(s, id, way);};
  for (const change of [() => {}, more("passengers", 3), more("bags", 20, -1), more("fuel", 6)]) {
    const s = loaded(change), {zeroFuel, all} = sheetWeights(s.loadsheet), rows = values(s), {passengers, bagsForward, bagsAft} = s.load.aboard;
    assert.ok(Math.abs(all - aircraftMass(s)) < 1, all + " and " + aircraftMass(s)); assert.ok(Math.abs(zeroFuel + totalFuel(s) - all) < 1); assert.ok(all <= GREATEST_KG + 1);
    assert.equal(rows["旅客"], passengers + " 人，每人 " + LOADS.passengers.kg + " 公斤"); assert.equal(rows["行李"], `前 ${bagsForward}、後 ${bagsAft} 件，每件 ${LOADS.bags.kg} 公斤`);
    assert.ok(rows["零油重量（不含油）"].endsWith("空機 " + (EMPTY_KG / 1000).toFixed(1))); assert.match(page(s).note, /示意/); assert.match(rows["總重（含油）"], /，最多 79\.0$/); assert.ok(rows["總重（含油）"].includes("油 " + (s.loadsheet.fuel / 1000).toFixed(1)));
  }
  const few = loading(); until(few, x => x.load.aboard.passengers >= 40); requestService(few, "boarding"); until(few, sheetWaits);
  assert.ok(few.loadsheet.passengers < 60); assert.equal(few.load.wanted.passengers, 144, "more were chosen"); assert.equal(values(few)["旅客"], few.load.aboard.passengers + " 人，每人 " + EACH_KG.passenger + " 公斤");
});
test("what was sent off early is not called complete", () => {
  // The forward hold has not been called, so the page still says what it waits for.
  const begun = () => {const s = onGroundPower(); call(s, "stairs", "fuelling", "loadAft"); until(s, x => x.ground.services.stairs.phase === "active"); return call(s, "boarding");};
  const gone = x => ["boarding", "fuelling", "loadAft"].every(id => !x.ground.services[id]), early = begun(), full = begun();
  until(early, x => x.load.aboard.passengers >= 20 && x.load.aboard.fuel > 100 && x.load.aboard.bagsAft > 2); call(early, "boarding", "fuelling", "loadAft"); until(early, gone);
  const {passengers, fuel, bagsAft} = early.load.aboard; assert.ok(passengers < 144 && fuel < 5000 && bagsAft < 82, JSON.stringify(early.load.aboard));
  assert.equal(values(early)["旅客"], `機上 ${passengers} 人，不再上了`); assert.match(values(early)["燃油"], /，不再加了$/); assert.match(values(early)["行李"], /還沒裝完$/);
  call(early, "loadForward"); until(early, x => x.load.ended.loadForward && !x.ground.services.loadForward); const open = structuredClone(early); open.loadsheet.out = false; operateDoor(open, "cargoAft");
  assert.match(values(open)["行李"], /，不再裝了，貨艙門還開著$/);
  until(full, gone); assert.equal(values(full)["旅客"], "機上 144 人，到齊了"); assert.match(values(full)["燃油"], /，加好了$/);
});
test("the tablet turns to it also when the stairs have gone, and from it to the plan of the take-off", () => {
  const s = loading(); until(s, x => x.load.aboard.passengers >= 40); call(s, "boarding"); until(s, x => !x.ground.services.boarding); call(s, "stairs");
  until(s, x => sheetWaits(x) && !Object.keys(x.ground.services).some(id => id !== "power")); assert.ok(s.loadsheet.passengers < 60);
  assert.deepEqual([s.tablet.phase, s.tablet.page, s.tablet.part, s.tablet.chosen], ["loadsheet", "departure", 1, false]);
  operateTablet(s, {look: PHASES.loadsheet}); assert.equal(s.tablet.chosen, false, "a look is no choice"); assert.equal(s.tablet.on, true);
  operateTablet(s, {leave: true}); call(s, "clearance"); until(s, x => x.ground.startClearance); assert.deepEqual([s.tablet.phase, s.tablet.page, s.tablet.part], ["start", "departure", 0]);
});
test("once accepted, a sheet whose vehicles have gone early no longer keeps the tablet from its next page", () => {
  const s = loading(); until(s, x => x.load.aboard.passengers >= 40); call(s, "boarding"); until(s, x => !x.ground.services.boarding); call(s, "stairs");
  until(s, x => sheetWaits(x) && !Object.keys(x.ground.services).some(id => id !== "power")); advance(s, 60); assert.equal(s.tablet.phase, "loadsheet", "it still waits");
  operateTablet(s, touchRow(s, 4)); advance(s, 1); assert.deepEqual([s.tablet.phase, s.tablet.page, s.tablet.part, s.tablet.chosen], ["power", "checklist", 0, false]);
});
test("a look at it by the button is no choice of a page, whatever the tablet showed before", () => {
  const s = loaded(); operateTablet(s, {wake: true}); operateTablet(s, {page: "weather", title: "天氣"}); assert.equal(s.tablet.chosen, true);
  operateTablet(s, {look: PHASES.loadsheet}); assert.deepEqual([s.tablet.on, s.tablet.page, s.tablet.part, s.tablet.chosen], [true, "departure", 1, false]);
  until(s, x => !x.ground.services.boarding); operateTablet(s, {leave: true});
  assert.deepEqual([s.tablet.page, s.tablet.chosen], ["weather", true], "what the user had chosen is there again");
});
test("it is offered until it has been looked at, accepted or not, and a new edition is offered again", () => {
  const s = loading(); assert.equal(sheetIsOffered(s), false); lookAtSheet(s); until(s, sheetWaits); assert.equal(sheetIsOffered(s), true, "a look at the page before it came does not count");
  lookAtSheet(s); assert.equal(sheetIsOffered(s), false); assert.equal(sheetWaits(s), true, "a look does not accept it");
  assert.equal(restoreState(JSON.parse(JSON.stringify(packSave({state: s}, 1).state))).state.loadsheet.seen, 1, "a later visit knows that");
  until(s, x => !x.ground.services.boarding); changeLoad(s, "passengers", 1); call(s, "boarding"); until(s, x => !x.loadsheet.out); assert.equal(sheetIsOffered(s), false); until(s, sheetWaits); assert.equal(sheetIsOffered(s), true);
  acceptLoadsheet(s); assert.equal(sheetIsOffered(s), false);
});
test("the captain accepts it with a touch on the tablet, once", () => {
  const s = loaded(), row = page(s).rows.at(-1); assert.deepEqual([row.done, row.tone], [false, "act"]);
  const touch = touchRow(s, 4); assert.deepEqual(touch, {accept: true, title: "機長接受"}); assert.equal(operateTablet(s, touch), "機長接受載重表");
  assert.equal(s.loadsheet.by, "captain"); assert.equal(sheetWaits(s), false); assert.equal(page(s).rows.at(-1).value, "已接受"); assert.equal(touchRow(s, 4), null, "nothing more to do");
  assert.equal(s.tablet.chosen, false, "the tablet goes on turning its pages by itself"); assert.deepEqual([s.tablet.page, s.tablet.part], ["departure", 1]);
  call(s, "clearance"); assert.equal(s.loadsheet.by, "captain", "that is not taken back"); assert.notEqual(s.tablet.phase, "loadsheet");
});
test("who goes on without it has got it on the radio, and has not waited a second longer", () => {
  const s = loaded(); until(s, x => !x.ground.services.boarding);
  const taken = structuredClone(s); acceptLoadsheet(taken); call(s, "clearance"); call(taken, "clearance");
  assert.doesNotMatch(s.last, /載重表/, "nobody is told off"); assert.equal(s.loadsheet.by, "radio"); assert.equal(values(s)["機長接受"], undefined, "the captain has accepted nothing"); assert.equal(values(s)["收到載重表"], "用無線電（示意）");
  for (const one of [s, taken]) one.gone = until(one, x => x.ground.startClearance).length;
  assert.equal(s.gone, taken.gone); assert.deepEqual(openNeeds(s), openNeeds(taken));
});
test("the guide leads to the end without a word about it", () => {
  const s = initialState(); let keep = -1, seen = 0;
  for (let t = 0; t < 4000; t += STEP) {
    const step = nextStep(s, keep); keep = step?.index ?? -1; if (!step) break;
    if (step.waiting) advance(s, STEP); else {assert.doesNotMatch(step.text, /載重表/); follow(s, step);}
    if (sheetWaits(s)) seen += STEP;
  }
  assert.equal(nextStep(s), null); assert.equal(s.loadsheet.by, "radio"); assert.ok(seen >= 60, "there was time for it: " + seen + " s");
});
test("more on board makes the paper worthless, accepted or not; the next edition has the new numbers", () => {
  for (const [id, ...services] of [["passengers", "boarding"], ["bags", "loadAft", "loadForward"], ["fuel", "fuelling"]]) {
    const s = loaded(); acceptLoadsheet(s); until(s, x => services.every(one => !x.ground.services[one])); const old = {...s.loadsheet};
    for (let i = 0; i < 4; i++) changeLoad(s, id, 1);
    assert.equal(s.loadsheet.out, true, "a choice changes nothing"); assert.deepEqual(s.loadsheet, old); call(s, ...services);
    until(s, x => !x.loadsheet.out); assert.equal(s.loadsheet.by, ""); assert.match(acceptLoadsheet(s), /等新的/); assert.equal(s.loadsheet.by, "", id);
    const told = until(s, sheetWaits); assert.match(told.at(-1), /新的載重表/); assert.equal(s.loadsheet.edition, 2);
    assert.ok(Math.abs(sheetWeights(s.loadsheet).all - aircraftMass(s)) < 1); assert.ok(sheetWeights(s.loadsheet).all > sheetWeights(old).all); assert.match(page(s).rows.at(-1).label, /第 2 版/);
  }
});
test("fuel that the engines burn does not change the paper", () => {
  const s = withBothEngines(), was = {...s.loadsheet}; assert.equal(was.out, true); assert.equal(was.by, "radio");
  for (let i = 0; i < 2400; i++) advance(s, STEP); assert.ok(totalFuel(s) < was.fuel - 20); assert.deepEqual(s.loadsheet, was);
});
test("an aircraft that begins on its way has had its paper", () => {
  const s = boardAll(initialState()); s.departure.stage = "holding"; assert.equal(settle(s), "", "nobody is told"); assert.equal(s.loadsheet.by, "radio"); assert.equal(s.loadsheet.passengers, 144);
});
test("it is kept with the flight; a save from before there was one goes on, and a false one is not believed", () => {
  const back = s => restoreState(JSON.parse(JSON.stringify(packSave({state: s}, 1).state))).state, s = loaded();
  assert.deepEqual(back(s).loadsheet, s.loadsheet); acceptLoadsheet(s); assert.equal(back(s).loadsheet.by, "captain");
  const old = structuredClone(s); delete old.loadsheet; old.tablet.phase = "service"; const now = back(old);
  assert.equal(now.loadsheet.edition, 1); assert.equal(now.loadsheet.by, "", "it comes at once"); assert.equal(now.load.aboard.passengers, 144);
  const wrong = structuredClone(s); wrong.loadsheet.passengers = 12; assert.equal(back(wrong).loadsheet.passengers, 144); assert.equal(back(wrong).loadsheet.by, "");
  const broken = structuredClone(s); broken.loadsheet = {out: "yes", by: "me", edition: -1, fuel: null}; assert.equal(back(broken).loadsheet.edition, 1);
});
test("every row of it fits on the tablet, with the largest numbers", () => {
  const wide = text => [...text].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 0x2e80 ? 1 : .56), 0), s = loaded(), sheets = [page(s)];
  s.fuel.kg = [6000, 6000, 6000];
  Object.assign(s.loadsheet, {passengers: 180, bagsForward: 101, bagsAft: 115, fuel: 18000, edition: 12}); Object.assign(s.load.aboard, {passengers: 180, bagsForward: 101, bagsAft: 115});
  sheets.push(page(s)); s.loadsheet.by = "radio"; sheets.push(page(s)); const open = loading(); open.load.aboard.passengers = 179; open.load.aboard.bagsAft = 114; sheets.push(page(open));
  for (const {rows} of sheets) for (const {label, value} of rows) assert.ok(wide(label) * 40 + wide(value) * 36 < 852, label + " " + value);
  assert.ok(PAGES.find(({id}) => id === "departure").parts.length === 5); assert.ok(Object.keys(TASKS).includes("catering"), "trolleys weigh nothing and are not waited for");
});
