// SPDX-License-Identifier: GPL-2.0-only
// What use has left on the concrete of the stands (scripts/apron-wear.mjs), as the ground pictures are painted. Needs no built pictures.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {OWN, REMOTE, g, groundAt} from "../scripts/build-terrain.mjs";
import {TRACK} from "../src/aircraft-size-logic.mjs";
import {VEHICLES} from "../src/ground-layout.mjs";
import {MAIN_X} from "../src/scene-frame-logic.mjs";

/** Average of [red, green, blue], linear, over a square of `side` metres around x, z beside the aircraft on a stand: +x aft, +z left. */
function colour(x, z, side, apart = side / 24, stand = OWN) {
  const sum = [0, 0, 0], c = Math.cos(stand.h), s = Math.sin(stand.h);
  let n = 0;
  for (let i = -side / 2 + apart / 2; i < side / 2; i += apart) for (let j = -side / 2 + apart / 2; j < side / 2; j += apart, n++) {
    const F = -(x + i), R = -(z + j);
    groundAt(stand.a + c * F - s * R, stand.b + s * F + c * R);
    sum[0] += g.r; sum[1] += g.g; sum[2] += g.b;
  }
  return sum.map(v => v / n);
}
const bright = (...where) => colour(...where).reduce((a, b) => a + b) / 3;

test("with lines, rubber and oil the stand keeps the colour it had, within three parts in a hundred", () => {
  // The pictures before the wear had this average over the same square; they followed the colours read from Sentinel-2.
  colour(15, 0, 60, .37).forEach((v, i) => assert.ok(Math.abs(v / [.2186, .2042, .1767][i] - 1) < .03, "channel " + i + ": " + v.toFixed(4)));
});
test("beside the measured colour of the apron (docs/REFERENCES.zh-TW.md): a few hundredths darker over the stand, a tenth in its middle", () => {
  const measured = [.226, .212, .181], off = side => colour(15, 0, side, side / 160).map((v, i) => v / measured[i] - 1);
  for (const v of off(60)) assert.ok(v > -.045 && v < .01, "60 m: " + v);
  for (const v of off(30)) assert.ok(v > -.13 && v < -.05, "30 m: " + v);
});
test("it is darker where something stands: power unit, main wheels, engines, fuel truck", () => {
  const plain = bright(15, 0, 60, .37), [x, z] = VEHICLES.gpu.path.at(-1), truck = VEHICLES.fuelTruck.path.at(-1);
  assert.ok(bright(x, z, 2) < .85 * plain, "power unit " + bright(x, z, 2));
  for (const side of [-1, 1]) {
    assert.ok(bright(MAIN_X, side * TRACK / 2, 1.6) < .90 * plain, "main wheels " + side);
    assert.ok(bright(11.7, side * 5.75, 2) < .93 * plain, "engine " + side);
  }
  assert.ok(bright(truck[0] - 1.6, truck[1] + 1.6, 1.6) < .95 * plain, "fuel truck");
});
test("the main wheels leave their tracks behind the place where they stop, not before it", () => {
  for (const side of [-1, 1]) {
    const track = bright(28, side * TRACK / 2, .8), beside = (bright(28, side * (TRACK / 2 + 3), .8) + bright(28, side * 1.7, .8)) / 2;
    assert.ok(track < .92 * beside, "track " + track + " beside " + beside);
  }
  assert.ok(bright(8, TRACK / 2, 1, .05) > 1.12 * bright(28, TRACK / 2, 1, .05));
});
test("no two stands and no two slabs have the same marks", () => {
  const places = [[-5.6, -4.7], [11.4, -14], [15.3, 3.8], [20, -9], [8, -17]], rows = Object.values(REMOTE).slice(0, 5).map(s => places.map(p => bright(...p, 1, .1, s)));
  for (let i = 0; i < rows.length; i++) for (let j = 0; j < i; j++)
    assert.ok(Math.hypot(...rows[i].map((v, k) => v - rows[j][k])) > .004, "stands " + i + " and " + j);
  const slabs = Array.from({length: 40}, (_, i) => bright(-12 + 5 * (i % 8), -24 + 5 * (i / 8 | 0), 3, .3));
  assert.ok(new Set(slabs.map(v => v.toFixed(5))).size > 36);
});
test("the places of the vehicles come from the program, not from a second list", () => {
  assert.match(fs.readFileSync(new URL("../scripts/apron-wear.mjs", import.meta.url), "utf8"), /import \{ENGINE,VEHICLES\} from "\.\.\/src\/ground-layout\.mjs"/);
});
