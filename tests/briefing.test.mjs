// SPDX-License-Identifier: GPL-2.0-only
// The take-off briefing on the tablet: three short steps that say what is true now, offered while the passengers board, and nothing ever waits for it.
import test from "node:test";
import assert from "node:assert/strict";
import {BRIEFING, briefingIsOffered, lookAtBriefing} from "../src/briefing-logic.mjs";
import {openNeeds, setWeather as setDepartureWeather} from "../src/departure-logic.mjs";
import {shownPlan} from "../src/displays-ewd-logic.mjs";
import {nextStep} from "../src/guide.mjs";
import {changeLoad, advance, initialState, operateTablet, requestService} from "../src/sim.mjs";
import {PRESETS} from "../src/sky-logic.mjs";
import {packSave, restoreState} from "../src/state-save-logic.mjs";
import {BRIEFING_PARTS} from "../src/tablet-briefing-logic.mjs";
import {TABLET, tabletView, touchTabletView} from "../src/tablet-logic.mjs";
import {END_HEIGHT, aircraftMass, takeoffPlan} from "../src/takeoff-speeds-logic.mjs";
import {runwayWind, weatherReport} from "../src/weather-logic.mjs";
import {follow, onGroundPower, withBothEngines} from "./aircraft-kit.mjs";

const STEP = .25, WEATHERS = [...Object.keys(PRESETS), "fog"];
const until = (s, there, limit = 3000) => {for (let t = 0; t < limit; t += STEP) {if (there(s)) return s; advance(s, STEP);} throw Error("not reached");};
const look = s => operateTablet(s, {look: BRIEFING});
const page = s => {s.scene = {localText: "14:30"}; return tabletView(s);};
const onward = row => row.touch?.part !== undefined;
const next = s => {const view = page(s), i = view.rows.findIndex(onward); return i < 0 ? null : touchTabletView(view, .5, (218 + i * 110 + 55) / TABLET[1]);};
/** All steps, as they are read one after the other: [{title, note, rows: {label: value}}]. */
function read(s) {
  look(s); const steps = [];
  for (;;) {
    const {title, note, rows} = page(s), on = next(s); steps.push({title, note, rows: Object.fromEntries(rows.map(({label, value}) => [label, value]))});
    if (!on) return steps;
    assert.ok(steps.length < 9); operateTablet(s, on);
  }
}
const all = s => Object.assign({}, ...read(s).map(({rows}) => rows));
const boarding = () => {const s = onGroundPower(); for (const id of ["stairs", "fuelling", "loadForward", "loadAft"]) requestService(s, id); until(s, x => x.ground.services.stairs.phase === "active"); requestService(s, "boarding"); return s;};

test("three steps, each led to by one touch, each with little to read", () => {
  const steps = read(boarding()); assert.equal(steps.length, 3); assert.equal(BRIEFING.parts, BRIEFING_PARTS.length); assert.ok(steps.every(({title}) => title.startsWith("起飛簡報："))); assert.equal(new Set(steps.map(({title}) => title)).size, 3);
  for (const {rows} of steps) assert.ok(Object.keys(rows).length <= 5);
  assert.ok(steps.slice(1).every(({note}) => /示意/.test(note)));
});
test("wind, sight, clouds and runway are those of the weather that is set, in every weather", () => {
  for (const id of WEATHERS) {
    const s = boarding(); setDepartureWeather(s.departure, id); const rows = all(s), {conditions} = s.departure, r = weatherReport(conditions.id), {head} = runwayWind(r.wind);
    assert.match(rows["風"], new RegExp(`${r.wind.from} 度.*${r.wind.kt} 節.*${Math.abs(head)} 節`));
    assert.match(rows["跑道 10"], conditions.wet ? /^濕/ : /^乾/); 
    assert.equal(rows["今天要注意"], {rain: "中雨，能見度 5 公里，跑道濕", fog: "有霧，能見度 500 公尺" + (conditions.wet ? "，跑道濕" : "")}[id] || "天氣沒有特別的", "only what is worth attention");
    const feet = Number(rows["起飛後"].match(/([\d,]+) 呎/)[1].replace(",", "")); assert.ok(Math.abs(feet * .3048 - Math.min(END_HEIGHT, conditions.ceiling ?? Infinity)) <= 16, id + ": " + rows["起飛後"]);
  }
});
/** As the guide leads there: the first moment at which the button comes. */
const offered = () => {const s = initialState(); let keep = -1; for (let t = 0; t < 4000; t += STEP) {const step = nextStep(s, keep); keep = step.index; if (step.waiting && briefingIsOffered(s)) return s; if (step.waiting) advance(s, STEP); else follow(s, step);} throw Error("never offered");};
const speeds = text => {const found = text.match(/^(\d+)／(\d+)／(\d+) 節/); assert.ok(found, text); return found.slice(1).map(Number);};
test("when it is offered it has the speeds that are planned, marked as a plan, and never says that anything is set", () => {
  const s = offered(); assert.equal(s.flapLever, 0); assert.equal(shownPlan(s), null, "the displays have none yet"); const rows = all(s);
  assert.equal(rows["計畫：襟翼、推力"], "1+F，FLX 減推力，手柄還沒放"); const [v1, vr, v2] = speeds(rows["計畫：V1／VR／V2"]); assert.ok(v1 < vr && vr < v2);
  assert.equal(rows["V1／VR／V2"], undefined); assert.equal(rows["襟翼、推力"], undefined); assert.equal(shownPlan(s), null, "reading it sets nothing"); assert.equal(s.flapLever, 0);
  const full = structuredClone(s); until(full, x => x.loadsheet.out); assert.deepEqual(speeds(all(full)["計畫：V1／VR／V2"]), [v1, vr, v2], "the same before and after the passengers have come in");
  full.flapLever = 1; const set = all(full), plan = shownPlan(full); assert.deepEqual(speeds(set["V1／VR／V2"]), [v1, vr, v2], "and once the flaps are set");
  assert.deepEqual([plan.v1, plan.vr, plan.v2], [v1, vr, v2]); assert.equal(set["計畫：V1／VR／V2"], undefined); assert.equal(set["襟翼、推力"], "1+F，FLX 減推力");
  operateTablet(full, {page: "departure", title: "離場"}); operateTablet(full, {part: 0, of: "departure", title: "起飛計畫"});
  assert.equal(page(full).rows.find(row => row.label === "V1／VR／V2").value, set["V1／VR／V2"], "as 離場 has them");
});
test("the plan follows what is chosen, and what will not come any more does not count", () => {
  const plannedVr = s => speeds(all(s)["計畫：V1／VR／V2"])[1], s = onGroundPower(), usual = plannedVr(s), {mass, wet} = {mass: aircraftMass(s) + 144 * 84 + 144 * 11 + 5000, wet: s.departure.conditions};
  assert.equal(usual, takeoffPlan(mass, 1, wet).vr, "everything is still to come"); for (let i = 0; i < 3; i++) changeLoad(s, "passengers", 1); assert.ok(plannedVr(s) > usual);
  const early = boarding(); until(early, x => x.load.aboard.passengers >= 24); const before = plannedVr(early); requestService(early, "boarding"); until(early, x => !x.ground.services.boarding);
  assert.ok(early.load.aboard.passengers < 60); assert.ok(plannedVr(early) < before, "sent away early");
  assert.equal(plannedVr(early), takeoffPlan(aircraftMass(early) + 5000 - early.load.aboard.fuel + (144 - early.load.aboard.bagsForward - early.load.aboard.bagsAft) * 11, 1, wet).vr);
});
test("what is really set counts, also when the load is not complete; a lever that is no take-off position is named", () => {
  const s = offered(); s.flapLever = 2; const {v1, vr, v2} = shownPlan(s), rows = all(s); assert.equal(rows["襟翼、推力"], "2，FLX 減推力");
  assert.equal(rows["V1／VR／V2"], `${v1}／${vr}／${v2} 節，照現在重量`); s.flapLever = 4; assert.equal(all(s)["計畫：襟翼、推力"], "1+F，FLX 減推力，手柄在 FULL");
  const ready = withBothEngines(); ready.flapLever = 1; const real = shownPlan(ready), now = all(ready); assert.equal(now["V1／VR／V2"], `${real.v1}／${real.vr}／${real.v2} 節`); assert.match(now["襟翼、推力"], /^1\+F，(FLX|TOGA)/);
  const dry = initialState(); dry.fuel.kg = [0, 0, 0]; dry.load.ended.fuelling = true; assert.equal(all(dry)["計畫：V1／VR／V2"], "燃油不夠"); assert.doesNotMatch(JSON.stringify(all(dry)), /\d+／\d+|FLX|TOGA/);
});
test("it counts its own pages, a turned page is named, and the last row of the last page leads back", () => {
  const s = boarding(); assert.deepEqual(read(s).map(({title}) => title), ["起飛簡報：今天（1／3）", "起飛簡報：怎麼起飛（2／3）", "起飛簡報：萬一（3／3）"]);
  look(s); assert.equal(operateTablet(s, next(s)), "平板：起飛簡報：怎麼起飛"); operateTablet(s, next(s)); const view = page(s), {label, touch} = view.rows.at(-1);
  assert.deepEqual([label, touch], ["看完了", {finish: true}]); assert.equal(view.rows.length, 5);
  assert.equal(s.briefing.seen, false); assert.equal(operateTablet(s, touch), ""); assert.equal(s.briefing.seen, true, "read to its end, also by who has only turned the head to the tablet");
  operateTablet(s, {part: 0, of: "departure", title: "起飛計畫"}); assert.equal(page(s).title, "起飛計畫（1／2）");
});
test("the altitude is called what it is, the one that is set on the FCU", () => {
  const s = boarding(); s.altitude = 5000; assert.equal(all(s)["FCU 高度"], "設在 5,000 呎"); s.altitude = 1200; assert.equal(all(s)["FCU 高度"], "設在 1,200 呎");
});
test("it is offered while the passengers board and the fuel is in, until it has been looked at", () => {
  const s = onGroundPower(); assert.equal(briefingIsOffered(s), false); const b = boarding(); assert.equal(briefingIsOffered(b), false, "the truck is still there");
  until(b, x => x.load.ended.fuelling && !x.ground.services.fuelling); assert.equal(briefingIsOffered(b), true); lookAtBriefing(b); assert.equal(briefingIsOffered(b), false);
  const reopen = one => restoreState(JSON.parse(JSON.stringify(packSave({state: one}, 1).state))).state, old = structuredClone(b); delete old.briefing;
  assert.equal(reopen(b).briefing.seen, true); assert.equal(reopen(old).briefing.seen, false, "a save from before there was one");
  const later = withBothEngines(); lookAtBriefing(later); advance(later, 1); assert.equal(later.briefing.seen, false, "the next flight has one of its own"); assert.equal(briefingIsOffered(later), false);
});
test("a look by the button leaves the tablet as the user had it, and the page does not turn before their eyes", () => {
  for (const chosen of [false, true]) {
    const s = boarding(); operateTablet(s, {wake: true}); if (chosen) operateTablet(s, {page: "weather", title: "天氣"});
    look(s); operateTablet(s, next(s)); const at = s.tablet.part; until(s, x => x.loadsheet.out); assert.equal(s.tablet.phase, "loadsheet");
    assert.deepEqual([s.tablet.page, s.tablet.part], ["departure", at], "still the one that is being read");
    operateTablet(s, {leave: true}); assert.deepEqual([s.tablet.page, s.tablet.part, s.tablet.chosen], chosen ? ["weather", 0, true] : ["departure", 1, false]);
  }
  const s = boarding(); look(s); operateTablet(s, {page: "weather", title: "天氣"}); operateTablet(s, {leave: true});
  assert.deepEqual([s.tablet.page, s.tablet.chosen], ["weather", true], "a tab is a choice, also after a look");
  const dark = boarding(); look(dark); operateTablet(dark, {sleep: true}); assert.equal(dark.tablet.look, undefined); operateTablet(dark, {leave: true}); assert.equal(dark.tablet.on, false);
});
test("nothing waits for it, and the guide never asks for it", () => {
  const s = initialState(); let keep = -1;
  for (let t = 0; t < 4000; t += STEP) {const step = nextStep(s, keep); keep = step?.index ?? -1; if (!step) break; if (step.waiting) advance(s, STEP); else {assert.doesNotMatch(step.text, /簡報/); follow(s, step);}}
  assert.equal(nextStep(s), null); assert.equal(s.briefing.seen, false); const read = structuredClone(s); lookAtBriefing(read); assert.deepEqual(openNeeds(read), openNeeds(s));
});
test("every row of it fits on the tablet, in every weather", () => {
  const wide = text => [...text].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 0x2e80 ? 1 : .56), 0);
  for (const s of [boarding(), withBothEngines()]) for (const lever of [0, 1, 3]) for (const id of WEATHERS) {
    s.flapLever = lever; s.altitude = 39000; setDepartureWeather(s.departure, id);
    for (const [label, value] of Object.entries(all(s))) assert.ok(wide(label) * 40 + wide(value) * 36 < 880, label + " " + value);
  }
});
