// SPDX-License-Identifier: GPL-2.0-only
// The lamps of cars on the motorway and on the vehicles of the airport.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {gunzipSync} from "node:zlib";
import {CORNER_EVERY, LANES, motorwayWay, roadLamps, roadTime} from "../src/road-lamps-logic.mjs";
import {VEHICLES, createTraffic} from "../src/traffic-logic.mjs";
import {runwayPose} from "../src/environment-logic.mjs";

const raw = gunzipSync(fs.readFileSync(new URL("../public/assets/rcss/airport.bin.gz", import.meta.url))), size = raw.readUInt32LE(4), {buffers} = JSON.parse(raw.subarray(8, 8 + size));
const view = (name, Type) => { const {offset, length} = buffers[name], from = raw.byteOffset + 8 + size + offset; return new Type(raw.buffer.slice(from, from + length * Type.BYTES_PER_ELEMENT)); };
const way = motorwayWay({position: view("lights.position", Float32Array), color: view("lights.color", Uint8Array), info: view("lights.info", Float32Array)});

test("the way of the cars is the motorway: one line without a jump, few enough corners for a shader", () => {
  const corners = way.length / 3;
  assert.equal(corners, Math.ceil(159 / CORNER_EVERY)); assert.ok(corners < 80);
  for (let i = 3; i < way.length; i += 3) {
    const step = Math.hypot(way[i] - way[i - 3], way[i + 2] - way[i - 1]);
    assert.ok(step > 100 && step < 200, `corner ${i / 3}: ${step} m`);
  }
});
test("cars keep to their lanes on the road, east and west on their own side", () => {
  const {car, look} = roadLamps(8700, () => .5);
  assert.equal(car.length / 3, look.length / 2); assert.ok(car.length / 3 < 700, "one small draw");
  for (let i = 0; i < car.length; i += 3) if (Math.abs(car[i + 2]) > 5.5) {
    assert.ok(Math.abs(car[i + 1]) < 14, "on the road, 28 m wide"); assert.equal(Math.sign(car[i + 1]), Math.sign(car[i + 2]), "drives on the right");
  }
  assert.ok(LANES.every(([, speed]) => speed > 5.5 && speed <= 25), "faster than the numbers that mean a vehicle, not faster than allowed");
});
test("every vehicle of the airport has two lamps ahead and two astern, outside its body", () => {
  const {car, look} = roadLamps(1000, () => .5);
  VEHICLES.forEach(({front, back, half}, i) => {
    const own = []; for (let k = 0; k < car.length / 3; k++) if (car[3 * k + 2] === -1 - i) own.push([car[3 * k], car[3 * k + 1], look[2 * k + 1]]);
    assert.equal(own.length, 4);
    for (const [along, side, way] of own) { assert.ok(way > 0 ? along > front : along < back); assert.ok(Math.abs(side) < half); }
  });
});
test("the lamps and their light point where the vehicle drives", () => {
  const traffic = createTraffic(), read = name => fs.readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
  VEHICLES.forEach((_, i) => {
    const [u, v, heading] = traffic.place(i, [0, 0, 0]), [x, z, turn] = runwayPose([u, v, heading], []), [a, b] = runwayPose([u + Math.cos(heading), v + Math.sin(heading), 0], []);
    assert.ok(Math.hypot(a - x + Math.cos(turn), b - z - Math.sin(turn)) < 1e-6, "ahead is (-cosine, sine)");
  });
  assert.match(read("road-lamps.mjs"), /ahead=vec2\(-m\.z,m\.w\)/);
  assert.match(read("environment-outside.mjs"), /ahead=vec2\(-uMovers\[i\]\.z,uMovers\[i\]\.w\)/);
});
test("cars go on only with a picture that is drawn anyway, without a jump, and not at the cheapest quality", () => {
  const read = name => fs.readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
  assert.ok(Math.abs(roadTime(5, 10, 10.03) - 5.03) < 1e-9); assert.ok(Math.abs(roadTime(5, 10, 99) - 5.1) < 1e-9, "after a long rest"); assert.equal(roadTime(5, 10, 3), 5);
  assert.doesNotMatch(read("ambient-logic.mjs"), /road|motorway/i, "they ask for no picture");
  assert.match(read("environment.mjs"), /uCars:v1\(\+\(tier!=="low"\)\)/); assert.match(read("environment.mjs"), /uCars\.value=\+\(id!=="low"\);relight\(\)/);
  assert.match(read("airport-lamps.mjs"), /road\.points\.visible = cars && /); assert.match(read("environment-outside.mjs"), /uLamp\*uCars<\.05/);
});
