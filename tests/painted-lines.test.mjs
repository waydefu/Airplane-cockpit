// SPDX-License-Identifier: GPL-2.0-only
import assert from "node:assert/strict";
import test from "node:test";
import {FIGURES} from "../src/painted-figures-logic.mjs";
import {HALF, LANE_E, LOOK, MARKS_REACH, N1_B, PICTURE_NORTH, REMOTE, apronMarks, drawnAsShapes, laneAt, marksMesh} from "../src/painted-lines-logic.mjs";
import {APRON_SLAB, CONCRETE_TINT, groundRings, runwayToScene} from "../src/environment-logic.mjs";
import {toScene} from "../src/scene-frame-logic.mjs";
import {parkedAt, pointOf, TRACK, WHEELBASE} from "../src/aircraft-size-logic.mjs";
import {POINTS, STANDS, TAXIWAY_WIDTH} from "../src/airport-logic.mjs";
import {g, groundAt, groundInPicture} from "../scripts/build-terrain.mjs";

const all = (a, b) => {groundAt(a, b); return {...g};}, picture = (a, b) => {groundInPicture(a, b); return {...g};};
const isYellow = c => c.r > .2 && c.b < .5 * c.r && c.g > .5 * c.r, isRed = c => c.r > .15 && c.g < .5 * c.r, isWhite = c => c.b > .40;
const kinds = {[LOOK.yellow]: isYellow, [LOOK.red]: isRed, [LOOK.white]: isWhite};
const marks = apronMarks(), painted = marks.filter(m => m.look !== LOOK.rubber);
const toPiece = ([a, b], [x, y], [X, Y]) => {
  const t = Math.max(0, Math.min(1, ((a - x) * (X - x) + (b - y) * (Y - y)) / ((X - x) ** 2 + (Y - y) ** 2 || 1)));
  return Math.hypot(a - x - (X - x) * t, b - y - (Y - y) * t);
};
/** Metres from a point to the edge of the nearest shape of a kind, negative on it. */
const toShape = (p, look) => Math.min(...painted.filter(m => m.look === look).flatMap(({line, half, closed}) =>
  line.map((q, i) => i || closed ? toPiece(p, line.at(i - 1), q) - half : 1e9)));

test("the picture of the ground leaves out what is drawn as shapes, and has no colour of paint to smear there", () => {
  let paint = 0;
  for (const [no, F, R] of [["88", -50, 0], ["88", -30, 0], ["87", -40, 0], ["89", -20, 0], ["73", -60, 0], ["86", -15, 19.5], ["88", -15, 19.5], ["88", -20, -19.5]]) {
    const s = REMOTE[no], c = Math.cos(s.h), n = Math.sin(s.h);
    for (let i = 0; i < 40; i++) {
      const f = F + i * .1, p = [s.a + c * f - n * R, s.b + n * f + c * R], seen = picture(...p), full = all(...p);
      paint += isYellow(full) || isRed(full);
      const [r, y, b] = [seen.r / CONCRETE_TINT[0], seen.g / CONCRETE_TINT[1], seen.b / CONCRETE_TINT[2]];
      assert.ok(Math.max(r, y, b) < 1.02 * Math.min(r, y, b), `${no} ${f} ${R}: ${[r, y, b]}`);
    }
  }
  assert.ok(paint > 200, "the sharp picture of the stand still has the lines: " + paint);
  // Beyond the shapes the picture stays as it was, and so do grass and taxiway.
  for (const p of [[-140, 80], [150, 40], [0, -92.4], [0, -108], [-60, -104]]) assert.deepEqual(picture(...p), all(...p));
});
test("each shape lies where the sharp picture of the stand has the same line, and every line of that picture has its shape", () => {
  for (const look of [LOOK.yellow, LOOK.red, LOOK.white]) {
    let on = 0, seen = 0;
    for (const {line, look: own, half} of painted) if (own === look && !(look === LOOK.yellow && half === HALF.figure)) for (let i = 1; i < line.length; i++) for (let k = 0; k < 6; k++) {
      const t = (k + .5) / 6, p = [0, 1].map(j => line[i - 1][j] + (line[i][j] - line[i - 1][j]) * t);
      on++; seen += kinds[look](all(...p));
    }
    assert.ok(on > 100 && seen > .7 * on, `look ${look}: ${seen} of ${on}`); // the paint has flaked here and there, and other paint lies over it
  }
  // The other way round, around our stand and its neighbours, but for the figures, which the pictures have as blocks.
  for (let i = 0; i < 6000; i++) {
    const p = [-55 + 110 * ((i * .618034) % 1), -52 + 100 * ((i * .754878) % 1)], c = all(...p);
    for (const look of [LOOK.yellow, LOOK.red, LOOK.white]) if (kinds[look](c)) assert.ok(toShape(p, look) < .06, `look ${look} at ${p}: ${toShape(p, look)}`);
  }
});
test("lines begin and end where the picture takes over, and lead to where the aircraft stops", () => {
  for (const {line, half, look} of marks) for (const p of line) assert.ok(Math.hypot(...p) <= MARKS_REACH + 1e-6, look + " " + half);
  for (const stand of Object.values(STANDS)) {
    const [u, v] = pointOf(parkedAt(stand), 15.34), nose = runwayToScene([u, v]);
    assert.ok(toShape(nose, LOOK.yellow) < 0, stand.id);
  }
  assert.ok(Math.abs(laneAt(runwayToScene(LANE_E[2])[0]) - runwayToScene(LANE_E[2])[1]) < 1e-9);
});
test("the curves of stands 86 to 90 end on the centre line of N1", () => {
  const [from, to] = ["N1/CC", "N1"].map(id => runwayToScene([POINTS[id].u, POINTS[id].v]));
  for (const {line} of marks.filter(m => m.look === LOOK.yellow && m.half === HALF.lead)) {
    const end = line.reduce((a, b) => a[1] < b[1] ? a : b);
    if (end[1] < -80) assert.ok(toPiece(end, from, to) < .02, `${end}: ${toPiece(end, from, to)}`);
  }
});
test("the picture ends before taxiway N1, on a joint, and not on a parked aircraft", () => {
  assert.equal(Math.abs(PICTURE_NORTH % APRON_SLAB), 0);
  assert.ok(N1_B + TAXIWAY_WIDTH.N1 / 2 < PICTURE_NORTH, "the taxiway lies beyond");
  for (const {b} of Object.values(REMOTE)) assert.ok(b - WHEELBASE - 25 > PICTURE_NORTH, "tail"); // the light below a parked aircraft is in the picture
  assert.ok(drawnAsShapes(0, PICTURE_NORTH));
});
test("the shapes are few, small and lie on the ground plane of the scene", () => {
  const mesh = marksMesh(marks), n = mesh.position.length / 2, bytes = Object.values(mesh).reduce((sum, a) => sum + a.byteLength, 0);
  assert.ok(mesh.index.length / 3 < 1800 && bytes < 80000, `${mesh.index.length / 3} triangles, ${bytes} bytes`);
  assert.equal(mesh.mark.length, 4 * n);
  assert.ok(Math.max(...mesh.index) < n);
  // The scene's own conversion gives the same places, and the row is that of the picture.
  const rings = groundRings(96), first = marks[0], at = runwayToScene([1300, 290.35]), out = toScene(1300, 290.35, [0, 0]);
  assert.ok(Math.abs(Math.hypot(...at) - Math.hypot(...out)) < 1e-6 && first.look === LOOK.white);
  for (let i = 0; i < n; i++) {
    const r = Math.hypot(mesh.position[2 * i], mesh.position[2 * i + 1]), v = mesh.place[2 * i + 1] * 96, k = Math.min(95, Math.floor(v));
    assert.ok(Math.abs(rings[k] + (rings[k + 1] - rings[k]) * (v - k) - Math.max(r, 2.2)) < .01 * r + .01, `${i}: ${r}`);
    assert.ok(Math.hypot(mesh.mark[4 * i], mesh.mark[4 * i + 1]) < 2.2, "no spikes at corners");
  }
  assert.ok(marks.some(m => m.look === LOOK.rubber && m.half > TRACK / 2 + .9));
});
test("there is a figure for each digit of a stand, within its box", () => {
  for (const no of Object.keys(STANDS)) for (const digit of no) {
    assert.ok(FIGURES[digit], digit);
    for (const [line] of FIGURES[digit]) for (const [x, y] of line) assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1);
  }
});
