// SPDX-License-Identifier: GPL-2.0-only
// The way from the stand to the runway against what is really drawn: buildings, masts, bridges and parked aircraft of the
// airport's file, and the vehicles that drive by. tow-route.test.mjs does the same with the numbers of the chart.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {gunzipSync} from "node:zlib";
import {routeGoal, standingAt} from "../src/motion-logic.mjs";
import {HULL} from "../src/outside-logic.mjs";
import {poseMatrix, poseOf} from "../src/pose-logic.mjs";
import {runwayPose, STAND} from "../src/environment-logic.mjs";
import {BUS} from "../src/passenger-logic.mjs";
import {VEHICLES, WAY} from "../src/traffic-logic.mjs";

const packed = gunzipSync(fs.readFileSync(new URL("../public/assets/rcss/airport.bin.gz", import.meta.url)));
const head = packed.readUInt32LE(4), json = JSON.parse(packed.subarray(8, 8 + head)), bytes = packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length);
const view = (name, Type) => {const b = json.buffers[name]; return new Type(bytes, 8 + head + b.offset, b.length);};
const CELL = 40, cells = new Map(), cell = (x, z) => Math.floor(x / CELL) + "," + Math.floor(z / CELL);
const known = new Set();
const keep = (x, y, z, name) => {
  const place = name + [x, y, z].map(Math.round); // one point for each metre is enough
  if (known.has(place)) return;
  known.add(place);
  if (y < STAND.groundY + .2 || y > 9) return; // on the ground, or over the fin
  const key = cell(x, z);
  if (!cells.has(key)) cells.set(key, []);
  cells.get(key).push([x, y, z, name]);
};
for (const name of ["airport", "plane"]) {
  const p = view(name + ".position", Float32Array), index = view(name + ".index", Uint16Array);
  // The edges of every triangle, in steps of 2 m.
  for (let i = 0; i < index.length; i++) {
    const a = index[i] * 3, b = index[i % 3 === 2 ? i - 2 : i + 1] * 3, steps = Math.max(1, Math.ceil(Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]) / 2));
    for (let k = 0; k < steps; k++) keep(...[0, 1, 2].map(c => p[a + c] + (p[b + c] - p[a + c]) * k / steps), name);
  }
}
WAY.forEach(([u, v], i) => {
  const [a, b] = WAY[(i + 1) % WAY.length], steps = Math.ceil(Math.hypot(a - u, b - v) / 2);
  for (let k = 0; k < steps; k++) {const [x, z] = runwayPose([u + (a - u) * k / steps, v + (b - v) * k / steps, 0], []); keep(x, STAND.groundY + 1.5, z, "traffic");}
});
for (let i = 0; i <= 12; i++) for (const side of [-.5, .5]) for (const up of [.5, 1.5, BUS.size[2]]) keep(BUS.x + (i / 12 - .5) * BUS.size[0], STAND.groundY + up, BUS.z + side * BUS.size[1], "bus"); // heading 0

/** Metres between a point in the frame of the aircraft and its hull. */
const fromHull = p => Math.min(...HULL.map(([a, b, radius]) => {
  const d = b.map((x, i) => x - a[i]), along = d.reduce((sum, x, i) => sum + (p[i] - a[i]) * x, 0) / d.reduce((sum, x) => sum + x * x, 0), k = Math.min(1, Math.max(0, along));
  return Math.hypot(...p.map((x, i) => x - a[i] - d[i] * k)) - radius;
}));

test("nothing that is drawn stands in the way from the stand to the runway",() => {
  const end = routeGoal("lineUp"), least = {airport: Infinity, plane: Infinity, traffic: Infinity, bus: Infinity}, at = [0, 0, 0];
  for (let way = 0; way <= end; way += 4) {
    const motion = standingAt(way, end), m = poseMatrix(poseOf(motion), new Float64Array(16)), [x, z] = runwayPose([motion.u, motion.v, 0], []);
    const near = new Set([-CELL, 0, CELL].flatMap(a => [-CELL, 0, CELL].map(b => cell(x + a, z + b))));
    for (const key of near) for (const [px, py, pz, name] of cells.get(key) || []) {
      const d = [px - m[12], py - m[13], pz - m[14]];
      for (let i = 0; i < 3; i++) at[i] = d[0] * m[4 * i] + d[1] * m[4 * i + 1] + d[2] * m[4 * i + 2];
      if (Math.abs(at[0] - 16) < 60 && Math.abs(at[2]) < 60) least[name] = Math.min(least[name], fromHull(at));
    }
  }
  assert.ok(least.airport > 25, "buildings and masts: " + least.airport);
  assert.ok(least.bus > 7, "the bus of the passengers: " + least.bus);
  assert.ok(least.plane > 20, "parked aircraft: " + least.plane);
  assert.ok(least.traffic > Math.max(...VEHICLES.map(v => v.half)) + 3, "vehicles on the roads: " + least.traffic);
});
