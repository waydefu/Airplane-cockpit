// SPDX-License-Identifier: GPL-2.0-only
// The light of the aircraft's own lamps on the ground: as it always was while the aircraft stands on its wheels, and from the
// rotation on it goes along with the lamps, slides ahead and gets weaker, without a jump when the wheels leave the ground.
import test from "node:test";
import assert from "node:assert/strict";
import {fit} from "../src/aircraft-fit.mjs";
import {at} from "../src/aircraft-gear.mjs";
import {aircraftAt} from "../src/depart-script-logic.mjs";
import {STAND} from "../src/environment-logic.mjs";
import {noseLegDown} from "../src/exterior-lights-logic.mjs";
import {LAMPS_AT, carryLight} from "../src/ground-light-logic.mjs";
import {advanceMotion} from "../src/motion-logic.mjs";
import {intoShip, poseMatrix, poseOf} from "../src/pose-logic.mjs";

const GROUND = STAND.groundY, RAD = Math.PI / 180, LAMPS = Object.values(LAMPS_AT);
const near = (actual, wanted, within, what = "") => assert.ok(Math.abs(actual - wanted) <= within, what + " " + actual + " instead of " + wanted);
const pose = (more = {}) => ({u: 1451, v: 0, height: 0, heading: 0, pitch: 0, roll: 0, ...more});
const toScene = (m, [x, y, z]) => [0, 1, 2].map(i => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12]);
/** What rayOf() in pavement.mjs finds at a place of the ground, in metres of the scene: where this ray lands when the aircraft stands, and its strength. */
function found(m, lamp, [x, z]) {
  const r = carryLight(m, lamp, []), d = [x - m[12], z - m[14], 1], [ahead, left, below] = [0, 1, 2].map(i => r[i] * d[0] + r[i + 3] * d[1] + r[i + 6]);
  const w = Math.max(below, Math.min(1, Math.hypot(d[0], d[1]) / 150));
  return {ahead: ahead / w - lamp[0], left: left / w, strength: 1 / w ** 3};
}
/** The same, going the other way: follows the ray that lands ahead and left of the standing aircraft down to the ground. Null if it goes up. */
function followed(m, lamp, ahead, left) {
  const from = toScene(m, [...lamp, 0]), to = toScene(m, [-ahead, GROUND, left]), way = to.map((x, i) => x - from[i]);
  if (way[1] >= 0) return null;
  const k = (GROUND - from[1]) / way[1], hit = from.map((x, i) => x + way[i] * k), long = Math.hypot(...way);
  // Light on a surface: with the square of the distance and the sine of the angle at which it comes in.
  return {hit: [hit[0], hit[2]], strength: (-way[1] / long / (k * long) ** 2) / ((lamp[1] - GROUND) / long / long ** 2)};
}

test("the lamps are where the model has them", () => {
  for (const [name, object, x, z] of [["wing", "LightWing", -2.20, -1.72], ["nose", "NLGFitting", -13.60, -2.31]])
    fit(object, at(x, 0, z)).slice(0, 2).forEach((v, i) => near(LAMPS_AT[name][i], v, .02, name));
});
test("on its wheels nothing changes, wherever the aircraft is and points", () => {
  for (const lamp of LAMPS) for (const heading of [0, 1.1, -2.5]) for (const u of [30, 1800]) {
    const p = pose({u, v: u / 9, heading}), m = poseMatrix(p, []);
    for (const place of [[-14, 0], [-60, 12], [-600, -200], [5, 9]]) {
      const [x, , z] = toScene(m, [place[0], GROUND, place[1]]), {ahead, left, strength} = found(m, lamp, [x, z]);
      near(ahead, -place[0], 1e-9); near(left, place[1], 1e-9); near(strength, 1, 1e-9);
    }
  }
});
test("in the air every ray goes on to the ground from where the lamp really is, as much weaker as it gets longer and flatter", () => {
  let some = 0;
  for (const lamp of LAMPS) for (const height of [0, .4, 9, 120]) for (const pitch of [-3, 0, 4, 12]) for (const roll of [-20, 0, 7]) {
    const m = poseMatrix(pose({heading: .7, height, pitch: pitch * RAD, roll: roll * RAD}), []);
    for (const [ahead, left] of [[14, 0], [40, -6], [9, 5]]) {
      const ray = followed(m, lamp, ahead, left); if (!ray || ray.strength > 1) continue; // limited there, see below
      const seen = found(m, lamp, ray.hit); some++;
      near(seen.ahead, ahead, 1e-6); near(seen.left, left, 1e-6); near(seen.strength / ray.strength, 1, 1e-6);
    }
  }
  assert.ok(some > 90, "rays that reach the ground: " + some);
});
test("in the take-off the light slides ahead and fades, a little with every step and not at once when the wheels leave the ground", () => {
  const s = aircraftAt("roll100"), m = [], step = 1 / 50;
  let before = null, off = 0, gone = false;
  while (s.motion.height < 15) {
    advanceMotion(s, step); poseMatrix(poseOf(s.motion), m);
    const now = LAMPS.map(lamp => {
      const ray = followed(m, lamp, 20, 0), there = ray && intoShip(pose({u: s.motion.u}), [ray.hit[0], GROUND, ray.hit[1]], []);
      return ray ? {far: -there[0], strength: ray.strength} : {far: Infinity, strength: 0};
    });
    if (s.motion.pitch === 0) now.forEach(({far, strength}) => {near(far, 20, 1e-6); near(strength, 1, 1e-6);});
    if (before) now.forEach(({far, strength}, i) => {
      assert.ok(far >= before[i].far - 1e-6 && strength <= before[i].strength + 1e-9, "never back");
      assert.ok(before[i].strength - strength < .05, "a jump at " + s.motion.height + " m: " + before[i].strength + " to " + strength);
    });
    if (s.motion.height > 0 && !off++) now.forEach(({strength}) => assert.ok(strength < .01, "the nose is up already"));
    before = now; gone = now.every(({strength}) => strength === 0);
  }
  assert.ok(off && gone);
});
test("behind the aircraft it is dark, at any distance, and no ray is stronger far away than while the aircraft stands", () => {
  for (const lamp of LAMPS) for (const height of [0, 5, 10, 60]) for (const pitch of [0, 8, 14]) for (const roll of [-20, 0, 20]) {
    const m = poseMatrix(pose({height, pitch: pitch * RAD, roll: roll * RAD}), []);
    for (const far of [20, 60, 170, 700, 2500]) for (const side of [-.3, 0, .3]) for (const way of [1, -1]) {
      const seen = found(m, lamp, [m[12] + way * far * m[0] + side * far * m[2], m[14] + way * far * m[2] - side * far * m[0]]);
      if (way > 0) assert.ok(seen.ahead < 0, "light behind: " + [height, pitch, roll, far, side]);
      if (far > 150) assert.ok(seen.strength <= 1);
      assert.ok(Object.values(seen).every(Number.isFinite));
    }
  }
});
test("what shines all round is weaker with the square of the height", () => {
  const lamp = LAMPS_AT.nose, own = lamp[1] - GROUND;
  for (const height of [1, 5, 30]) {
    const m = poseMatrix(pose({height}), []), below = toScene(m, [...lamp, 0]);
    near(found(m, lamp, [below[0], below[2]]).strength, (own / (own + height)) ** 2, 1e-9);
  }
});
test("the lamps on the nose leg go dark as soon as it moves, those of the wing stay", () => {
  const s = aircraftAt("rotate");
  assert.equal(noseLegDown(s), true);
  s.airframe.gear[0] = .98; assert.equal(noseLegDown(s), false);
  assert.equal(noseLegDown({}), true, "an aircraft that never moved");
});
