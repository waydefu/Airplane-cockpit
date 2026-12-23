// SPDX-License-Identifier: GPL-2.0-only
// The layout that scripts/build-terrain.mjs bakes, against the way our aircraft takes. Needs no built pictures.
import test from "node:test";
import assert from "node:assert/strict";
import {GATES, GROUND_AROUND, MASTS, Mesh, OWN, REMOTE, buildAirport, g, groundAt, groundPoint} from "../scripts/build-terrain.mjs";
import {OBSTACLES, OUR_STAND, POINTS} from "../src/airport-logic.mjs";
import {OUTER_WHEEL, OUTLINE, WHEELBASE, noseWheelOf, parkedAt, pointOf} from "../src/aircraft-size-logic.mjs";
import {PANO, groundRings, panoU} from "../src/environment-logic.mjs";
import {buildRoute, poseAt} from "../src/tow-route-logic.mjs";

const U = 1362.5, V = 300;                 // origin of the baker frame in the runway frame
const EYE_AHEAD = 15.34;                   // metres from the main wheels to the flight-deck origin
// Stands in for the model of the parked aircraft: its outline, once at the ground and once above it.
const flat = [2, 8].flatMap(z => OUTLINE.map(([ahead, right]) => [EYE_AHEAD - ahead - 16.474, z - 4.39, -right]));
const model = {pos: flat.flat(), nrm: flat.flatMap(() => [0, 1, 0]), uv: flat.flatMap(() => [0, 0]), idx: []};
for (let i = 1; i < OUTLINE.length - 1; i++) model.idx.push(0, i, i + 1);

const near = new Mesh(), far = new Mesh();
buildAirport(near, far, [model, model]);
const standing = mesh => [...mesh.v, ...mesh.pv].filter(p => p[2] > .6).map(([a, b]) => [a + U, b + V]);

/** Metres from a point to the outline of the aircraft; 0 inside. */
function room(outline, [x, y]) {
  let least = Infinity, inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [x0, y0] = outline[j], [x1, y1] = outline[i], dx = x1 - x0, dy = y1 - y0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
    least = Math.min(least, Math.hypot(x - x0 - dx * t, y - y0 - dy * t));
    if (y0 > y !== y1 > y && x < x0 + (y - y0) * dx / dy) inside = !inside;
  }
  return inside ? 0 : least;
}

test("nothing baked stands within 7 m of our aircraft on the whole way to the runway", () => {
  const route = buildRoute(), pose = {}, points = [...standing(near), ...standing(far)];
  assert.ok(points.length > 10000);
  let least = Infinity, where = "";
  for (let s = 0; s <= route.end; s += 5) {
    poseAt(route, s, pose);
    const outline = OUTLINE.map(([ahead, right]) => pointOf(pose, ahead, right));
    for (const p of points) {
      if (Math.abs(p[0] - pose.u) > 50 || Math.abs(p[1] - pose.v) > 50) continue;
      const metres = room(outline, p);
      if (metres < least) [least, where] = [metres, `way ${s} m, point ${p.map(Math.round)}`];
    }
  }
  assert.ok(least >= 7, `${least.toFixed(1)} m at ${where}`);
});
test("stands are those of the airport table, and ours is left empty", () => {
  const [u, v] = pointOf(parkedAt(OUR_STAND), EYE_AHEAD);
  assert.ok(Math.hypot(OWN.a + U - u, OWN.b + V - v) < .01);
  assert.deepEqual(Object.keys(REMOTE).sort(), ["72", "73", "74", "86", "87", "88", "89", "90"]);
  const outline = OUTLINE.map(([ahead, right]) => pointOf(parkedAt(OUR_STAND), ahead, right));
  assert.ok(Math.min(...standing(near).map(p => room(outline, p))) > 7);
});
test("the bridges of the terminal stand where the chart shows its piers", () => {
  const front = OBSTACLES.find(row => row.id === "terminal piers").box[2];
  const building = near.v.filter(p => p[2] > 10 && p[2] < 19 && p[1] > 150 && p[0] > -320 && p[0] < 20).map(p => p[1] + V);
  assert.ok(Math.abs(Math.min(...building) - (front + 6 - 2.6)) < 1, String(Math.min(...building)));   // 2.6 m of roof
  for (const gate of GATES) assert.ok(gate.lead > 20);
});
test("wing tips on the way into a stand pass the floodlight masts", () => {
  for (const stand of [REMOTE[72], REMOTE[73], REMOTE[74]]) for (const [a, b] of MASTS)
    if (b > stand.b && b < 128) assert.ok(Math.abs(a - stand.a) > 17.9 + 4.5, `${stand.no}: ${Math.abs(a - stand.a)}`);
});

// ---- the picture of the ground
const colourAt = (u, v) => {
  groundAt(u - U, v - V);
  return {...g};
};
const isGrass = c => c.b < .5 * c.g && c.r < 1.5 * c.g && c.g < .2;
const isYellow = c => c.r > .2 && c.b < .5 * c.r;
const light = c => (c.r + c.g + c.b) / 3;

test("the ground picture has pavement under every wheel on the whole way, and grass between the taxiways", () => {
  const route = buildRoute(), pose = {}, around = parkedAt(OUR_STAND), concrete = [];
  for (let s = 0; s <= route.end; s += 1) {
    poseAt(route, s, pose);
    for (const wheel of [[WHEELBASE, 0], [0, OUTER_WHEEL], [0, -OUTER_WHEEL]]) {
      const [u, v] = pointOf(pose, ...wheel), c = colourAt(u, v);
      assert.ok(!isGrass(c), `grass at way ${s} m`);
      if (Math.hypot(u - around.u, v - around.v) < 120 && Math.abs(v - 217) > 6) concrete.push(light(c));   // the road crosses at v 217
    }
  }
  concrete.sort((a, b) => a - b);
  assert.ok(concrete[concrete.length >> 1] > .17 && concrete[concrete.length >> 3] > .1, "concrete around the stand, not asphalt");
  let grass = 0;
  for (let u = 700; u < 1100; u += 10) for (let v = 60; v < 340; v += 10) if (isGrass(colourAt(u, v))) grass++;
  assert.ok(grass > .8 * 40 * 28, `only ${grass} of ${40 * 28}`);
});
test("a yellow line leads the nose wheel to the runway", () => {
  const route = buildRoute(), pose = {};let yellow = 0, all = 0;
  for (let s = route.pushEnd + 5; s < route.hold; s += 1) {
    all++;
    if (isYellow(colourAt(...noseWheelOf(poseAt(route, s, pose))))) yellow++;
  }
  assert.ok(yellow > .8 * all, `${yellow} of ${all}`);
});
test("concrete goes on without a gap from N1 to the stands", () => {
  const line = u => POINTS["N1/CC"].v + (u - POINTS["N1/CC"].u) * (POINTS.N1.v - POINTS["N1/CC"].v) / (POINTS.N1.u - POINTS["N1/CC"].u);
  let places = 0, dark = 0, yellow = 0;
  for (let u = 1270; u < 1530; u += 10) for (let across = 12; across < 18; across += .05) {
    const c = colourAt(u, line(u) + across);
    places++;
    if (light(c) < .1) dark++;
    if (isYellow(c)) yellow++;               // only the lines that lead into the stands, no edge of the taxiway
  }
  assert.ok(dark < .03 * places, `${dark} of ${places} are dark`);
  assert.ok(yellow < .015 * places, `${yellow} of ${places} are yellow`);
});
test("the ground pictures are laid out around our parked flight deck, turned like its nose", () => {
  const pose = parkedAt(OUR_STAND), rings = groundRings(96), degree = Math.PI / 180, out = [0, 0];
  // Texel to place as src/environment.mjs draws it: rings by the row, degrees to the right of the nose by the column.
  // Only whole columns and rows, because between them the picture follows the straight sides of the triangles.
  for (const row of [0, 40, 70, 95]) for (const degrees of [PANO.left, -45, 0, 32, PANO.right]) {
    const column = Math.round((degrees - PANO.left) / (PANO.right - PANO.left) * 128), angle = PANO.left + (PANO.right - PANO.left) * column / 128;
    groundPoint(panoU(angle) + 1e-9, row / 96 + 1e-9, out);
    const want = pointOf(pose, EYE_AHEAD + rings[row] * Math.cos(angle * degree), rings[row] * Math.sin(angle * degree));
    assert.ok(Math.hypot(out[0] + U - want[0], out[1] + V - want[1]) < .01, `${row}, ${degrees}: ${out} is not ${want}`);
  }
  const deck = pointOf(pose, EYE_AHEAD);
  assert.ok(Math.hypot(GROUND_AROUND.along + U - deck[0], GROUND_AROUND.right + V - deck[1]) < 1e-6);
  assert.deepEqual([GROUND_AROUND.stand, GROUND_AROUND.u, GROUND_AROUND.v], ["88", OUR_STAND.u, OUR_STAND.v]);
  assert.ok(Math.abs(GROUND_AROUND.turnDeg - 32) < 1e-9);          // the scene was made for a heading of 150 degrees, this is 182
});
