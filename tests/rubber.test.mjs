// SPDX-License-Identifier: GPL-2.0-only
// The rubber beside the lines of taxiways and stands (src/rubber-logic.mjs): faint, uneven, not twice as dark where two lines meet, and
// the same for the picture of the ground and for the pavement.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {TRACK} from "../src/aircraft-size-logic.mjs";
import {BAKED_GROUND, centreLines} from "../src/pavement-logic.mjs";
import {MAP, MOST, REACH, RUBBER_ON, filmAt, rubberLines, rubberMap} from "../src/rubber-logic.mjs";
import {toScene} from "../src/scene-frame-logic.mjs";

const read = name => readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
const lines = rubberLines(), whole = rubberMap(lines), alone = lines.map((_, k) => rubberMap(lines.map((l, i) => i === k ? l : {line: []}))); // each in its place in the list, which is its seed
const cell = (u, v) => Math.floor((v - MAP.v) / MAP.metres) * MAP.width + Math.floor((u - MAP.u) / MAP.metres);
/** Places every metre on a line, `side` metres to its right. */
const along = (line, side) => line.slice(1).flatMap(([X, Y], i) => {
  const [x, y] = line[i], long = Math.hypot(X - x, Y - y), p = (X - x) / long, q = (Y - y) / long;
  return Array.from({length: Math.floor(long)}, (_, k) => [x + p * k - q * side, y + q * k + p * side]);
});
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
const inside = ([u, v]) => u > MAP.u + 1 && v > MAP.v + 1 && u < MAP.u + MAP.width * MAP.metres - 1 && v < MAP.v + MAP.height * MAP.metres - 1;

test("the tracks are faint, soft and uneven along their length", () => {
  const peaks = Array.from({length: 4000}, (_, i) => Math.max(...[-.8, -.4, 0, .4, .8].map(x => filmAt(TRACK / 2 + x, i * .5, 3))));
  assert.ok(mean(peaks) > .07 && mean(peaks) < .20, "on average " + mean(peaks)); assert.ok(Math.max(...peaks) < MOST, "at most " + Math.max(...peaks));
  const sorted = [...peaks].sort((a, b) => a - b), [thin, thick] = [.1, .9].map(k => sorted[k * 4000]);
  assert.ok(thick > 1.8 * thin, "as strong everywhere: " + thin + " to " + thick);
  // No hard edge: over a quarter of a metre it never changes by more than a few hundredths.
  let step = 0;
  for (let i = 0; i < 400; i++) for (let s = -REACH; s < REACH; s += .25) step = Math.max(step, Math.abs(filmAt(s, i * 5, 3) - filmAt(s + .25, i * 5, 3)));
  assert.ok(step < .13, "an edge of " + step); // .47 in the first version
  const left = Array.from({length: 300}, (_, i) => filmAt(-TRACK / 2, i * 5, 3)), right = Array.from({length: 300}, (_, i) => filmAt(TRACK / 2, i * 5, 3));
  assert.ok(mean(left.map((v, i) => Math.abs(v - right[i]))) > .02, "both sides are alike");
});
test("where lines meet it is as dark as the darker one, not as both", () => {
  let shared = 0;
  for (let i = 0; i < whole.length; i++) {
    let most = 0, n = 0;
    for (const map of alone) if (map[i]) {n++; most = Math.max(most, map[i]);}
    if (n > 1) shared++;
    if (whole[i] !== most) assert.fail(`${whole[i]} instead of ${most} at ${i}`);
  }
  assert.ok(shared > 1000, "no two lines meet");
  assert.ok(Math.max(...whole.filter(v => v)) * MOST / 255 < MOST);
});
test("the map holds every centre line, and beside each of them the main wheels leave something", () => {
  for (const {line} of lines) for (const p of line) if (p[1] > 30) assert.ok(inside(p), "outside of the map: " + p);
  for (const line of centreLines()) for (const side of [-TRACK / 2, TRACK / 2]) {
    const seen = along(line, side).filter(p => p[1] > 40 && inside(p)).map(p => whole[cell(...p)] * MOST / 255);
    if (seen.length > 40) assert.ok(mean(seen) > .03, "nothing beside " + line[0]);
  }
  // Nothing wraps around or is cut off: the border is empty.
  for (let i = 0; i < MAP.width; i++) assert.ok(!whole[i] && !whole[(MAP.height - 1) * MAP.width + i]);
  for (let j = 0; j < MAP.height; j++) assert.ok(!whole[j * MAP.width] && !whole[j * MAP.width + MAP.width - 1]);
});
test("the shader finds the same place in the map as the runway frame has it", () => {
  const n = [...RUBBER_ON.matchAll(/-?\d+\.\d{7}/g)].map(m => Number(m[0])).slice(-6);
  for (const [u, v] of [[1392, 184], [1235, 300], [300, 120], [1500, 420]]) {
    const [x, z] = toScene(u, v, [0, 0]);
    assert.ok(Math.abs((n[0] + n[1] * x + n[2] * z) * MAP.width * MAP.metres + MAP.u - u) < .3, "u of " + u);
    assert.ok(Math.abs((n[3] + n[4] * x + n[5] * z) * MAP.height * MAP.metres + MAP.v - v) < .3, "v of " + v);
  }
});
test("both grounds read the one map, so that tracks go on over the edge of the picture; nothing transparent carries them", () => {
  const ground = read("environment-shaders.mjs"), pavement = read("pavement.mjs");
  for (const [name, text] of Object.entries({ground, pavement})) assert.equal(text.split("rubberOn(vPos.xz)").length, 2, name + " reads it once");
  const crossing = centreLines().flatMap(line => along(line, 0)).filter(([u, v]) => Math.abs(Math.hypot(u - BAKED_GROUND.u, v - BAKED_GROUND.v) - BAKED_GROUND.radius) < 1);
  assert.ok(crossing.length, "no line crosses the edge");
  const paint = pavement.slice(pavement.indexOf("const PAINT_VS"), pavement.indexOf("const FIELD_VS"));
  assert.doesNotMatch(paint, /discard|rubber/i); // the strip of a line is as wide as its paint
});
