// SPDX-License-Identifier: GPL-2.0-only
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {FIGURES} from "../src/painted-figures-logic.mjs";
import {FARTHEST, HALF, LANE_E, LOOK, MARKS_REACH, N1_B, PICTURE_NORTH, REMOTE, apronMarks, drawnAsShapes, laneAt, leadIns, marksMesh} from "../src/painted-lines-logic.mjs";
import {APRON_SLAB, CONCRETE_TINT, groundRings, runwayToScene} from "../src/environment-logic.mjs";
import {toScene} from "../src/scene-frame-logic.mjs";
import {parkedAt, pointOf, TRACK, WHEELBASE} from "../src/aircraft-size-logic.mjs";
import {POINTS, STANDS, TAXIWAY_WIDTH} from "../src/airport-logic.mjs";
import {g, groundAt, groundInPicture} from "../scripts/build-terrain.mjs";

const all = (a, b) => {groundAt(a, b); return {...g};}, picture = (a, b) => {groundInPicture(a, b); return {...g};};
const isYellow = c => c.r > .2 && c.b < .5 * c.r && c.g > .5 * c.r, isRed = c => c.r > .15 && c.g < .5 * c.r, isWhite = c => c.b > .40;
const kinds = {[LOOK.yellow]: isYellow, [LOOK.red]: isRed, [LOOK.white]: isWhite};
const marks = apronMarks(), painted = marks;
const toPiece = ([a, b], [x, y], [X, Y]) => {
  const t = Math.max(0, Math.min(1, ((a - x) * (X - x) + (b - y) * (Y - y)) / ((X - x) ** 2 + (Y - y) ** 2 || 1)));
  return Math.hypot(a - x - (X - x) * t, b - y - (Y - y) * t);
};
/** Metres from a point to the edge of the nearest shape of a kind, negative on it. */
const toShape = (p, look) => Math.min(...painted.filter(m => m.look === look).flatMap(({line, half, closed}) =>
  line.map((q, i) => i || closed ? toPiece(p, line.at(i - 1), q) - half : 1e9)));

test("the pictures of the ground leave out what is drawn as shapes, and have no colour of paint to smear there", () => {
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
  assert.ok(paint > 200, "the calculated ground has the lines there: " + paint);
  // Beyond the shapes the picture stays as it was, and so does the grass. On the taxiway only the rubber is missing: src/rubber-logic.mjs has it.
  for (const p of [[-140, 80], [150, 40], [0, -108], [-60, -104]]) assert.deepEqual(picture(...p), all(...p));
  assert.ok(picture(0, -92.4).b > all(0, -92.4).b);
});
test("each shape lies where the calculated ground has the same line, and every line there has its shape", () => {
  for (const look of [LOOK.yellow, LOOK.red, LOOK.white]) {
    let on = 0, seen = 0;
    for (const {line, look: own, half} of painted) if (own === look && !(look === LOOK.yellow && half === HALF.figure)) for (let i = 1; i < line.length; i++) for (let k = 0; k < 6; k++) {
      const t = (k + .5) / 6, p = [0, 1].map(j => line[i - 1][j] + (line[i][j] - line[i - 1][j]) * t);
      on++; seen += kinds[look](all(...p));
    }
    assert.ok(on > 100 && seen > .7 * on, `look ${look}: ${seen} of ${on}`); // the paint has flaked here and there, and other paint lies over it
  }
  // The other way round, around our stand and its neighbours, but for the figures, which are blocks there.
  for (let i = 0; i < 6000; i++) {
    const p = [-55 + 110 * ((i * .618034) % 1), -52 + 100 * ((i * .754878) % 1)], c = all(...p);
    for (const look of [LOOK.yellow, LOOK.red, LOOK.white]) if (kinds[look](c)) assert.ok(toShape(p, look) < .06, `look ${look} at ${p}: ${toShape(p, look)}`);
  }
});
test("lines begin and end where the picture takes over, and lead to where the aircraft stops", () => {
  for (const {line, half, look} of marks) for (const p of line)
    assert.ok(Math.hypot(...p) <= (look === LOOK.yellow && half === HALF.lead ? FARTHEST : MARKS_REACH) + 1e-6, look + " " + half); // the ways to the stands go on, see below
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
    const r = Math.hypot(mesh.position[2 * i], mesh.position[2 * i + 1]), v = mesh.row[i] * 96, k = Math.min(95, Math.floor(v));
    assert.ok(Math.abs(rings[k] + (rings[k + 1] - rings[k]) * (v - k) - Math.max(r, 2.2)) < .01 * r + .01, `${i}: ${r}`);
    assert.ok(Math.hypot(mesh.mark[4 * i], mesh.mark[4 * i + 1]) < 2.2, "no spikes at corners");
  }
});
test("there is a figure for each digit of a stand, within its box", () => {
  for (const no of Object.keys(STANDS)) for (const digit of no) {
    assert.ok(FIGURES[digit], digit);
    for (const [line] of FIGURES[digit]) for (const [x, y] of line) assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1);
  }
});

test("the paint flakes off in small pieces: no metre of a line is lost, and from close there is as much of it as from far", () => {
  // The shader's own formula, read from its text and calculated here.
  const step = (a, b, x) => {const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t);}, fract = x => x - Math.floor(x);
  const dice = (x, y) => {const a = fract(x * .1031), b = fract(y * .1031), more = 2 * a * (b + 33.33) + a * (a + 33.33) - a * (b + 33.33) + b * (a + 33.33); return fract((a + b + 2 * more) * (a + more));};
  const grit = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = step(0, 1, x - i), v = step(0, 1, y - j), row = k => dice(i, k) * (1 - u) + dice(i + 1, k) * u;
    return row(j) * (1 - v) + row(j + 1) * v;
  };
  const SHADER = readFileSync(new URL("../src/environment-shaders.mjs", import.meta.url), "utf8");
  const text = SHADER.match(/float flaked=(smoothstep\(.*?\));/)[1], far = Number(SHADER.match(/return covers\*([\d.]+);/)[1]);
  const flaked = new Function("grit", "smoothstep", "x", "y", "return " + text.replace(/grit\(p\*([\d.]+)(?:\+(?:vec2\(([\d.]+),([\d.]+)\)|([\d.]+)))?\)/g,
    (_, by, a, b, both) => `grit(x*${by}+${a ?? both ?? 0},y*${by}+${b ?? both ?? 0})`)).bind(null, grit, step);
  let sum = 0, gone = 0;
  for (let n = 0; n < 3000; n++) {
    const x = fract(n * .754877) * 160 - 80, y = fract(n * .569840) * 160 - 80; let lost = 0;
    for (let k = 0; k < 60; k++) lost += flaked(x + k % 15 / 15, y + k % 4 * .07) / 60;
    sum += lost / 3000; gone += lost > .5;
  }
  assert.ok(sum > .03 && sum < .12, "share of the paint that is gone: " + sum); assert.ok(gone < 45, "of 3000 metres mostly gone: " + gone);
  assert.ok(Math.abs(.9 * (.96 - .92 * sum) * .94 - far) < .03, "from close as from far: " + .9 * (.96 - .92 * sum) * .94);
});

test("the yellow line to each stand goes on to the taxiway, also beyond the picture", () => {
  const [A, B] = runwayToScene([0, 0]); let beyond = 0;
  for (const {line} of leadIns()) for (const [u, v] of line) {
    const p = [u + A, v + B];
    if (!drawnAsShapes(...p)) beyond++;
    assert.ok(toShape(p, LOOK.yellow) < 0, "no line at " + p); assert.ok(Math.hypot(...p) < FARTHEST - 6);
  }
  assert.ok(beyond, "all of it lies in the picture");
});
