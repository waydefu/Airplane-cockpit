// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CREW, POSES} from "../src/ground-crew-logic.mjs";
import {createFlow, createShown} from "../src/ground-shown-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {OUR_STAND} from "../src/airport-logic.mjs";
import {ourRoute} from "../src/tow-route-logic.mjs";
import {roadHeld, tugPlan} from "../src/tug-logic.mjs";
import {TAKEN_OVER, TUG_PEOPLE, placeTugPerson} from "../src/tug-people-logic.mjs";

const {pushEnd} = ourRoute().route, {seconds} = tugPlan(OUR_STAND);
/** Every moment of the push-back in steps of a tenth of a second. */
function* moments() {
  const rows = [["askPushback", 10, () => 0, 0], ["coupling", seconds.coupling, () => 0, 0], ["pushback", pushEnd / 1.2, t => t * 1.2, 1.2], ["uncoupling", seconds.uncoupling, () => pushEnd, 0], ["askTaxi", 10, () => pushEnd, 0]];
  for (const [stage, length, way, speed] of rows) for (let t = 0; t <= length; t += .1) yield {stage, seconds: t, way: Math.min(pushEnd, way(t)), speed};
}
test("three of the crew take over without a jump, walk at a human pace and show only poses that exist", () => {
  assert.deepEqual([...TAKEN_OVER].sort(), ["gpuMan", "headset", "marshaller"]);
  TUG_PEOPLE.forEach(({id, was}, i) => {
    const out = {}, start = CREW.find(member => member.id === was).path[0];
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
test("cones, chocks and the crew of the stand go when the tractor comes", () => {
  const shown = createShown(), s = structuredClone(initialState());
  const at = (stage, chocks) => {Object.assign(s.departure, {stage, chocks}); shown.set(s); const {leaving, takenOver, chocks: there} = shown.state; return [leaving, takenOver, there];};
  assert.deepEqual(at("parked", true), [false, false, true]);
  assert.deepEqual(at("coupling", true), [true, false, true], "without the tractor's own part the usual crew stays");
  shown.state.ownTug = true;
  assert.deepEqual(at("askPushback", true), [false, true, true]);
  assert.deepEqual(at("pushback", false), [true, true, false]);
});
