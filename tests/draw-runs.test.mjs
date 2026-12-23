// SPDX-License-Identifier: GPL-2.0-only
// Drawing less must not show less: what is left out, against every triangle of the real airport, seen from many places.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import {boxInView, ballInView, cutPieces, gather, visibleRuns} from "../src/draw-runs-logic.mjs";
import {PATCH, PATCHES, PATCH_TRIANGLES, LAND_TIERS, LAYERS, SEA_BELOW, chooseGrids, patchesInView, seaInSight, seaSquares, tileMesh} from "../src/land-mesh-logic.mjs";
import {GRIDS, MESH} from "../src/land-surface-logic.mjs";
import {FAR, createCatalogue, tileDistance} from "../src/land-tiles-logic.mjs";
import {placeStand} from "../src/stand-logic.mjs";
import {VEHICLES} from "../src/traffic-logic.mjs";
import {SIGHT_RADIUS} from "../src/region-logic.mjs";

const read = name => fs.readFileSync(new URL("../" + name, import.meta.url));
const file = zlib.gunzipSync(read("public/assets/rcss/airport.bin.gz")), size = file.readUInt32LE(4), head = JSON.parse(file.subarray(8, 8 + size));
const view = name => { const b = head.buffers[name], at = 8 + size + b.offset, Type = {Float32Array, Uint16Array, Uint32Array}[b.type]; return new Type(file.buffer.slice(file.byteOffset + at, file.byteOffset + at + b.length * Type.BYTES_PER_ELEMENT)); };
let seed = 5; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

/** Planes of a camera: eye, bearing to the right of straight ahead (-x) and downwards in radians, half the picture's width and height as tangents. */
function camera([ex, ey, ez], turn, down, across, up) {
  const c = Math.cos, s = Math.sin, ahead = [-c(turn) * c(down), -s(down), -s(turn) * c(down)], right = [s(turn), 0, -c(turn)];
  const top = [right[1] * ahead[2] - right[2] * ahead[1], right[2] * ahead[0] - right[0] * ahead[2], right[0] * ahead[1] - right[1] * ahead[0]];
  const planes = [], add = n => { const l = Math.hypot(...n); planes.push(...n.map(x => x / l), -(n[0] * ex + n[1] * ey + n[2] * ez) / l); };
  for (const sign of [-1, 1]) { add(ahead.map((x, i) => x * across + sign * right[i])); add(ahead.map((x, i) => x * up + sign * top[i])); }
  planes.push(...ahead, -(ahead[0] * ex + ahead[1] * ey + ahead[2] * ez) - 1);
  return planes;
}
const shows = (planes, position, corner) => boxInView(planes, [0, 1, 2, 0, 1, 2].map(c => position[corner * 3 + c]), 0);
const SEAT = [.24, .62, .52];

test("no triangle that can be seen is left out, from the seat, outside and in the air", () => {
  for (const name of ["airport", "plane"]) {
    const position = view(name + ".position"), index = view(name + ".index"), pieces = cutPieces(position, index, 0, index.length, 64);
    let drawn = 0, looks = 0;
    for (let n = 0; n < 60; n++) {
      const eye = n < 20 ? SEAT : n < 40 ? [random() * 80 - 40, random() * 12 - 3, random() * 80 - 40] : [random() * 1200 - 600, random() * 300, random() * 4000 - 2000];
      const planes = camera(eye, random() * 6.3, random() * .8 - .2, n % 2 ? .36 : 1.25, .78), most = 1 + n % 3;
      const runs = visibleRuns(pieces, planes, {most, spare: 400});
      assert.ok(runs.length <= most);
      runs.forEach(([start, count], i) => assert.ok(count > 0 && count % 3 === 0 && start + count <= index.length && (!i || start > runs[i - 1][0] + runs[i - 1][1])));
      for (let k = 0; k < index.length; k += 3) if ([0, 1, 2].some(c => shows(planes, position, index[k + c]))) assert.ok(runs.some(([a, b]) => k >= a && k < a + b), `${name}: triangle ${k / 3} is missing from ${eye}`);
      drawn += runs.reduce((sum, r) => sum + r[1], 0) / index.length; looks++;
    }
    assert.ok(drawn / looks < .8, `${name}: nothing is saved, ${(drawn / looks).toFixed(2)}`);
  }
});
test("the motorway is not drawn when the seat looks ahead, but it is from where it can be seen", () => {
  const position = view("airport.position"), index = view("airport.index"), part = head.meshes.airport.parts.find(p => p.group === 4), before = index.slice();
  gather(position, index, part.start, part.count, 250);
  const corners = list => Array.from({length: part.count / 3}, (_, i) => list.subarray(part.start + 3 * i, part.start + 3 * i + 3).join()).sort();
  assert.deepEqual(corners(index), corners(before), "gathering loses or turns no triangle");
  assert.deepEqual(index.subarray(0, part.start), before.subarray(0, part.start));
  const pieces = cutPieces(position, index, part.start, part.count, 64);
  const runs = (eye, turn, down = 0) => visibleRuns(pieces, camera(eye, turn, down, 1.25, .78), {most: 1, spare: 4000}).length;
  assert.equal(runs(SEAT, 0), 0); assert.equal(runs([40, 0, 0], Math.PI), 1); assert.equal(runs([100, 90, -900], 2.6, .1), 1);
});
test("nearby stretches are joined, and never more draws than allowed", () => {
  // Ten triangles in a row, one metre apart, each a piece of its own; the camera is a slab between two planes.
  const position = [], index = [];
  for (let i = 0; i < 10; i++) { position.push(i, 0, 0, i + .4, 0, 0, i, .4, 0); index.push(3 * i, 3 * i + 1, 3 * i + 2); }
  const pieces = cutPieces(position, index, 0, 30, 1), all = new Float64Array(0);
  assert.deepEqual(visibleRuns(pieces, all, {most: 1, spare: 0}), [[0, 30]]);
  assert.deepEqual(visibleRuns(pieces, [1, 0, 0, -3.5, -1, 0, 0, 5.2], {most: 1, spare: 0}), [[12, 6]]);
  assert.deepEqual(visibleRuns(pieces, [1, 0, 0, -99], {most: 1, spare: 0}), []);
  const holes = {from: pieces.from, boxes: pieces.boxes.slice()}; for (const i of [2, 5, 6, 7]) holes.boxes.fill(-50, i * 6, i * 6 + 6);
  const right = [1, 0, 0, .1];
  assert.deepEqual(visibleRuns(holes, right, {most: 3, spare: 0}), [[0, 6], [9, 6], [24, 6]]);
  assert.deepEqual(visibleRuns(holes, right, {most: 3, spare: 1}), [[0, 15], [24, 6]]);
  assert.deepEqual(visibleRuns(holes, right, {most: 2, spare: 0}), [[0, 15], [24, 6]]);
  assert.deepEqual(visibleRuns(holes, right, {most: 1, spare: 0}), [[0, 30]]);
});
test("a vehicle counts as seen as long as any corner of it may be", () => {
  const position = view("movers.position"), index = view("movers.index"), reach = Number(read("src/environment.mjs").toString().match(/VEHICLE_REACH=(\d+)/)[1]);
  for (const p of head.meshes.movers.parts) { assert.ok(VEHICLES.some(v => v.name === p.name), p.name); for (let k = p.start; k < p.start + p.count; k++) assert.ok(Math.hypot(...position.subarray(index[k] * 3, index[k] * 3 + 3)) < reach, p.name); }
  assert.ok(ballInView([1, 0, 0, 0], -5, 0, 0, 6)); assert.ok(!ballInView([1, 0, 0, 0], -7, 0, 0, 6));
});
test("patches of a tile have exactly the points of the grid they stand for", () => {
  const {at} = tileMesh(PATCH);
  for (const n of GRIDS) {
    const across = n / PATCH, points = new Set(), {at: whole} = tileMesh(n), rim = new Set();
    assert.ok(Number.isInteger(across));
    for (let k = 0; k < across * across; k++) for (let i = 0; i < at.length; i += 3) {
      const x = Math.fround((k % across + at[i]) * Math.fround(1 / across)), z = Math.fround((Math.floor(k / across) + at[i + 2]) * Math.fround(1 / across));
      if (!at[i + 1]) points.add(x + "," + z); else if (Math.min(x, z, 1 - x, 1 - z) <= 0) rim.add(x + "," + z);
    }
    const expected = down => new Set(Array.from({length: whole.length / 3}, (_, i) => i * 3).filter(i => whole[i + 1] === down).map(i => whole[i] + "," + whole[i + 2]));
    assert.deepEqual([...points].sort(), [...expected(0)].sort()); assert.deepEqual([...rim].sort(), [...expected(1)].sort());
    assert.equal((MESH - 1) % n, 0);
  }
  assert.equal(PATCH_TRIANGLES, tileMesh(PATCH).triangles);
  assert.ok(PATCHES * PATCH_TRIANGLES >= Math.max(...Object.values(LAND_TIERS).map(t => t.triangles)) - PATCH_TRIANGLES && PATCHES >= 2 * LAYERS, "room for every patch");
});
test("a patch is left out only when none of it can be seen, and the nearest come first", () => {
  assert.deepEqual(patchesInView(1, 100, 0, 0, () => false), [0]);
  const all = () => true, sorted = list => [...list].sort((a, b) => a - b);
  for (const [e, s, first] of [[500, 500, 0], [-500, 500, 3], [500, -500, 12], [-500, -500, 15]]) {
    const seen = patchesInView(4, 400, e, s, all);
    assert.equal(seen[0], first); assert.deepEqual(sorted(seen), Array.from({length: 16}, (_, i) => i));
  }
  // Only what lies more than 520 m to the east: patches are 100 m wide, those of the last two columns reach that far.
  assert.deepEqual(sorted(patchesInView(4, 400, 400, 0, (e, s, part) => e + 200 * part > 520)), [3, 7, 11, 15]);
  assert.deepEqual(sorted(patchesInView(4, 400, 400, 0, (e, s, part) => e + 200 * part > 480)), [2, 3, 6, 7, 10, 11, 14, 15]);
  assert.deepEqual(sorted(patchesInView(2, 400, 0, 0, (e, s, part) => s - 200 * part < -1)), [0, 1]);
});
test("patches out of sight save triangles and do not change the shape of the ground", () => {
  const tile = (distance, seen) => ({t: {errors: [20, 5, 1], size: 1000}, distance, patches: GRIDS.map(n => Array(Math.ceil((n / PATCH) ** 2 * seen)))});
  const shape = (tiles, most) => { const total = chooseGrids(tiles, most); return [tiles.map(q => q.grid), total]; };
  const whole = GRIDS.map(n => tileMesh(n).triangles), places = [200, 2000, 6000, 30000];
  assert.deepEqual(shape(places.map(d => tile(d, .25)), 1e6), [[2, 2, 1, 0], (4 + 4 + 1 + 1) * PATCH_TRIANGLES]);
  for (const most of [6000, 12000, 20000, 40000]) {
    const [part, drawn] = shape(places.map(d => tile(d, .25)), most), [half] = shape(places.map(d => tile(d, .5)), most);
    assert.deepEqual(part, half); assert.ok(drawn <= most);
    assert.ok(part.reduce((sum, g) => sum + whole[g], 0) <= most, "whole tiles have to fit");
    // What is drawn has to fit as well: patches have more skirts than a whole tile.
    assert.ok(shape(places.map(d => tile(d, 1)), most)[1] <= most);
  }
});
test("the sea is drawn wherever it could be seen, and not at the stand", () => {
  const index = JSON.parse(read("public/scenery/taiwan/index.json")), catalogue = createCatalogue(index), stand = placeStand(index), squares = seaSquares(catalogue);
  assert.equal(seaInSight(squares, {...stand, height: stand.height + .7}), false);
  for (const height of [91, 305, 914, 9000]) assert.equal(seaInSight(squares, {...stand, height}), true, `${height} m`);
  assert.equal(seaInSight(squares, {x: -180480 + 7.9 * 40960, y: stand.y, height: 3}), true, "beside the open sea");
  // Just inside the edge of the region, wherever that is, there may be nothing but the sea mesh beyond.
  const roots = catalogue.roots.map(k => k.split("/").slice(1).map(Number)), east = roots.filter(([c, r]) => !roots.some(q => q[0] === c + 1 && q[1] === r));
  assert.ok(east.length > 2);
  for (const [c, r] of east) assert.equal(seaInSight(squares, {x: catalogue.grid.west + (c + 1) * 40960 - 900, y: catalogue.grid.north - (r + .5) * 40960, height: 2}), true, `east of ${c}/${r}`);
  assert.ok(Math.min(...index.packs.flatMap(p => p.tiles.map(t => t[1]))) >= 0, "ground below the sea would no longer hide it");
  assert.match(read("src/land-shaders.mjs").toString(), new RegExp(`1e-6-${SEA_BELOW}\\.-far`));
  // By the numbers of the shaders: from any height at which it is left out, it lies behind the edge of the last tile.
  const nearest = Math.min(FAR, ...squares.map(q => Math.hypot(Math.max(q.west - stand.x, 0, stand.x - q.west - q.size), Math.max(q.north - q.size - stand.y, 0, stand.y - q.north))));
  assert.ok(nearest > 20000 && nearest <= Math.min(...[...catalogue.sea].map(k => tileDistance(catalogue, k, {x: stand.x, y: stand.y, height: 0}))));
  for (let height = 0; height < 60; height += 2) if (!seaInSight(squares, {...stand, height})) {
    const edge = -height / nearest - nearest / (2 * SIGHT_RADIUS);
    for (let far = nearest; far < 135000; far += 500) assert.ok(-(height + SEA_BELOW) / far - .0004 - far / (2 * SIGHT_RADIUS) < edge, `${height} m, ${far} m away`);
  }
});
test("looking up from the seat, aircraft and buildings below every window are left out, and nothing else", () => {
  const index = view("airport.index"), position = view("airport.position"), pieces = cutPieces(position, index, 0, index.length, 64);
  const everywhere = new Float64Array([0, 1, 0, 1e6]), options = {most: 1e9, spare: -1}, count = runs => runs.reduce((sum, [, n]) => sum + n, 0);
  const all = visibleRuns(pieces, everywhere, options); assert.equal(count(all), index.length);
  assert.deepEqual(visibleRuns(pieces, everywhere, {...options, reaches: () => true}), all);
  assert.deepEqual(visibleRuns(pieces, everywhere, {...options, reaches: () => false}), []);
  // Only what reaches higher than 10 m above the eye: every piece with such a corner stays.
  const kept = visibleRuns(pieces, everywhere, {...options, reaches: ({min, max}) => max.y > 10 && min.y <= max.y}), drawn = k => kept.some(([a, n]) => k >= a && k < a + n);
  assert.ok(count(kept) > 0 && count(kept) < index.length);
  for (let k = 0; k < index.length; k++) if (position[index[k] * 3 + 1] > 10) assert.ok(drawn(k));
});
