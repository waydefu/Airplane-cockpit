// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CONTROLS} from "../src/controls.mjs";
import {DOOR_IDS} from "../src/doors-logic.mjs";
import {SERVICES} from "../src/ground-services.mjs";
import {positionsOf, roomOf} from "../src/grip-logic.mjs";
import {ISIS_INIT_SECONDS} from "../src/standby-logic.mjs";
import {PAGES, tabletView, touchTabletView} from "../src/tablet-logic.mjs";
import {adjustFcu, advance, initialState, needsTick, operate, operateDoor, operateTablet, requestService, selectPosition, turnControl} from "../src/sim.mjs";
import {STEPS, nextStep} from "../src/guide.mjs";
import {runningProcedures} from "../src/procedures-logic.mjs";
import {KNOWN_PARTS, VERSION, isCold, isRecent, openSave, packSave, restoreState, whatText, whenText} from "../src/state-save-logic.mjs";
import {setWeather, startDeparture} from "../src/departure-logic.mjs";
import {follow, onGroundPower, startNext, withApuBleed} from "./aircraft-kit.mjs";
import {moving, readyWithApu, wait} from "./motion-kit.mjs";

const VIEWS = {inside: ["captain", "fcu"], outside: ["outWing"], walk: ["walkTail", "done"]}, AT = Date.UTC(2026, 11, 22, 8);
const store = raw => JSON.parse(JSON.stringify(raw)); // what the browser's storage does to it
const save = (state, more) => store(packSave({state, guideDone: false, seat: "captain", outside: null, ...more}, AT));
const reopen = state => openSave(save(state), VIEWS);
/** The state without what is deliberately not kept. */
const parts = s => {
  const {sweep, last, airframe, ...kept} = structuredClone(s);
  for (const stay of Object.values(kept.ground.services)) stay.wait = "";
  return kept;
};
/** Follows the guide to its step `count`, beyond the last one until both engines run; `until` ends it earlier. */
function fly(count, until = () => false) {
  const s = initialState();
  for (let n = 0; n < 12000; n++) {
    const step = nextStep(s);
    if (step && step.index >= count || until(s)) return s;
    if (!step) { // then the engines, as the bar of the departure asks for it
      const now = count > STEPS.length ? startNext(s) : ""; if (!now) return s;
      if (now === "wait") advance(s, .25);
      continue;
    }
    if (step.waiting) advance(s, .25); else follow(s, step);
  }
  assert.fail("did not get there");
}
const pass = (s, seconds) => { for (let t = 0; t < seconds; t += .25) advance(s, .25); };

test("every part of the state has a rule or is left out on purpose", () => {
  assert.deepEqual([...KNOWN_PARTS].sort(), Object.keys(initialState()).sort(), "add a rule to src/state-save-logic.mjs, see its head");
});
const same = (s, what) => {
  const back = reopen(s);
  assert.deepEqual(back.dropped, [], what); assert.deepEqual(parts(back.state), parts(s), what);
  return back.state;
};
test("every position of every control comes back, however it was reached", () => {
  let positions = 0, steps = 0;
  for (const control of CONTROLS) {
    const {positions: names} = positionsOf(control) || {};
    for (let i = 0; i < (names?.length || 0); i++) {
      const s = initialState(); selectPosition(s, control.id, i); same(s, control.id + " at " + names[i]); positions++;
      assert.equal(positionsOf(control).position(reopen(s).state), positionsOf(control).position(s), control.id);
    }
    if (!control.grip) continue;
    for (const way of [-1, 1]) { // the finger and the bar go step by step, to both ends
      const s = fly(9); let left = 60;
      while (left-- && roomOf(control.grip, s)[way < 0 ? 0 : 1] > 0) { turnControl(s, control.id, way); same(s, control.id + " step " + left); steps++; }
    }
  }
  assert.ok(positions > 60 && steps > 60, positions + " positions, " + steps + " steps");
});
test("the inertial selectors come back in all three positions", () => {
  const ids = CONTROLS.filter(c => c.group === "irs" && c.grip?.positions?.length === 3).map(c => c.id); assert.equal(ids.length, 3);
  const s = fly(9); ids.forEach((id, i) => selectPosition(s, id, [2, 1, 0][i])); assert.deepEqual(s.ir, [2, 1, 0]);
  assert.deepEqual(same(s).ir, [2, 1, 0]);
  const old = save(s); old.state.ir = [true, true, false]; // from before the third position
  assert.deepEqual(openSave(old, VIEWS).dropped, [".ir.0", ".ir.1", ".ir.2", ".inertial.0", ".inertial.1"]);
});
test("the tablets come back awake, on the same page and part", () => {
  for (const page of PAGES) for (let part = 0; part < page.parts.length; part++) {
    const s = initialState(); operateTablet(s, {wake: true}); operateTablet(s, {page: page.id, title: ""}); operateTablet(s, {part, title: ""});
    const back = same(s, page.id + part); assert.equal(tabletView(back).title, tabletView(s).title); assert.ok(!isCold(back));
  }
  const s = initialState(); operateTablet(s, {wake: true}); operateTablet(s, {page: "ground", title: ""}); operateTablet(s, {sleep: true}); assert.equal(same(s).tablet.on, false);
  // A page that has been taken away since: the first one, not a broken tablet.
  s.tablet.on = true; const gone = save(s); Object.assign(gone.state.tablet, {page: "charts", part: 7});
  assert.equal(tabletView(openSave(gone, VIEWS).state).tabs[0].current, true);
  gone.state.tablet.page = "../x"; assert.deepEqual(openSave(gone, VIEWS).dropped, [".tablet.page"]);
});
test("a save from before the pages turned by themselves goes on where it was, with arrows that work", () => {
  const old = tablet => { const s = onGroundPower(), kept = save(s); kept.state.tablet = tablet; const {state, dropped} = openSave(kept, VIEWS); assert.deepEqual(dropped, []); return state; };
  const page = s => tabletView(s).tabs.find(t => t.current).id, next = s => operateTablet(s, touchTabletView(tabletView(s), 960 / 1024, 166 / 768));
  // Without a name the old tablet showed 檢查單, whichever part.
  const second = old({on: true, page: "", part: 1}); assert.deepEqual([page(second), tabletView(second).part, second.tablet.chosen], ["checklist", 1, true]);
  next(second); assert.deepEqual([page(second), tabletView(second).part], ["checklist", 2]);
  // Nobody had touched it: it follows the phases.
  const first = old({on: true, page: "", part: 0}); assert.deepEqual([page(first), first.tablet.chosen], ["checklist", false]);
  requestService(first, "stairs"); assert.deepEqual([page(first), tabletView(first).part], ["ground", 3]);
  const cold = save(initialState()); cold.state.tablet = {on: true, page: "", part: 0}; assert.equal(page(openSave(cold, VIEWS).state), "checklist", "the glass shows what was left");
  const named = old({on: true, page: "departure", part: 0}); assert.deepEqual([page(named), named.tablet.chosen], ["departure", true]);
  requestService(named, "stairs"); assert.equal(page(named), "departure", "a page that was gone to is a choice");
  const dark = old({on: false, page: "", part: 0}); operateTablet(dark, {wake: true}); assert.deepEqual([page(dark), dark.tablet.chosen], ["checklist", false]);
});
test("the standby instrument goes on finding the horizon, and forgets it without power", () => {
  const s = initialState(); operate(s, "BatteryBtn1"); pass(s, 40);
  const back = same(s); assert.equal(back.standby.isisSeconds, 40); assert.ok(needsTick(back));
  pass(back, ISIS_INIT_SECONDS - 41); assert.ok(needsTick(back)); pass(back, 2); assert.equal(back.standby.isisSeconds, ISIS_INIT_SECONDS); same(back);
  const dark = save(s); dark.state.batteries = [false, false]; assert.equal(openSave(dark, VIEWS).state.standby.isisSeconds, 0);
  const old = save(s); delete old.state.standby; delete old.state.tablet; // a save from before they were there
  const {state, dropped} = openSave(old, VIEWS); assert.deepEqual(dropped, []); assert.equal(state.standby.isisSeconds, 0); pass(state, 91); assert.ok(state.standby.isisSeconds >= ISIS_INIT_SECONDS);
});
test("whatever the simulator can reach comes back unchanged", () => {
  let seed = 7;
  const random = n => { seed = seed * 16807 % 2147483647; return seed % n; };
  for (let flight = 0; flight < 40; flight++) {
    const s = fly(random(22));
    for (let i = 0; i < 60; i++) {
      const what = random(12);
      if (what < 5) operate(s, CONTROLS[random(CONTROLS.length)].id, random(2) ? 1 : -1);
      else if (what < 6) requestService(s, SERVICES[random(SERVICES.length)].id);
      else if (what < 7) operateDoor(s, DOOR_IDS[random(DOOR_IDS.length)]);
      else if (what < 8) adjustFcu(s, ["speed", "heading", "altitude"][random(3)], random(4000) - 2000);
      else if (what < 9) { const turned = CONTROLS.filter(c => c.grip); turnControl(s, turned[random(turned.length)].id, random(9) - 4); }
      else if (what < 10) { const page = PAGES[random(PAGES.length)]; operateTablet(s, [{wake: true}, {sleep: true}, {page: page.id, title: ""}, {part: random(page.parts.length), title: ""}][random(4)]); }
      else advance(s, random(80) / 4);
      const back = reopen(s);
      assert.deepEqual(back.dropped, [], JSON.stringify(s));
      assert.deepEqual(parts(back.state), parts(s));
    }
  }
});
/** Engine 2 turned by the starter alone. */
function dryCrank() {
  const s = withApuBleed(); selectPosition(s, "eng_mode", 0); operate(s, "Eng2ManStartBtn"); pass(s, 30);
  assert.equal(s.engines[1].phase, "motoring"); assert.equal(s.engines[1].n2, 28);
  return s;
}
test("an engine comes back unchanged however its controls were used", () => {
  let seed = 11;
  const random = n => { seed = seed * 16807 % 2147483647; return seed % n; };
  const uses = [s => selectPosition(s, "eng_mode", random(3)), ...["Lcutoff", "Rcutoff", "Eng1ManStartBtn", "Eng2ManStartBtn"].map(id => s => operate(s, id)), s => pass(s, random(120) / 4)];
  const seen = new Set();
  for (let flight = 0; flight < 60; flight++) {
    const s = withApuBleed();
    for (let i = 0; i < 40; i++) {
      uses[random(uses.length)](s);
      const back = reopen(s);
      assert.deepEqual(back.dropped, [], JSON.stringify([s.engines, s.engineMasters, s.manualStarts]));
      assert.deepEqual(parts(back.state), parts(s));
      for (const e of [0, 1]) seen.add(s.engines[e].phase + (s.engineMasters[e] ? " master" : "") + (s.engines[e].fuelArmed ? " armed" : ""));
    }
  }
  for (const way of ["motoring", "motoring master", "motoring master armed", "lit master armed", "idle master armed", "stopping", "off"]) assert.ok(seen.has(way), way);
});
test("ENG MASTER switched on during a dry crank is a mistake, not a damaged save", () => {
  const s = dryCrank(); operate(s, "Rcutoff"); assert.match(s.last, /引擎不會啟動/);
  const {state, dropped} = reopen(s);
  assert.deepEqual(dropped, []); assert.equal(state.engines[1].n2, 28); assert.deepEqual(state.engineMasters, [false, true]); assert.deepEqual(state.manualStarts, [false, true]);
  // Without its button nothing turns the starter, and without ENG MASTER nothing adds fuel.
  const button = save(s); button.state.manualStarts[1] = false; assert.deepEqual(openSave(button, VIEWS).dropped, [".engines.1"]);
  const fuel = save(dryCrank()); fuel.state.engines[1].fuelArmed = true; assert.deepEqual(openSave(fuel, VIEWS).dropped, [".engines.1"]);
});
test("broken, old and foreign data never comes through and never throws", () => {
  for (const raw of [null, undefined, 1, "x", [], {}, {v: VERSION}, {v: VERSION, at: AT}, {v: VERSION, at: AT, state: null}, {v: VERSION, at: AT, state: []},
    {v: VERSION, at: "x", state: {}}, {...save(fly(6)), v: VERSION - 1}, {...save(fly(6)), v: VERSION + 1}, {...save(fly(6)), at: -1}])
    assert.equal(openSave(raw, VIEWS), null, JSON.stringify(raw));
  // Any single value replaced by nonsense: the rest stays, and the result is a state the simulator can run.
  const good = save(fly(30)), junk = [null, "x", -1, 1e99, {}, [], true, "__proto__"];
  let cases = 0;
  const visit = (holder, path) => {
    for (const key of Object.keys(holder)) {
      const was = holder[key];
      for (const wrong of junk) {
        holder[key] = wrong;
        const back = openSave(store(good), VIEWS);
        if (back) {
          assert.deepEqual(Object.keys(back.state).sort(), Object.keys(initialState()).sort());
          advance(back.state, 2); nextStep(back.state); whatText(back.state, null);
          assert.deepEqual(restoreState(store(packSave({state: back.state}, AT)).state).dropped, [], path + key + " = " + JSON.stringify(wrong));
        } else assert.ok(["v", "at", "state"].includes(key), path + key);
        cases++;
      }
      holder[key] = was;
      if (was && typeof was === "object") visit(was, path + key + ".");
    }
  };
  visit(good, "");
  assert.ok(cases > 1000);
});
test("a part that is out of range is dropped alone", () => {
  const raw = save(fly(30));
  raw.state.flapLever = 9; raw.state.fuel.kg[0] = -5; raw.state.lights.panel = "bright"; raw.state.sdPage = "constructor"; raw.state.ground.services.toString = {};
  delete raw.state.wipers; // not there yet in an older save: no loss
  const {state, dropped} = openSave(raw, VIEWS);
  assert.deepEqual(dropped.sort(), [".flapLever", ".fuel.kg.0", ".lights.panel", ".sdPage"]);
  assert.equal(state.flapLever, 0); assert.equal(state.fuel.kg[0], 3000); assert.deepEqual(state.wipers, [0, 0]);
  assert.deepEqual(state.batteries, [true, true]); assert.ok(state.engines[1].phase === "idle");
});
test("a save without anything believable is a cold aircraft", () => {
  for (const state of [{}, {engines: "no"}, {ground: 5}, {ground: {services: null}}, {batteries: [1, 0], apuMaster: "yes"}]) {
    const back = openSave({v: VERSION, at: AT, state}, VIEWS);
    assert.ok(isCold(back.state), JSON.stringify(state)); assert.ok(back.dropped.length);
  }
});
test("parts that contradict each other are dropped together", () => {
  const engine = save(fly(30)); engine.state.engineMasters[1] = false; // burning with ENG MASTER off
  const one = openSave(engine, VIEWS);
  assert.deepEqual(one.dropped, [".engines.1"]); assert.equal(one.state.engines[1].phase, "off"); assert.equal(one.state.engines[1].n2, 0);
  const apu = save(fly(14)); apu.state.apu.master = false;
  assert.deepEqual(openSave(apu, VIEWS).dropped, [".apu"]); assert.equal(openSave(apu, VIEWS).state.apuAvailable, false);
  // Without the crew's cable the button cannot stay ON, and the APU cannot run without any power.
  const cable = save(fly(6)); delete cable.state.ground.services.power;
  assert.equal(openSave(cable, VIEWS).state.externalPower, false);
  const dark = save(fly(14)); dark.state.batteries = [false, false]; dark.state.apuGenerator = false; dark.state.externalPower = false;
  assert.equal(openSave(dark, VIEWS).state.apuAvailable, false);
});
test("what was running goes on from where it was", () => {
  const cases = {
    "APU start": [s => s.apuStarting && s.apuSeconds > 3, s => s.apuAvailable, 66],
    "engine start": [s => s.engines[1].phase === "lit" && s.engines[1].n2 > 40, s => s.engines[1].phase === "idle", 60],
    "crew at work": [s => s.ground.services.clearance?.phase === "arriving", s => s.ground.startClearance, 40]
  };
  for (const [name, [begun, ended, seconds]] of Object.entries(cases)) {
    const s = fly(30, begun);
    assert.ok(begun(s) && runningProcedures(s).length, name);
    const {state} = reopen(s);
    assert.ok(begun(state) && !ended(state), name + ": not finished while nobody was there");
    pass(s, seconds); pass(state, seconds);
    assert.ok(ended(state), name);
    assert.deepEqual(parts(state), parts(s), name + ": the same end as without the break");
  }
  const s = fly(6); requestService(s, "fuelling"); pass(s, 200);
  const kg = s.fuel.kg[0], {state} = reopen(s);
  assert.ok(kg > 3000 && state.fuel.kg[0] === kg); pass(state, 420); assert.ok(state.fuel.kg[0] > kg && !state.ground.services.fuelling);
});
test("the guide goes on at the same step", () => {
  for (let step = 1; step < STEPS.length; step++) { const s = fly(step); assert.deepEqual(nextStep(reopen(s).state), nextStep(s)); }
  assert.equal(openSave(save(fly(30), {guideDone: true}), VIEWS).guideDone, true);
  assert.equal(openSave({...save(fly(3)), guide: {done: "yes"}}, VIEWS).guideDone, false);
  // Its last words come back only if they were still on show; a save from before that was written down counts as read.
  for (const [guide, seen] of [[{done: true, told: false}, false], [{done: true, told: true}, true], [{done: true}, true], [{done: false, told: true}, false]])
    assert.equal(openSave({...save(fly(3)), guide}, VIEWS).endSeen, seen, JSON.stringify(guide));
});
test("only views that exist are gone back to", () => {
  const of = more => { const {seat, outside} = openSave(save(fly(3), more), VIEWS); return [seat, outside]; };
  assert.deepEqual(of({seat: "fcu", outside: "outWing"}), ["fcu", "outWing"]);
  assert.deepEqual(of({seat: "constructor", outside: 3}), [null, null]);
  const walk = more => openSave(save(fly(3), more), VIEWS).walk;
  assert.deepEqual([walk({walk: "walkTail"}), walk({walk: "done"}), walk({walk: null}), walk({walk: "constructor"}), walk({walk: 7})], ["walkTail", "done", null, null, null]);
  const old = save(fly(3));
  delete old.walk;
  assert.equal(openSave(old, VIEWS).walk, null, "a save from before the walk-round");
});
test("a cold aircraft is nothing to go on with", () => {
  const s = initialState(); assert.ok(isCold(s));
  operate(s, "BatteryBtn1"); assert.ok(!isCold(s)); operate(s, "BatteryBtn1"); assert.ok(isCold(s));
  // The same after a visit in between.
  assert.ok(isCold(reopen(s).state)); operate(s, "BatteryBtn1");
  const {state} = reopen(s); assert.ok(!isCold(state)); operate(state, "BatteryBtn1"); assert.ok(isCold(state));
});
test("procedures end; idling engines, a dry crank and waiting vehicles are none", () => {
  const s = fly(30);
  // The alignment is over long before the last passenger sits; the APU cools down for two minutes and runs down for 50 s.
  assert.deepEqual(runningProcedures(s).map(({id, text}) => [id, text]).slice(0, 1), [["apu", "APU 冷卻運轉中"]]);
  assert.ok(runningProcedures(s).every(({left, share}) => left === null || left > 0 && share >= 0 && share < 1));
  pass(s, 175);
  assert.ok(needsTick(s), "engines warm up"); assert.deepEqual(runningProcedures(s), []);
  const crank = dryCrank(); assert.deepEqual(runningProcedures(crank), []); assert.ok(needsTick(crank));
  assert.equal(whatText(crank, null), "外部電源供電、2 號引擎由起動機帶動、不點火");
  selectPosition(crank, "eng_mode", 2); operate(crank, "Rcutoff"); assert.deepEqual(runningProcedures(crank), [{id: "engine2", text: "2 號引擎啟動中", left: null, share: null}], "with fuel it is a start");
  const waits = initialState(); requestService(waits, "loadForward"); pass(waits, 130);
  assert.equal(waits.ground.services.loadForward.phase, "waiting"); assert.deepEqual(runningProcedures(waits), []);
});
test("the start screen says when and what", () => {
  const now = new Date(2026, 11, 22, 21, 30).getTime(), at = (...date) => whenText(new Date(...date).getTime(), now);
  assert.equal(whenText(now - 20000, now), "剛才"); assert.equal(whenText(now + 1e7, now), "先前");
  assert.equal(at(2026, 11, 22, 21, 5), "今天 21:05（25 分鐘前）"); assert.equal(at(2026, 11, 21, 23, 50), "昨天 23:50（21 小時前）");
  assert.equal(at(2026, 11, 3, 8, 7), "12 月 3 日 08:07（19 天前）"); assert.equal(at(2025, 11, 3, 8, 7), "2025 年 12 月 3 日 08:07（384 天前）");
  assert.ok(isRecent(now - 3600e3, now) && !isRecent(now - 25 * 3600e3, now) && !isRecent(now + 1e6, now));
  assert.equal(whatText(initialState(), null), "沒有供電");
  const s = fly(30, s => s.engines[1].phase === "lit");
  assert.equal(whatText(s, nextStep(s)), "APU 供電、2 號引擎啟動中");
  const early = fly(14); assert.match(whatText(early, nextStep(early)), new RegExp("引導第 15／" + STEPS.length + " 步$"));
  assert.match(whatText(fly(30), null), /^引擎發電機供電、2 具引擎慢車/);
});
test("each visit of a service is one procedure from the call to the end, without a gap", () => {
  for (const id of ["fuelling", "clearance", "catering", "stairs", "loadForward"].filter(id => SERVICES.some(service => service.id === id))) {
    const s = fly(6), seen = []; pass(s, 340); requestService(s, id);
    for (let t = 0; t < 800; t += .25) { advance(s, .25); seen.push(runningProcedures(s).some(entry => entry.id === id)); }
    const first = seen.indexOf(true), last = seen.lastIndexOf(true);
    assert.ok(first >= 0 && last > first && last < seen.length - 1, id);
    assert.ok(seen.slice(first, last + 1).every(Boolean), id + ": a wait would end too early");
  }
});
test("a departure is saved without loss at every moment and stands after the visit", () => {
  const flight = readyWithApu(), {s} = flight, stages = new Set(); let most = 0;
  assert.match(startDeparture(s), /./);
  for (let t = 0; t < 1800 && s.departure.stage !== "over"; t += 5) {
    wait(flight, 5); stages.add(s.departure.stage); most = Math.max(most, s.engines[0].n2);
    const {state, dropped} = reopen(s);
    assert.deepEqual(dropped, [], s.departure.stage);
    assert.equal(state.motion.groundSpeed, 0); assert.equal(state.departure.held, s.departure.stage !== "parked");
    assert.deepEqual(state.inertial, s.inertial); assert.deepEqual(state.apu, s.apu);
    if (["askTakeoff", "lineUp", "takeoff", "over"].includes(s.departure.stage)) assert.ok(state.engines.every(({phase}) => phase === "idle"), "back at the beginning of the runway");
    else assert.deepEqual(state.engines, s.engines);
    assert.equal(state.departure.stage, ["askTakeoff", "takeoff", "over"].includes(s.departure.stage) ? "lineUp" : s.departure.stage);
    const again = moving(state); wait(again, 60); assert.notEqual(again.s.departure.stage, "takeoff", "never by itself");
  }
  assert.equal(s.departure.stage, "over"); assert.ok(stages.size >= 10, [...stages].join()); assert.ok(most > 100);
});
test("the weather is a setting of the page, not a part of the flight",()=>{
  const s=initialState();setWeather(s.departure,"rain");
  assert.equal(isCold(s),true,"rain alone is nothing to go on with");
  const saved=JSON.parse(JSON.stringify(packSave({state:s},1)));assert.equal("conditions" in saved.state.departure,false);
  assert.deepEqual(restoreState(saved.state).dropped,[]);
});
