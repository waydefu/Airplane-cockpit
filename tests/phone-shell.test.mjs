// SPDX-License-Identifier: GPL-2.0-only
// What the page does with a phone around it: storage, the screen that goes dark, and the "back" button.
import test from "node:test";
import assert from "node:assert/strict";
import {createKeeper} from "../src/state-save.mjs";
import {packSave} from "../src/state-save-logic.mjs";
import {IDLE_SECONDS, wantsScreen} from "../src/awake-logic.mjs";
import {createAwake} from "../src/awake.mjs";
import {createWayBack} from "../src/layers-logic.mjs";
import {createLayers} from "../src/layers.mjs";
import {initialState, operate} from "../src/sim.mjs";

const VIEWS = {inside: ["captain"], outside: []}, settled = () => new Promise(resolve => setImmediate(resolve));
/** A page with listeners, that is visible until told otherwise. */
function fakePage(more = {}) {
  const page = Object.assign(new EventTarget(), more), doc = Object.assign(new EventTarget(), {visibilityState: "visible"});
  page.document = doc;
  page.fire = type => page.dispatchEvent(new Event(type));
  page.show = state => { doc.visibilityState = state; doc.dispatchEvent(new Event("visibilitychange")); };
  return page;
}

// ---- storage ----
function fakeStorage() {
  const map = new Map();
  return {map, writes: 0, getItem: k => map.get(k) ?? null, setItem(k, v) { this.writes++; map.set(k, v); }, removeItem: k => map.delete(k)};
}
function keeping(t, storage = fakeStorage()) {
  t.mock.timers.enable({apis: ["setTimeout", "Date"], now: 1e12});
  const state = initialState(), page = fakePage();
  const keeper = createKeeper({read: () => ({state, guideDone: false, seat: "captain", outside: null}), storage, page, now: () => Date.now()});
  return {state, page, storage, keeper, touch(id) { operate(state, id); keeper.changed(); }};
}
test("written two seconds after a change, once for many", t => {
  const {storage, keeper, touch} = keeping(t);
  touch("BatteryBtn1"); t.mock.timers.tick(1000); touch("BatteryBtn2"); assert.equal(storage.writes, 0);
  t.mock.timers.tick(1000); assert.equal(storage.writes, 1); assert.ok(keeper.kept);
  assert.deepEqual(keeper.last(VIEWS).state.batteries, [true, true]);
  t.mock.timers.tick(60000); assert.equal(storage.writes, 1);
});
test("what runs by itself is written every 15 seconds, not with each step", t => {
  const {state, storage, keeper} = keeping(t); operate(state, "BatteryBtn1");
  for (let i = 0; i < 240; i++) { keeper.changed(true); t.mock.timers.tick(250); }
  assert.equal(storage.writes, 4);
  keeper.changed(true); keeper.changed(); t.mock.timers.tick(2000); assert.equal(storage.writes, 5, "a touch does not wait for it");
});
test("written at once when the page is hidden or left", t => {
  const {page, storage, touch} = keeping(t);
  touch("BatteryBtn1"); page.show("hidden"); assert.equal(storage.writes, 1);
  page.show("visible"); assert.equal(storage.writes, 1); page.fire("pagehide"); assert.equal(storage.writes, 2);
});
test("the last flight stays until the new one has something to keep; a reset takes it away", t => {
  const storage = fakeStorage(), old = initialState(); operate(old, "BatteryBtn2");
  storage.setItem("a320-save", JSON.stringify(packSave({state: old, guideDone: false, seat: "captain", outside: null}, 5e11)));
  const {page, keeper, touch} = keeping(t, storage);
  page.fire("pagehide"); assert.equal(keeper.last(VIEWS).at, 5e11);
  touch("BatteryBtn1"); page.fire("pagehide"); assert.deepEqual(keeper.last(VIEWS).state.batteries, [true, false]);
  keeper.clear(); assert.equal(keeper.last(VIEWS), null); page.fire("pagehide"); assert.equal(storage.map.size, 0); assert.equal(keeper.kept, false);
});
test("a second tab that has nothing new leaves the flight of the other one alone", t => {
  const storage = fakeStorage(), tab = keeping(t, storage), flight = initialState(), page = fakePage();
  const other = createKeeper({read: () => ({state: flight, guideDone: false, seat: "captain", outside: null}), storage, page, now: () => Date.now()});
  const saved = () => other.last(VIEWS)?.state.batteries ?? null, use = id => { operate(flight, id); other.changed(); };
  tab.touch("BatteryBtn1"); t.mock.timers.tick(2000);
  use("BatteryBtn1"); use("BatteryBtn2"); page.fire("pagehide"); assert.deepEqual(saved(), [true, true]);
  tab.page.show("hidden"); tab.page.fire("pagehide"); assert.deepEqual(saved(), [true, true]); assert.equal(tab.keeper.kept, false, "what this tab shows is not what is stored");
  other.clear(); tab.page.fire("pagehide"); assert.equal(saved(), null, "a reset over there stays a reset");
  tab.touch("ExtPwrBtn"); tab.page.fire("pagehide"); assert.deepEqual(saved(), [true, false], "something new is written"); assert.ok(tab.keeper.kept);
  // An aircraft made cold again must not take away what the other tab has written since.
  tab.touch("ExtPwrBtn"); tab.touch("BatteryBtn1"); tab.page.fire("pagehide"); assert.equal(saved(), null);
  use("BatteryBtn2"); page.fire("pagehide"); tab.page.fire("pagehide"); assert.deepEqual(saved(), [true, false]);
});
test("a new view is kept too, and the time is when the page was left", t => {
  const {page, storage, keeper, touch} = keeping(t);
  touch("BatteryBtn1"); t.mock.timers.tick(3600e3); page.fire("pagehide"); assert.equal(keeper.last(VIEWS).at, 1e12 + 3600e3);
  const seats = {inside: ["captain", "fcu"], outside: []}; let seat = "captain";
  const state = initialState(); operate(state, "BatteryBtn1");
  const other = fakePage(), looking = createKeeper({read: () => ({state, guideDone: false, seat, outside: null}), storage, page: other, now: () => Date.now()});
  looking.changed(); other.fire("pagehide"); seat = "fcu"; other.fire("pagehide"); assert.equal(looking.last(seats).seat, "fcu");
});
test("storage that is missing, full or holds rubbish does no harm", t => {
  const full = {getItem: () => "{", setItem() { throw new Error("QuotaExceededError"); }, removeItem() {}};
  for (const storage of [null, full]) {
    const {keeper, touch, page} = keeping(t, storage);
    assert.equal(keeper.last(VIEWS), null); touch("BatteryBtn1"); page.fire("pagehide"); assert.equal(keeper.kept, false); keeper.clear();
    t.mock.timers.reset();
  }
});

// ---- screen ----
test("the screen stays on while the cockpit is used or something is awaited", () => {
  const usual = {on: true, inCockpit: true, visible: true, idle: 0, busy: false}, of = change => wantsScreen({...usual, ...change});
  assert.ok(of({})); for (const no of [{on: false}, {inCockpit: false}, {visible: false}, {idle: IDLE_SECONDS}]) assert.ok(!of(no));
  assert.ok(of({idle: 1e5, busy: true})); assert.ok(!of({busy: true, visible: false}));
});
function awakeWith(request) {
  let now = 0;
  const page = fakePage({navigator: request ? {wakeLock: {request}} : {}}), at = {on: true, inCockpit: true, busy: false};
  const awake = createAwake({isOn: () => at.on, inCockpit: () => at.inCockpit, isBusy: () => at.busy, page, seconds: () => now});
  return {page, at, awake, async pass(seconds) { now += seconds; awake.tick(); await settled(); }};
}
function locks() {
  const all = [];
  return {all, held: () => all.filter(l => !l.released).length, async request() {
    const lock = Object.assign(new EventTarget(), {released: false, async release() { lock.released = true; lock.dispatchEvent(new Event("release")); }});
    all.push(lock); return lock;
  }};
}
test("one lock is held, given back when idle, and taken again", async () => {
  const {all, held, request} = locks(), {page, at, pass} = awakeWith(request);
  at.inCockpit = false; await pass(1); assert.equal(all.length, 0);
  at.inCockpit = true; for (let i = 0; i < 9; i++) await pass(1); assert.equal(all.length, 1); assert.equal(held(), 1);
  await pass(IDLE_SECONDS); assert.equal(held(), 0);
  at.busy = true; await pass(1); assert.equal(held(), 1); at.busy = false; await pass(1); assert.equal(held(), 0);
  page.fire("pointerdown"); await pass(1); assert.equal(held(), 1);
  // A hidden page loses its lock from the browser.
  page.document.visibilityState = "hidden"; await all.at(-1).release(); await pass(1); assert.equal(held(), 0);
  page.document.visibilityState = "visible"; await pass(1); assert.equal(held(), 1);
  at.on = false; await pass(1); assert.equal(held(), 0);
});
test("without the function, or when it is refused, nothing breaks", async () => {
  const none = awakeWith(null); assert.equal(none.awake.supported, false); await none.pass(1);
  let asked = 0; const refused = awakeWith(async () => { asked++; throw new Error("NotAllowedError"); });
  for (let i = 0; i < 29; i++) await refused.pass(1); assert.equal(asked, 1); await refused.pass(5); assert.equal(asked, 2);
});

// ---- back ----
test("the history gets one entry for the cockpit and one for each layer", () => {
  const way = createWayBack();
  assert.equal(way.settle(0, false), null); assert.deepEqual(way.settle(0, true), {add: 1}); assert.equal(way.settle(0, true), null);
  assert.deepEqual(way.settle(1, true), {add: 1}); assert.deepEqual(way.settle(0, true), {go: -1});
  assert.equal(way.settle(1, true), null, "waits for the browser"); assert.deepEqual(way.moved(1, 0, true), {close: 0, hint: false}); assert.equal(way.depth, 1);
});
/** A browser: entries, a position, and "back" by the user. Moves asked for by the page happen later, as in a real one. */
function browsing(entries = [null], at = entries.length - 1) {
  const page = fakePage(), later = [];
  page.history = {get state() { return entries[at]; }, pushState(state) { entries.splice(++at, Infinity, state); }, go(n) { later.push(n); }};
  const move = n => { at += n; if (at < 0) return "left"; page.fire("popstate"); return "here"; };
  return {page, entries, get at() { return at; }, run() { while (later.length) move(later.shift()); }, back: () => move(-1), forward: () => move(1)};
}
function shell(web) {
  const open = [], hints = [], layer = name => ({isOpen: () => open.includes(name), close() { open.splice(open.indexOf(name), 1); }}), at = {in: true};
  const layers = createLayers({layers: ["dialog", "panel", "card"].map(layer), inCockpit: () => at.in, onHint: () => hints.push(1), page: web.page});
  const tap = change => { web.page.fire("pointerup"); change?.(); web.page.fire("click"); web.run(); };
  return {open, hints, at, layers, tap, show: name => tap(() => open.push(name)), hide: name => tap(() => open.splice(open.indexOf(name), 1))};
}
test("back closes the topmost layer, then asks, then leaves", () => {
  const web = browsing(), {open, hints, show, tap} = shell(web);
  tap(); show("panel"); show("dialog"); assert.equal(web.at, 3);
  assert.equal(web.back(), "here"); assert.deepEqual(open, ["panel"]); web.back(); assert.deepEqual(open, []); assert.equal(hints.length, 0);
  assert.equal(web.back(), "here"); assert.equal(hints.length, 1); assert.equal(web.back(), "left");
});
test("after the hint a touch means staying, and the next back asks again", () => {
  const web = browsing(), {hints, layers, tap} = shell(web);
  tap(); web.back(); layers.sync(); assert.equal(web.at, 0, "nothing is added while the user is leaving");
  tap(); assert.equal(web.at, 1); web.back(); assert.equal(hints.length, 2);
});
test("closing by button leaves nothing behind", () => {
  const web = browsing(), {hints, show, hide} = shell(web);
  for (let i = 0; i < 20; i++) { show("panel"); hide("panel"); }
  assert.equal(web.at, 1); assert.ok(web.entries.length <= 3); web.back(); assert.equal(hints.length, 1); assert.equal(web.back(), "left");
});
test("a reload keeps no extra entries in the way, and forward does nothing odd", () => {
  const web = browsing([null, {a320Layer: 1}, {a320Layer: 2}]), {at, layers, hints, tap, open} = shell(web);
  at.in = false; layers.sync(); web.run(); assert.equal(web.at, 0); assert.equal(hints.length, 0); // the start screen: back leaves
  at.in = true; tap(); assert.equal(web.at, 1);
  tap(() => open.push("panel")); web.back(); web.forward(); assert.deepEqual(open, []); layers.sync(); web.run(); assert.equal(web.at, 1);
  // Into the page that was reloaded with the cockpit going on by itself.
  const again = browsing([null, {a320Layer: 1}]), kept = shell(again); kept.layers.sync(); assert.equal(again.at, 1); again.back(); assert.equal(kept.hints.length, 1);
});
