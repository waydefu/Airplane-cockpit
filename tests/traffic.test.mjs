// SPDX-License-Identifier: GPL-2.0-only
// The vehicles that drive past, and what waits beside the road at the nose of stand 88.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {HELD, SPEED, VEHICLES, WAY, createTraffic} from "../src/traffic-logic.mjs";
import {BRIDGE_STANDS, OUR_STAND, STANDS} from "../src/airport-logic.mjs";
import {OUTLINE, parkedAt, pointOf} from "../src/aircraft-size-logic.mjs";
import {CREW, placePerson} from "../src/ground-crew-logic.mjs";
import {VEHICLES as SERVING, VEHICLE_IDS, placeVehicle} from "../src/ground-layout.mjs";
import {buildRoute, poseAt} from "../src/tow-route-logic.mjs";
import {runwayPose, sceneToRunway} from "../src/environment-logic.mjs";
import {MASTS, Mesh, buildAirport, buildMovers} from "../scripts/build-terrain.mjs";
import {between, facesOf, solids} from "./solid-kit.mjs";

const [U, V] = sceneToRunway([0, 0]);
const none = {pos: [], nrm: [], uv: [], idx: []}, near = new Mesh(), far = new Mesh();
buildAirport(near, far, [none, none]);
const standing = solids([near, far].flatMap(mesh => facesOf(mesh, U, V)), .2, 3.1);
const toLine = ([x, y], line) => Math.min(...line.slice(1).map(([x1, y1], i) => {
  const [x0, y0] = line[i], dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t);
}));
/** From the layout plan of 2016: width and middle of the roads that are used, not taken from src/airport-logic.mjs. */
const PLAN = [
  [8, [[1296, 290.1], [1613, 290.1]]], [8, [[1006, 495], [1100, 490], [1240, 480.5], [1380, 469], [1490, 459], [1540, 444], [1640, 413.2]]],
  [9, [[1014, 574.3], [1059, 573], [1077, 582], [1142, 579], [1240, 572.5], [1300, 569.5], [1400, 563], [1500, 557], [1537, 544]]],
  [11.5, [[1611, 291], [1615, 304], [1625, 341], [1634, 374], [1642, 398], [1645, 412]]], [7, [[1531, 449], [1531.5, 480], [1534.2, 520], [1537, 544]]],
  [8, [[1006, 495], [1008, 500], [1011, 520], [1013.5, 560], [1014, 574]]]
];
const JUNCTIONS = [[1613, 290], [1645, 412], [1533, 446], [1537, 544], [1014, 574], [1006, 495]];
/** Corners and sides of a vehicle on the ground, the rear first. */
const shape = ({front, back, half}, [u, v, heading], more = 0) => [back - more, (back * 2 + front) / 3, (back + front * 2) / 3, front + more].flatMap(x => [-half - more, half + more].map(y =>
  [u + x * Math.cos(heading) - y * Math.sin(heading), v + x * Math.sin(heading) + y * Math.cos(heading)]));
/** The same as a shape: right behind, left behind, left in front, right in front. */
const plate = ({front, back, half}, [u, v, heading]) => [[back, -half], [back, half], [front, half], [front, -half]].map(([x, y]) => [u + x * Math.cos(heading) - y * Math.sin(heading), v + x * Math.sin(heading) + y * Math.cos(heading)]);
const own = (at, [u, v, heading]) => [(at[0] - u) * Math.cos(heading) + (at[1] - v) * Math.sin(heading), -(at[0] - u) * Math.sin(heading) + (at[1] - v) * Math.cos(heading)];
const beside = (row, place, at) => { const [x, y] = own(at, place); return Math.hypot(Math.max(0, row.back - x, x - row.front), Math.max(0, Math.abs(y) - row.half)); };
/** Each vehicle on every metre of the whole way. */
const everywhere = visit => {
  const traffic = createTraffic(), place = [0, 0, 0];
  for (let s = 0; s < traffic.total + 5; s += 1) { traffic.move(1 / SPEED); VEHICLES.forEach((row, i) => visit(row, traffic.place(i, place), i)); }
};
const stands = [...Object.values(STANDS), ...Object.values(BRIDGE_STANDS)].map(stand => ({id: stand.id, outline: OUTLINE.map(([ahead, right]) => pointOf(parkedAt(stand), ahead, right))}));

/** The gap in the plan of 2016: the islands beside it end at v 277 and begin at v 302. The road reaches it at u 1296; CC has its edge at u 1258. */
const inGap = ([u, v]) => u > 1258 + 8 && u < 1296 + 2 && v > 277 && v < 302;
test("vehicles stay on the roads of the plan, all the way round", () => {
  let turning = 0;
  const seen = [];
  everywhere((row, place) => {
    seen.push([place[0], place[1]]);
    for (const p of shape(row, place)) {
      const off = Math.min(...PLAN.map(([width, line]) => toLine(p, line) - width / 2));
      if (off <= .3) continue;
      // Where two roads meet the corner is round. The first road ends at u 1296: behind it they turn, in the gap that the plan leaves open.
      if (JUNCTIONS.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 19)) { assert.ok(off < 2.6, `${row.name} ${off.toFixed(1)} m beside the road at ${p}`); continue; }
      assert.ok(inGap(p), `${row.name} ${off.toFixed(1)} m beside the road at ${p}`);
      turning++;
    }
  });
  assert.ok(turning > 50);
  for (const [, line] of PLAN) for (const p of line) assert.ok(seen.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 9), `nobody comes past ${p}`);
});
test("they keep to the right, so two that meet have room", () => {
  everywhere((row, [u, v, heading]) => {
    for (const [, line] of PLAN) for (let i = 1; i < line.length; i++) {
      const [[a, b], [c, d]] = [line[i - 1], line[i]], length = Math.hypot(c - a, d - b), x = (c - a) / length, y = (d - b) / length, s = (u - a) * x + (v - b) * y;
      if (s < 22 || s > length - 22 || toLine([u, v], line) > 5) continue;
      const right = (v - b) * x - (u - a) * y;
      assert.ok(right * Math.sign(Math.cos(heading) * x + Math.sin(heading) * y) > .9, `${row.name} at ${u}, ${v}`);
    }
  });
  const traffic = createTraffic(), places = VEHICLES.map(() => [0, 0, 0]);
  for (let t = 0; t < traffic.total / SPEED; t += .25) {
    traffic.move(.25);
    places.forEach((p, i) => traffic.place(i, p));
    for (let i = 0; i < places.length; i++) for (let k = 0; k < places.length; k++) if (i !== k)
      for (const p of shape(VEHICLES[k], places[k])) assert.ok(beside(VEHICLES[i], places[i], p) > .8, `${VEHICLES[i].name} and ${VEHICLES[k].name} after ${t} s`);
  }
});
test("nothing baked and no aircraft stands in their way, and they stay away from ours", () => {
  everywhere((row, place) => {
    const shape = plate(row, place), {metres, at} = standing(shape, 3);
    assert.ok(metres > .6, `${row.name} at ${place.slice(0, 2)} is ${metres.toFixed(1)} m from what stands at ${at}`);
    for (const {id, outline} of stands) if (outline.some(p => Math.hypot(p[0] - place[0], p[1] - place[1]) < 45)) assert.ok(between(shape, outline) > 2, `${row.name} at stand ${id}`);
    for (const [a, b] of MASTS) assert.ok(beside(row, place, [a + U, b + V]) > 1.5, `${row.name} at a mast`);
  });
  const route = buildRoute(), pose = {};
  for (let s = 0; s <= route.end; s += 4) {
    poseAt(route, s, pose);
    if (s > 0) for (const [ahead, right] of OUTLINE) { const p = pointOf(pose, ahead, right); assert.ok(toLine(p, [...WAY, WAY[0]]) > 4, `our aircraft crosses their way ${s} m after stand 88`); }
  }
});
test("a wall or a house in their way would be noticed, though it has no corner at the height of a vehicle", () => {
  const upright = (a, b, height) => [[[...a, 0], [...b, 0], [...b, height]], [[...a, 0], [...b, height], [...a, height]]], bus = VEHICLES.find(row => row.name === "bus");
  const wall = solids(upright([1450, 260], [1450, 305], 9), .2, 3.1), roof = solids([[[1400, 250, 8], [1500, 250, 8], [1450, 330, 8]]], .2, 3.1);
  assert.equal(wall(plate(bus, [1450, 292, 0]), 3).metres, 0);
  assert.ok(Math.abs(wall(plate(bus, [1441.6, 292, 0]), 3).metres - 2) < 1e-9);
  assert.equal(wall(plate(bus, [1430, 292, 0]), 3).metres, Infinity);
  assert.equal(roof(plate(bus, [1450, 292, 0]), 3).metres, Infinity, "they pass under what is higher");
  assert.equal(between([[0, 0], [10, 0], [10, 10], [0, 10]], [[4, 4], [5, 4], [5, 5]]), 0, "one within the other");
});
test("the models that drive are as large as the rules take them to be", () => {
  const {mesh, parts} = buildMovers();
  assert.deepEqual(parts.map(p => p.name).sort(), VEHICLES.map(row => row.name).sort());
  for (const {name, start, count} of parts) {
    const row = VEHICLES.find(v => v.name === name), points = mesh.i.slice(start, start + count).map(i => mesh.v[i]);
    const [front, back, half, top] = [Math.max(...points.map(p => p[0])), Math.min(...points.map(p => p[0])), Math.max(...points.map(p => Math.abs(p[1]))), Math.max(...points.map(p => p[2]))];
    assert.ok(Math.abs(front - row.front) < .06 && Math.abs(back - row.back) < .06, `${name}: ${front}, ${back}`);
    assert.ok(half <= row.half + .06 && half > row.half - .1, `${name}: ${half}`);
    assert.ok(top <= 3.1, `${name} is ${top} m high`);
  }
});
test("the page draws them where they are, and turned the way they drive", () => {
  // By hand: the nose at stand 88 points square to the runway, away from it; x aft, z to the left of who looks. Runway 10 runs to its left.
  const out = [0, 0, 0];
  const close = (a, b, text) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-6, `${text}: ${a} is not ${b}`));
  for (const [u, v, x, z] of [[U, V, 0, 0], [U + 100, V, 0, 100], [U, V + 100, -100, 0]]) close(runwayPose([u, v, 0], out).slice(0, 2), [x, z], `${u}, ${v}`);
  // The models face -x; turned by the angle about y that three uses, the front points to (-cos, sin). It has to point to where the way goes on.
  const traffic = createTraffic(), place = [0, 0, 0], ahead = [0, 0, 0];
  for (let s = 0; s < traffic.total; s += 20) {
    traffic.move(20 / SPEED); traffic.place(1, place);
    const [x, z, turn] = runwayPose(place, out), [X, Z] = runwayPose([place[0] + Math.cos(place[2]), place[1] + Math.sin(place[2]), 0], ahead);
    close([-Math.cos(turn), Math.sin(turn)], [X - x, Z - z], `after ${s} m`);
  }
  const source = readFileSync(new URL("../src/environment.mjs", import.meta.url), "utf8");
  assert.match(source, /places\.forEach\(\(p,i\)=>\{const \[x,z,turn\]=L\.runwayPose\(traffic\.place\(i,spot\),pose\);p\.set\(x,z,Math\.cos\(turn\),Math\.sin\(turn\)\);Object\.assign\(rides\[i\],\{x,z,turn\}\);\}\);/);
  assert.match(source, /uMovers:\{value:places\}/);
  // The shader turns every corner and its normal: its own formula has to bring the front, -x, to where the way goes on.
  const shader = readFileSync(new URL("../src/environment-shaders.mjs", import.meta.url), "utf8");
  const formula = shader.match(/vec3 turned\(vec3 p,vec4 m\)\{return vec3\(([^;]+)\);\}/)[1], turned = new Function("p", "m", `return [${formula}]`);
  for (let turn = -3; turn < 4; turn += .7) {
    const m = {x: 40, y: 50, z: Math.cos(turn), w: Math.sin(turn)};
    close(turned({x: -1, y: 0, z: 0}, m), [-Math.cos(turn), 0, Math.sin(turn)], `the front, turned by ${turn}`);
    close(turned({x: 0, y: 2, z: 1}, m), [Math.sin(turn), 2, Math.cos(turn)], `the left side, turned by ${turn}`);
  }
  assert.match(shader, /vec4 w=vec4\(turned\(position,m\)\+vec3\(m\.x,\$\{f\(GROUND\)\},m\.y\),1\.\);/);
  assert.match(shader, /vN=normalize\(turned\(normal,m\)\);/);
  assert.match(source, /drove=moveTraffic\(step,moving\)/);
});
test("with reduced motion they stand, but a held road is still cleared", () => {
  const traffic = createTraffic(), place = [0, 0, 0], all = () => VEHICLES.map((_, i) => [...traffic.place(i, place)]);
  while (traffic.clear) traffic.move(.1);
  const before = all();
  assert.equal(traffic.move(1, false), false);
  assert.deepEqual(all(), before);
  traffic.hold(true);
  let seconds = 0;
  while (traffic.move(.1, false)) { seconds += .1; assert.ok(seconds < 20, "the tractor would wait for ever"); }
  assert.ok(traffic.clear && seconds > .5);
  const after = all();
  assert.equal(traffic.move(1, false), false);
  assert.deepEqual(all(), after, "then they stand again");
  traffic.hold(false);
  assert.equal(traffic.move(1, false), false);
  assert.equal(traffic.move(1), true);
});
test("when the road at our nose is needed they wait before it, and go on afterwards", () => {
  const traffic = createTraffic(), place = [0, 0, 0], before = VEHICLES.map((_, i) => [...traffic.place(i, [0, 0, 0])]);
  const on = () => VEHICLES.some((row, i) => shape(row, traffic.place(i, place)).some(p => p[1] > 283 && p[1] < 297 && p[0] > HELD.from + 1 && p[0] < HELD.to - 1));
  assert.ok(HELD.from < OUR_STAND.u - 9 && HELD.to > OUR_STAND.u + 9);
  let busy = 0;
  for (let t = 0; t < traffic.total / SPEED; t += .1) { traffic.move(.1); if (on()) { busy++; assert.equal(traffic.clear, false, `${t} s`); } }
  assert.ok(busy > 100, "somebody drives past our nose");
  while (!on()) traffic.move(.1);
  traffic.hold(true);
  for (let t = 0; t < 15; t += .1) traffic.move(.1);
  assert.ok(traffic.clear, "who was on it has left");
  for (let t = 0; t < 900; t += .1) { traffic.move(.1); assert.ok(!on() && traffic.clear, `somebody drives in after ${t} s`); }
  const places = VEHICLES.map((_, i) => [...traffic.place(i, place)]);
  places.forEach((p, i) => places.forEach((q, k) => { if (i !== k) for (const at of shape(VEHICLES[k], q)) assert.ok(beside(VEHICLES[i], p, at) > .8, "they wait one behind the other"); }));
  traffic.move(1);
  assert.deepEqual(VEHICLES.map((_, i) => [...traffic.place(i, place)]), places, "they stand");
  traffic.hold(false);
  let again = 0;
  for (let t = 0; t < 300; t += .1) { traffic.move(.1); if (on()) again++; }
  assert.ok(again > 50 && before.length === 4);
});
test("under the bridges nobody is higher than 3.1 m", () => {
  const source = readFileSync(new URL("../scripts/build-terrain.mjs", import.meta.url), "utf8");
  for (const name of ["tug", "dolly", "pickup", "bus", "fuel"]) {
    const text = source.match(new RegExp(`\\n    ${name}\\(.*`))[0], heights = [...text.matchAll(/m\.box\(([^{]*)/g)].map(m => +m[1].split(",")[5]);
    assert.ok(heights.length > 1 && Math.max(...heights) <= 3.1, `${name}: ${Math.max(...heights)}`);
  }
});
test("nobody and nothing of stand 88 stands on the road at its nose, waiting or at work", () => {
  // The edges of the road, v 286.1 and 294.1, in the frame of the parked aircraft: x aft.
  const deck = pointOf(parkedAt(OUR_STAND), 15.34)[1], [south, north] = [deck - 294.1, deck - 286.1], out = {};
  assert.ok(north > -8.2 && north < -7.2, `${north}`);
  for (const id of VEHICLE_IDS) for (const phase of SERVING[id].service ? ["arriving", "active", "leaving", ""] : [""]) for (let progress = 0; progress <= 1; progress += .02) {
    placeVehicle(id, phase ? {phase, progress, next: "", docked: true} : null, out);
    const [length, width] = SERVING[id].size, c = Math.cos(out.heading * Math.PI / 180), s = Math.sin(out.heading * Math.PI / 180);
    const xs = [-1, 1].flatMap(a => [-1, 1].map(b => out.x + a * length / 2 * c - b * width / 2 * s));
    assert.ok(Math.min(...xs) > north || Math.max(...xs) < south, `${id} ${phase || "waiting"}: ${xs.map(v => v.toFixed(1))}`);
    if (id === "tug") assert.ok(Math.max(...xs) < south - 2, "the tractor waits beyond the road, clear of its edge");
    else assert.ok(Math.min(...xs) > north, id);
  }
  const state = {ground: {services: {}, startClearance: false}, engines: [{phase: "off"}, {phase: "off"}]}, person = {};
  CREW.forEach((member, i) => { placePerson(i, state, 3, person); if (person.visible) assert.ok(person.x > north || person.x < south, `${member.id} on the road: ${person.x}`); });
});
