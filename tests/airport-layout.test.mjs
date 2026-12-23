// SPDX-License-Identifier: GPL-2.0-only
// The layout that scripts/build-terrain.mjs bakes, against the way our aircraft takes. Needs no built pictures.
import test from "node:test";
import assert from "node:assert/strict";
import {GATES, MASTS, Mesh, OWN, REMOTE, buildAirport} from "../scripts/build-terrain.mjs";
import {OBSTACLES, OUR_STAND} from "../src/airport-logic.mjs";
import {OUTLINE, parkedAt, pointOf} from "../src/aircraft-size-logic.mjs";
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
