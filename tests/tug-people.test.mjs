// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CREW, placePerson} from "../src/ground-crew-logic.mjs";
import {POSES} from "../src/person-pose-logic.mjs";
import {createFlow, createShown} from "../src/ground-shown-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {OUR_STAND} from "../src/airport-logic.mjs";
import {ourRoute} from "../src/tow-route-logic.mjs";
import {CHOCK_SECONDS} from "../src/tug-crew-logic.mjs";
import {roadHeld, tugPlan} from "../src/tug-logic.mjs";
import {TAKEN_OVER, TUG_PEOPLE, placeTugPerson} from "../src/tug-people-logic.mjs";

const {pushEnd} = ourRoute().route, {seconds} = tugPlan(OUR_STAND);
/** Every moment of the push-back in steps of a tenth of a second. */
function* moments() {
  const rows = [["cabinReady", 10, () => 0, 0], ["coupling", seconds.coupling, () => 0, 0], ["askPushback", 10, () => 0, 0], ["confirmPush", 6, () => 0, 0], ["chocks", CHOCK_SECONDS, () => 0, 0], ["brakesOff", 3, () => 0, 0], ["pushback", pushEnd / 1.2, t => t * 1.2, 1.2], ["uncoupling", seconds.uncoupling, () => pushEnd, 0], ["afterStart", 10, () => pushEnd, 0], ["askTaxi", 10, () => pushEnd, 0]];
  for (const [stage, length, way, speed] of rows) for (let t = 0; t <= length; t += .1) yield {stage, seconds: t, way: Math.min(pushEnd, way(t)), speed};
}
test("three of the crew take over without a jump, walk at a human pace and show only poses that exist", () => {
  assert.deepEqual([...TAKEN_OVER].sort(), ["gpuMan", "headset", "marshaller"]);
  TUG_PEOPLE.forEach(({id, was}, i) => {
    const out = {}, at = placePerson(CREW.findIndex(member => member.id === was), {ground: {services: {power: {phase: "active", progress: 1, docked: true}}}, engines: [{}, {}]}, 0, {}), start = [at.x, at.z];
    let before = null;
    for (const now of moments()) {
      placeTugPerson(i, now, 0, out);
      assert.ok(out.a >= 0 && out.b < POSES.length && out.mix >= 0 && out.mix <= 1, id + " " + now.stage);
      if (!before) assert.ok(Math.hypot(out.x - start[0], out.z - start[1]) < .01, id + " begins where he stood");
      // The outer watcher of the turn is the fastest: 1.2 m/s of the main wheels, see tug.test.mjs for his true speed.
      else assert.ok(Math.hypot(out.x - before[0], out.z - before[1]) < .28, id + " jumps at " + now.stage + " " + now.seconds.toFixed(1));
      before = [out.x, out.z];
    }
  });
});
test("the arms of the headset person go up and down, they do not snap", () => {
  const weights = ({a, b, mix}) => {const w = Array(POSES.length).fill(0); w[a] += 1 - mix; w[b] += mix; return w;}, out = {};
  for (const stage of ["coupling", "uncoupling"]) {
    let before = null;
    for (let t = 0; t <= seconds[stage]; t += 1 / 60) {
      placeTugPerson(0, {stage, seconds: t, way: stage === "coupling" ? 0 : pushEnd, speed: 0}, 0, out);
      const now = weights(out), hands = ["reach", "operate", "thumb"].map(name => now[POSES.indexOf(name)]);
      if (before) hands.forEach((v, i) => assert.ok(Math.abs(v - before[i]) < .2, stage + " " + t.toFixed(2) + ": " + [before[i], v]));
      before = hands;
    }
  }
  for (const [stage, at, name] of [["coupling", 8.5, "reach"], ["coupling", 18.5, "operate"], ["coupling", 54, "reach"], ["uncoupling", 21.4, "operate"], ["uncoupling", 52, "reach"], ["uncoupling", 80, "thumb"]]) {
    placeTugPerson(0, {stage, seconds: at, way: stage === "coupling" ? 0 : pushEnd, speed: 0}, 0, out);
    assert.ok(weights(out)[POSES.indexOf(name)] > .99, "all the way up: " + stage + " " + at);
  }
});
test("nobody walks behind an engine that turns: the watchers stay at the wing tips while the headset person takes his chock", () => {
  const tips = {}, out = {};
  TUG_PEOPLE.forEach(({id}, i) => {
    let walked = 0;
    placeTugPerson(i, {stage: "confirmPush", seconds: 0, way: 0, speed: 0}, 0, tips);
    for (let t = 0; t <= CHOCK_SECONDS; t += .5) { placeTugPerson(i, {stage: "chocks", seconds: t, way: 0, speed: 0, turning: true}, 0, out); walked = Math.max(walked, Math.hypot(out.x - tips.x, out.z - tips.z)); }
    assert.equal(walked > 1, id === "headset", id + " " + walked);
  });
});
test("the headset person looks at the aircraft while it is pushed straight back", () => {
  const out = {};
  placeTugPerson(0, {stage: "pushback", seconds: 10, way: 20, speed: 1}, 0, out);
  assert.ok(Math.cos(out.heading * Math.PI / 180) > .9, "towards the tail, +x: " + out.heading);
});
test("the road before the stand is kept free until the tractor has crossed it again", () => {
  const held = (stage, way) => roadHeld(stage, way, {pushEnd});
  assert.equal(held("parked", 0), false);
  for (const stage of ["clearing", "coupling", "pushback", "taxi"]) assert.equal(held(stage, 50), true, stage);
  assert.equal(held("taxi", pushEnd + 259), true); assert.equal(held("taxi", pushEnd + 261), false); assert.equal(held("takeoff", 2100), false);
});
test("what is reported four times a second goes on evenly, and a new stage begins at once", () => {
  const flow = createFlow();
  let t = 0, most = 0, least = 1;
  flow.set(0, true);
  for (let i = 1; i <= 240; i++) {
    const before = flow.value;
    t += 1 / 60;
    if (i % 15 === 0) flow.set(t, false);
    flow.advance(1 / 60);
    if (i > 60) {most = Math.max(most, flow.value - before); least = Math.min(least, flow.value - before);}
    assert.ok(Math.abs(flow.value - t) < .35);
  }
  assert.ok(most < 2 / 60 && least > .5 / 60, "steps " + [least, most]);
  flow.set(0, true); assert.equal(flow.value, 0);
  flow.advance(1); assert.equal(flow.value, 0, "nothing goes on before the second report");
});
test("a report with nothing new in it, as every picture of the departure brings one, does not hold up what goes on evenly", () => {
  // phase: how long after the beginning the first report comes, see clock-logic.mjs: the simulator counts in quarters of a second.
  for (const dt of [1 / 60, 1 / 30, 1 / 20]) for (const phase of [.02, .13, .25]) for (const factor of [1, 4]) {
    const flow = createFlow(), name = [Math.round(1 / dt) + " pictures a second", phase, factor + " times as fast"].join(), told = t => Math.floor((t * factor + .25 - phase) * 4 + 1e-9) / 4;
    let t = 0, most = 0, least = 9;
    flow.set(told(0), true);
    while (t < 6) {
      const before = flow.value;
      t += dt;
      flow.set(told(t), false);
      flow.advance(dt);
      const step = (flow.value - before) / dt / factor;
      if (t > .3) most = Math.max(most, step);
      if (t > 1) least = Math.min(least, step);
      assert.ok(Math.abs(flow.value - t * factor - .25 + phase) < (factor > 1 ? 2 : t < 1 ? .55 : .2), name + ": " + [t, flow.value]);
    }
    if (factor === 1) assert.ok(most < 1.6 && least > .7, name + ": from " + least + " to " + most + " times as fast as the time");
    // It is held: the picture comes to rest close to it, and goes on again without a jump.
    const held = told(t);
    for (let i = 0; i < 5 / dt; i++) {flow.set(held, false); flow.advance(dt);}
    const rests = flow.value;
    flow.set(held, false); flow.advance(dt);
    assert.equal(flow.value, rests); assert.ok(rests >= held && rests <= held + .4 * factor, name + ": " + [held, rests]);
    flow.set(held + .25, false); flow.advance(dt); assert.ok(flow.value - rests < 1.6 * dt * factor, name);
  }
});
test("cones, chocks and the crew of the stand go when the tractor comes", () => {
  const shown = createShown(), s = structuredClone(initialState());
  const at = (stage, chocks) => {Object.assign(s.departure, {stage, chocks}); shown.set(s); const {leaving, takenOver, chocks: there} = shown.state; return [leaving, takenOver, there];};
  assert.deepEqual(at("parked", true), [false, false, true]);
  assert.deepEqual(at("coupling", true), [true, false, true], "without the tractor's own part the usual crew stays");
  shown.state.ownTug = true;
  assert.deepEqual(at("cabinReady", true), [false, true, true]);
  assert.deepEqual(at("chocks", true), [true, true, true]);
  assert.deepEqual(at("pushback", false), [true, true, false]);
});
