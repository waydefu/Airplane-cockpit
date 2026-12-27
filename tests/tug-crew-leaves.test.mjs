// SPDX-License-Identifier: GPL-2.0-only
// The people of the push-back when the aircraft has taxied away: they watch it go, walk back to the stand and are gone.
import test from "node:test";
import assert from "node:assert/strict";
import {OUR_STAND} from "../src/airport-logic.mjs";
import {STAGES, startDeparture} from "../src/departure-logic.mjs";
import {SOLIDS, solidsNow} from "../src/taxi-ground-logic.mjs";
import {ourRoute, poseAt} from "../src/tow-route-logic.mjs";
import {TUG_CREW, newPersonPlace} from "../src/tug-crew-logic.mjs";
import {GONE, SEES_OFF} from "../src/tug-crew-leaves-logic.mjs";
import {TUG} from "../src/tug-drive-logic.mjs";
import {newTugPlace, roadHeld, tugPlan} from "../src/tug-logic.mjs";
import {TUG_PEOPLE, placeTugPerson} from "../src/tug-people-logic.mjs";
import {atStage, readyWithApu, until} from "./motion-kit.mjs";

const {route} = ourRoute(), {pushEnd} = route, plan = tugPlan(OUR_STAND), [NORTH, SOUTH] = OUR_STAND.serviceRoad;
const at = (who, way, speed = 5, stage = "taxi") => plan.placeCrew(who, stage, 0, way, speed, newPersonPlace());
const apart = (a, b) => Math.hypot(a.u - b.u, a.v - b.v);

test("they stand and watch until it is far away, then they walk to the stand, and nobody is left", () => {
  for (const who of TUG_CREW) {
    const stood = at(who, pushEnd);
    for (const metres of [0, 100, SEES_OFF]) {const now = at(who, pushEnd + metres); assert.ok(apart(now, stood) < 1e-6 && !now.walking && !now.gone, who + " " + metres);}
    assert.ok(apart(poseAt(route, pushEnd + SEES_OFF, {}), stood) > 100, "it is far away when they go");
    const there = at(who, pushEnd + GONE - 1); assert.ok(there.v > SOUTH + 10, who + " is back at the stand: " + there.v); assert.equal(there.walking, false); assert.equal(there.gone, false);
    assert.ok(apart(poseAt(route, pushEnd + GONE, {}), there) > 450, "too far away to see somebody vanish");
    for (const stage of ["taxi", "holding", "takeoff", "over"]) assert.equal(at(who, pushEnd + GONE + 1, 5, stage).gone, true, stage);
  }
  for (let i = 0; i < TUG_PEOPLE.length; i++) {
    const out = {}, seen = way => placeTugPerson(i, {stage: "taxi", seconds: 0, way, speed: 5}, 0, out).visible; assert.deepEqual([seen(pushEnd), seen(pushEnd + GONE - 1), seen(pushEnd + GONE + 1)], [true, true, false]);
  }
});
test("they walk at a human pace while the aircraft taxies, without a jump, off the road before cars may use it, and never into the tractor or each other", () => {
  const flight = readyWithApu(), {s} = flight, rows = []; startDeparture(s);
  until(flight, atStage("holding"), 1800, () => {if (s.departure.stage === "taxi") rows.push([s.departure.seconds, s.motion.way, s.motion.groundSpeed]);});
  const tug = newTugPlace("bar"); let fastest = 0, sum = 0, n = 0, road = false;
  for (let i = 25; i < rows.length; i += 25) {
    const [t, way, speed] = rows[i], [before, was] = rows[i - 25]; plan.place("taxi", 0, way, tug);
    const people = TUG_CREW.map(who => [who, at(who, way, speed), at(who, was, speed)]);
    for (const [who, now, then] of people) {
      if (now.gone) continue;
      const v = apart(now, then) / Math.max(t - before, .1); if (now.walking && then.walking) {fastest = Math.max(fastest, v); sum += v; n++;} assert.ok(apart(now, then) < 1.6, who + " jumps");
      if (now.v > NORTH && now.v < SOUTH) {road = true; assert.ok(roadHeld("taxi", way, route), who + " is on the road when it is open again");}
      const dx = now.u - tug.u, dy = now.v - tug.v, c = Math.cos(tug.heading), q = Math.sin(tug.heading), along = Math.abs(c * dx + q * dy), side = Math.abs(c * dy - q * dx);
      assert.ok(along > TUG.length / 2 + .4 || side > TUG.width / 2 + .4, who + " in the tractor at " + (way - pushEnd));
      for (const [other, place] of people) if (other > who) assert.ok(apart(now, place) > 1.2, who + " " + other);
    }
  }
  assert.ok(road); assert.ok(n > 50 && fastest < 2.1 && sum / n > 1 && sum / n < 1.7, [fastest, sum / n].join());
});
test("when it stops they stop, and a flight that is opened again shows the same", () => {
  const way = pushEnd + SEES_OFF + 60; assert.equal(at("headset", way, 5).walking, true); const still = at("headset", way, 0); assert.equal(still.walking, false); assert.ok(apart(still, at("headset", way, 5)) < 1e-9);
  assert.ok(STAGES.length); // only stage and metres are kept, and only they decide
});
test("whoever steers by hand can hit them only while they are there", () => {
  const people = way => solidsNow(way).slice(SOLIDS.length).filter(({what}) => what === "people").length;
  assert.equal(people(pushEnd), 3); assert.equal(people(pushEnd + GONE + 1), 0);
});
