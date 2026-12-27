// SPDX-License-Identifier: GPL-2.0-only
// The take-off briefing on the tablet: three short steps that say what is true now, offered while the passengers board, and nothing ever waits for it.
import test from "node:test";
import assert from "node:assert/strict";
import {BRIEFING, briefingIsOffered, lookAtBriefing} from "../src/briefing-logic.mjs";
import {openNeeds, setWeather as setDepartureWeather} from "../src/departure-logic.mjs";
import {shownPlan} from "../src/displays-ewd-logic.mjs";
import {nextStep} from "../src/guide.mjs";
import {advance, initialState, operateTablet, requestService} from "../src/sim.mjs";
import {PRESETS} from "../src/sky-logic.mjs";
import {packSave, restoreState} from "../src/state-save-logic.mjs";
import {BRIEFING_PARTS} from "../src/tablet-briefing-logic.mjs";
import {TABLET, tabletView, touchTabletView} from "../src/tablet-logic.mjs";
import {END_HEIGHT} from "../src/takeoff-speeds-logic.mjs";
import {runwayWind, weatherReport} from "../src/weather-logic.mjs";
import {follow, onGroundPower, withBothEngines} from "./aircraft-kit.mjs";

const STEP = .25, WEATHERS = [...Object.keys(PRESETS), "fog"];
const until = (s, there, limit = 3000) => {for (let t = 0; t < limit; t += STEP) {if (there(s)) return s; advance(s, STEP);} throw Error("not reached");};
const look = s => operateTablet(s, {look: BRIEFING});
const page = s => {s.scene = {localText: "14:30"}; return tabletView(s);};
const next = s => {const view = page(s), i = view.rows.findIndex(row => row.touch); return i < 0 ? null : touchTabletView(view, .5, (218 + i * 110 + 55) / TABLET[1]);};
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
    assert.match(rows["跑道 10"], conditions.wet ? /^濕/ : /^乾/); assert.match(rows["今天要注意"], conditions.wet ? /跑道濕/ : /跑道乾/);
    assert.match(rows["今天要注意"], r.visibility < 5000 ? /能見度低/ : /能見度好/);
    const feet = Number(rows["起飛後"].match(/([\d,]+) 呎/)[1].replace(",", "")); assert.ok(Math.abs(feet * .3048 - Math.min(END_HEIGHT, conditions.ceiling ?? Infinity)) <= 16, id + ": " + rows["起飛後"]);
  }
});
test("speeds and thrust only once the aircraft has them, and then the same as on its displays", () => {
  const s = boarding(); assert.equal(shownPlan(s), null); const rows = all(s);
  assert.equal(rows["V1／VR／V2"], "襟翼放好才有"); assert.equal(rows["襟翼、推力"], "手柄現在在 0，要放 1 到 3"); assert.doesNotMatch(JSON.stringify(rows), /\d+／\d+|FLX|TOGA/);
  const ready = withBothEngines(); ready.flapLever = 1; const {v1, vr, v2} = shownPlan(ready), now = all(ready);
  assert.equal(now["V1／VR／V2"], `${v1}／${vr}／${v2} 節`); assert.match(now["襟翼、推力"], /^1\+F，(FLX|TOGA)/);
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
