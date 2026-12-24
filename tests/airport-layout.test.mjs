// SPDX-License-Identifier: GPL-2.0-only
// The layout that scripts/build-terrain.mjs bakes, against the way our aircraft takes. Needs no built pictures.
import test from "node:test";
import assert from "node:assert/strict";
import {GATES, GROUND_AROUND, MASTS, Mesh, OWN, PARKED, REMOTE, atlasSvg, buildAirport, g, groundAt, groundPoint, wallAt} from "../scripts/build-terrain.mjs";
import {BRIDGES, BRIDGE_STANDS, OBSTACLES, OUR_STAND, POINTS, ROADS, STANDS, TAXIWAY_WIDTH, TERMINAL, terminalFront} from "../src/airport-logic.mjs";
import {NOSE_OVERHANG, OUTER_WHEEL, OUTLINE, SPAN, WHEELBASE, noseWheelOf, parkedAt, pointOf} from "../src/aircraft-size-logic.mjs";
import {ROADS_BESIDE} from "../scripts/airport-plan.mjs";
import {facesOf, solids} from "./solid-kit.mjs";
import {PANO, groundRings, panoU, sceneToRunway} from "../src/environment-logic.mjs";
import {buildRoute, poseAt} from "../src/tow-route-logic.mjs";

const [U, V] = sceneToRunway([0, 0]);       // origin of the baker frame in the runway frame: the flight deck on stand 88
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

test("the airport with the motorway beside it has at most a fifth more than the first one, and four draws", () => {
  // The airport itself keeps to the 18588 triangles of the first one; what is new, group 4, has to do with the rest.
  const own = near.groups.filter(group => group !== 4).length;
  assert.ok(own <= 18588, `${own} triangles without the motorway`);
  assert.ok(near.i.length / 3 <= 1.2 * 18588 && near.v.length <= 1.2 * 34000, `${near.i.length / 3} triangles, ${near.v.length} vertices`);
  assert.deepEqual([...new Set(near.groups)].sort(), [1, 2, 3, 4]);
});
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
const colourAt = (u, v) => {
  groundAt(u - U, v - V);
  return {...g};
};
const isGrass = c => c.b < .68 * c.g && c.r < 1.2 * c.g && c.g < .2;
const isYellow = c => c.r > .2 && c.b < .5 * c.r;
const light = c => (c.r + c.g + c.b) / 3;

// ---- the terminal and the stands before it
const outlineAt = pose => OUTLINE.map(([ahead, right]) => pointOf(pose, ahead, right));
/** Metres between two outlines; 0 if they overlap. */
const between = (a, b) => Math.min(...a.map(p => room(b, p)), ...b.map(p => room(a, p)));
const toLine = ([x, y], line) => Math.min(...line.slice(1).map(([x1, y1], i) => {
  const [x0, y0] = line[i], dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t);
}));
const buildings = TERMINAL.map(({from: [a, b], to: [c, d], depth}) => {
  const length = Math.hypot(c - a, d - b), x = -(d - b) / length * depth, y = (c - a) / length * depth;
  return [[a, b], [c, d], [c + x, d + y], [a + x, b + y]];
});
const parked = Object.fromEntries(Object.keys(PARKED).map(id => [id, outlineAt(parkedAt(BRIDGE_STANDS[id] || STANDS[id]))]));
/** Corners of the triangles of some parts of a mesh, as [u, v, height]. */
const corners = (mesh, keep) => mesh.i.filter((_, k) => keep(mesh.groups[k / 3 | 0])).map(i => [mesh.v[i][0] + U, mesh.v[i][1] + V, mesh.v[i][2]]);

test("the terminal front is slanted as on the chart, and every A320 at stands 4 to 11 has 15 m to it", () => {
  for (const [u, v] of [[1510, 566.7], [1176, 586.4], [1070, 590.8]]) assert.ok(Math.abs(terminalFront(u) - v) < 1, `${u}: ${terminalFront(u)}`);
  assert.equal(terminalFront(1000), null);
  assert.deepEqual(Object.keys(BRIDGE_STANDS), Object.keys(BRIDGES));
  for (const stand of Object.values(BRIDGE_STANDS)) {
    const [u, v] = pointOf(parkedAt(stand), WHEELBASE + NOSE_OVERHANG);
    assert.ok(terminalFront(u) - v >= 15, `stand ${stand.id}: ${terminalFront(u) - v}`);
    assert.ok(GATES[stand.id].lead > 20);
    for (const wall of buildings) assert.ok(between(outlineAt(parkedAt(stand)), wall) >= 15, stand.id);
  }
  // The chart draws the line of stand 9 about 11 m farther than the published point: there it still fits.
  const [u, v] = pointOf(parkedAt(BRIDGE_STANDS[9]), WHEELBASE + NOSE_OVERHANG + 11);
  assert.ok(terminalFront(u) - v >= 15);
});
test("the baked terminal and the fixed bridges are where the chart draws them", () => {
  const terminal = corners(near, group => group === 1);
  let walls = 0;
  for (const [u, v, z] of terminal) {
    const front = Math.min(terminalFront(u - 1) ?? 1e9, terminalFront(u + 1) ?? 1e9);
    assert.ok(front < 1e9 || u > 1021 && u < 1030, `a part of the terminal at ${u}, ${v}`);          // its back corners lie farther east or west
    if (front < 1e9) assert.ok(v > front - 3, `${v} before the wall ${front} at ${u}`);                // the roof hangs over by 2.6 m
    if (z > 5 && Math.abs(v - front) < .3) walls++;
  }
  assert.ok(walls > 1000, `${walls} corners on the front`);
  const bridges = corners(near, group => group === 2);
  for (const {id, root, tip} of Object.values(BRIDGES)) {
    assert.ok(terminalFront(root[0]) - root[1] < 1 && terminalFront(root[0]) - root[1] > -4, `bridge ${id} begins at the wall`);   // or a little inside
    for (const end of [root, tip]) assert.ok(bridges.some(([u, v, z]) => z > 7 && Math.hypot(u - end[0], v - end[1]) < 3.2), `bridge ${id}`);
  }
});
test("parked aircraft stand in no building and have room to each other and to everything else", () => {
  assert.equal(near.pv.length, 2 * OUTLINE.length * Object.keys(PARKED).length);
  const ids = Object.keys(parked), points = corners(near, group => group !== 2);
  for (const id of ids) {
    for (const wall of buildings) assert.ok(between(parked[id], wall) >= 15, id);
    for (const other of ids) if (other !== id) assert.ok(between(parked[id], parked[other]) > 20, `${id} and ${other}`);
    // Beside the aircraft, as high as its body and wings: loaders and people at the doors may come close, but nothing is in it.
    for (const [u, v, z] of points) if (z > .2 && Math.abs(u - parked[id][0][0]) < 60) assert.ok(room(parked[id], [u, v]) > .3 || z < 3, `${id}: ${u}, ${v}, ${z}`);
  }
  const deep = corners(far, () => true).filter(([u, v, z]) => z > .6 && buildings.some(wall => room(wall, [u, v]) === 0));
  assert.equal(deep.length, 0, "a shed or a hangar inside the terminal");
});
test("only the docked bridge touches a parked aircraft, all others keep clear", () => {
  for (const [id, outline] of Object.entries(parked)) {
    const door = pointOf(parkedAt(BRIDGE_STANDS[id] || STANDS[id]), 12.24, -4.6);
    const least = Math.min(...corners(near, group => group === 2).filter(([u, v]) => Math.hypot(u - door[0], v - door[1]) > 6).map(p => room(outline, p)));
    assert.ok(least > 4, `${id}: ${least}`);
    if (BRIDGES[id]) assert.ok(corners(near, group => group === 2).some(p => room(outline, p) < 1.5), `no bridge at stand ${id}`);
  }
});
test("nothing baked stands on a taxiway", () => {
  const P = POINTS, line = (...ids) => ids.map(id => [P[id].u, P[id].v]), points = [...standing(near), ...standing(far)];
  for (const [ways, width] of [[line("N1", "N1/CC"), TAXIWAY_WIDTH.N1], [line("N1/CC", "CC", "N2/CC", "W/CC"), TAXIWAY_WIDTH.CC],
    [line("W/CC", "N2/W", "W bend", "W jog east", "W jog west", "W parallel", "W corner"), TAXIWAY_WIDTH.W]])
    for (const p of points) assert.ok(toLine(p, ways) > width / 2 + 5, `${p} beside ${ways[0]}`);
  for (const [u, v] of points) assert.ok(Math.abs(v) > 60 || u < -100 || u > 2705, `${u}, ${v} on the runway`);
});

/** Push-back of stand 9, 示意: 74 m straight, then 45 degrees with the tail to the east until the main wheels are on W; then ahead to W. */
function wayOut() {
  const ways = [], step = .5, half = Math.PI / 4, ease = 8, turn = 27 * half - ease;                       // radius and ease as at stand 88
  const line = u => POINTS["W/CC"].v + (u - POINTS["W/CC"].u) * (POINTS["N2/W"].v - POINTS["W/CC"].v) / (POINTS["N2/W"].u - POINTS["W/CC"].u);
  const pose = {...parkedAt(BRIDGE_STANDS[9])}, {cos, sin} = Math;
  for (let s = 0; pose.v > line(pose.u); s += step) {
    ways.push({...pose});
    const x = s + step / 2 - 74, bend = x < 0 ? 0 : x < ease ? x / ease : x < ease + turn ? 1 : x < 2 * ease + turn ? (2 * ease + turn - x) / ease : 0;
    pose.heading += bend / 27 * step; pose.u -= cos(pose.heading) * step; pose.v -= sin(pose.heading) * step;
    assert.ok(s < 130);
  }
  const back = ways.length;
  while (pose.u > 1000) {                                                                                    // the nose wheel aims at W, 25 m ahead
    const [u, v] = noseWheelOf(pose), aim = Math.atan2(line(u - 25) - v, -25) - pose.heading;
    const steer = Math.max(-.7, Math.min(.7, Math.atan2(sin(aim), cos(aim))));
    pose.heading += sin(steer) * step / WHEELBASE; pose.u += cos(pose.heading) * cos(steer) * step; pose.v += sin(pose.heading) * cos(steer) * step;
    ways.push({...pose});
  }
  return {ways, back};
}
test("stand 9 is free, and so is the way of an aircraft that is pushed back from it by 45 degrees", () => {
  assert.equal(PARKED[9], undefined);
  const {ways, back} = wayOut(), turned = ways[back - 1].heading - ways[0].heading;
  assert.ok(Math.abs(turned - Math.PI / 4) < .02 && Math.abs(back * .5 - 103) < 4, `${back * .5} m, ${turned}`);
  const bridges = [...corners(near, group => group === 2)], others = [...corners(near, group => group !== 2), ...corners(far, () => true)].filter(p => p[2] > .2);
  const least = {bridge: 99, other: 99, aircraft: 99};
  for (let i = 0; i < ways.length; i += 4) {
    const own = outlineAt(ways[i]), close = p => Math.abs(p[0] - ways[i].u) < 60 && Math.abs(p[1] - ways[i].v) < 60;
    for (const p of bridges) if (close(p)) least.bridge = Math.min(least.bridge, room(own, p));
    for (const p of others) if (close(p)) least.other = Math.min(least.other, room(own, p));
    for (const outline of Object.values(parked)) least.aircraft = Math.min(least.aircraft, between(own, outline));
  }
  assert.ok(least.bridge >= 8 && least.other >= 12 && least.aircraft >= 12, JSON.stringify(least));
  // The tractor waits to the right of the nose and comes and goes along the middle: nothing is in a box around all that.
  const stand = parkedAt(BRIDGE_STANDS[9]), nose = WHEELBASE + NOSE_OVERHANG;
  const box = [[nose, -4], [nose, 24], [nose + 14, 24], [nose + 14, -4]].map(([ahead, right]) => pointOf(stand, ahead, right));
  for (const p of [...others, ...bridges]) assert.ok(room(box, p) > 1, `${p} where the tractor waits`);
});
test("no road is blocked, up to the 3.1 m that vehicles before the terminal may be high", () => {
  // Whole faces, not corners: a wall across a road has no corner on it. The roads that nobody uses count too, for the fence.
  const standing = solids([near, far].flatMap(mesh => [...facesOf(mesh, U, V), ...facesOf(mesh, U, V, mesh.pv, mesh.pi)]), .2, 3.1);
  for (const {id, width, line} of [...Object.values(ROADS), ...ROADS_BESIDE]) for (let i = 1; i < line.length; i++) {
    const {metres, at} = standing([line[i - 1], line[i]], width / 2 + 2);
    assert.ok(metres > width / 2 + .5, `${at} stands on the road ${id}, ${metres.toFixed(1)} m from its middle`);
  }
  for (const {id, width, line} of Object.values(ROADS)) {
    for (const [a, b] of MASTS) assert.ok(toLine([a + U, b + V], line) > width / 2 + 1.5, `a mast at ${a + U}, ${b + V} beside the road ${id}`);
    for (const stand of [...Object.values(BRIDGE_STANDS), ...Object.values(STANDS)]) for (const p of outlineAt(parkedAt(stand))) assert.ok(toLine(p, line) > width / 2 + 1, `stand ${stand.id}, road ${id}`);
  }
});
test("a push-back from stand 88 crosses no road", () => {
  const route = buildRoute(), pose = {};
  for (let s = 0; s <= route.pushEnd; s += 2) {
    const outline = outlineAt(poseAt(route, s, pose));
    for (const {id, width, line} of Object.values(ROADS)) for (const p of outline) assert.ok(toLine(p, line) > width / 2 + 3, `${s} m, road ${id}`);
  }
});
test("concrete reaches from W to the wall of the terminal", () => {
  let places = 0, dark = 0;
  for (let u = 1024; u < 1512; u += 4) for (let v = 460; v < terminalFront(u) - 1.5; v += 3) {
    const c = colourAt(u, v);
    assert.ok(!isGrass(c), `grass at ${u}, ${v}`);
    places++;
    if (light(c) < .1) dark++;
  }
  assert.ok(places > 4000 && dark < .05 * places, `${dark} of ${places} are dark`);
  assert.ok(Math.abs(wallAt(1300 - U) + V - terminalFront(1300)) < 1e-9);
});
test("from stand 88 the captain sees the terminal, its bridges and its aircraft, nothing stands before them", () => {
  const eye = [...pointOf(parkedAt(OUR_STAND), EYE_AHEAD, -.5), 4.5], faces = [];
  for (let t = 0; t < near.i.length; t += 3) {
    const face = [0, 1, 2].map(k => { const [a, b, z] = near.v[near.i[t + k]]; return [a + U, b + V, z]; });
    if (near.groups[t / 3] === 3 && Math.min(...face.map(p => p[1])) < 480) faces.push(face);               // what is nearer than the bridges
  }
  /** Whether the straight line from the eye to a point is cut by one of these faces. */
  const hidden = target => {
    const d = target.map((x, k) => x - eye[k]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return faces.some(([a, b, c]) => {
      const e = b.map((x, k) => x - a[k]), f = c.map((x, k) => x - a[k]), h = cross(d, f), det = dot(e, h);
      if (Math.abs(det) < 1e-9) return false;
      const s = eye.map((x, k) => x - a[k]), x = dot(s, h) / det, q = cross(s, e), y = dot(d, q) / det, t = dot(f, q) / det;
      return x >= 0 && y >= 0 && x + y <= 1 && t > 0 && t < 1;
    });
  };
  let seen = 0, all = 0;
  for (let u = 1070; u < 1512; u += 4) for (const z of [8, 14]) { all++; if (!hidden([u, terminalFront(u), z])) seen++; }
  assert.ok(seen > .95 * all, `${seen} of ${all}`);                                                          // the masts take a little
  for (const {id, tip} of Object.values(BRIDGES)) if (id !== "4") assert.ok(!hidden([...tip, 9]), `the number of stand ${id}`);
  for (const id of [5, 6, 8, 10]) assert.ok(!hidden([...pointOf(parkedAt(BRIDGE_STANDS[id]), -17), 6]), `the tail at stand ${id}`);
  // On its way the aircraft itself hides nothing: only the span of the neighbours limits the view to the side.
  assert.ok(Math.min(...Object.entries(parked).filter(([id]) => STANDS[id]).map(([, o]) => Math.min(...o.map(p => Math.abs(p[0] - eye[0]))))) > SPAN / 2 + 7);
});
test("wing tips on the way into a stand pass the floodlight masts", () => {
  for (const stand of [REMOTE[72], REMOTE[73], REMOTE[74]]) for (const [a, b] of MASTS)
    if (b > stand.b && b < 128) assert.ok(Math.abs(a - stand.a) > 17.9 + 4.5, `${stand.no}: ${Math.abs(a - stand.a)}`);
});

// ---- the tables against numbers read a second time, not taken from the tables
/** Read from the drawing of the CAA aerodrome chart (RCSS, 2025-05-15), in the runway frame before the shift that src/airport-logic.mjs explains. */
const onChart = ([u, v]) => [u - 2.5, v - .3];
const CHART_BRIDGES = {                    // middle of the wide end at the wall, of the tip, then the arms from the turning point to the head
  4: [[1513.2, 567.4], [1512, 544.4], [[1507.2, 545.6], [1499.7, 528.4]]],
  5: [[1458.8, 570.2], [1457.3, 547.4], [[1456.7, 545.2], [1442.8, 527.2]], [[1452.3, 549], [1443.6, 539.1]]],
  6: [[1393, 574.2], [1391.9, 551.2], [[1390.9, 549], [1373.8, 534.1]], [[1386.7, 552.8], [1374.2, 546]]],
  7: [[1323.3, 578.1], [1322.1, 555.5], [[1321.1, 553.3], [1304.5, 538.7]], [[1317, 557.1], [1304.7, 550.2]]],
  8: [[1262.2, 582.1], [1261.1, 559.1], [[1256.1, 560.5], [1242.4, 551.8]]],
  9: [[1209.2, 585.6], [1207.8, 562.7], [[1203.2, 563.2], [1190.7, 543.8]]],
  10: [[1148.1, 589.2], [1146.9, 566.2], [[1142.6, 566.8], [1134, 545]]],
  11: [[1108.5, 590.8], [1106.9, 568.2], [[1102.5, 569.2], [1093.2, 547.8]]]
};
const CHART_TERMINAL = {                   // corners: front west, front east, and the back where it is measured
  "terminal 2 west": [[1025, 604.9], null, null, [1029.8, 676.2]],
  "terminal 2": [[1068.6, 591.4], [1149.1, 585.8], [1153.1, 667.9], null],
  "terminal 1": [[1147.9, 588.6], [1370.3, 575.1], [1375.8, 662.6], null],   // the back of its westernmost part lies 7 m before this line
  "terminal 1 east": [[1370.3, 575.1], [1495.5, 567.9], [1496.7, 598.1], null],
  "terminal 1 end": [null, [1516.1, 566.8], [1516.5, 574.4], null]
};
const CHART_HANGARS = [
  [[1604.5, 537.5], [1638.2, 526.4], [1671.5, 640.9], [1638.2, 651.6]], [[1664.4, 552.6], [1715.1, 538.3], [1727, 579.9], [1676.3, 594.2]],
  [[1791.2, 520.4], [1841.2, 506.2], [1855.8, 557.7], [1805.9, 572]], [[1978.7, 454.2], [2124.6, 411], [2141.2, 466.9], [1995, 509.7]],
  [[1533.2, 692.9], [1639, 660.8], [1654.1, 709.9], [1547.9, 741.6]]
];
/** AD 2.8 of the AIP, brought into the runway frame through earth-centred coordinates, not with toRunwayFrame(). */
const AIP_STANDS = {4: [1487.1, 526.7], 5: [1427.5, 539.2], 6: [1359, 544.9], 7: [1289.9, 549.5], 8: [1227.5, 552.5], 9: [1176.5, 546.8], 10: [1119.8, 545.3], 11: [1079.3, 549.3]};
/** Lines of the stands on the chart, from north to south. */
const CHART_LINES = {5: [[1425, 465.7], [1429.7, 539.1]], 6: [[1356.8, 469.7], [1361.6, 545]], 10: [[1118.6, 485.6], [1122.1, 545]], 11: [[1078.1, 488.3], [1081.7, 549.4]]};
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const nearest = (points, p) => Math.min(...points.map(q => apart(q, p)));

test("stands 4 to 11 are where the AIP publishes them, and the chart draws its lines through them", () => {
  assert.deepEqual(Object.keys(BRIDGE_STANDS), Object.keys(AIP_STANDS));
  for (const stand of Object.values(BRIDGE_STANDS)) assert.equal(stand.boarding, "bridge");
  for (const [id, at] of Object.entries(AIP_STANDS)) assert.ok(apart([BRIDGE_STANDS[id].u, BRIDGE_STANDS[id].v], at) < .3, `stand ${id}`);
  for (const [id, line] of Object.entries(CHART_LINES)) {
    const {u, v, heading} = BRIDGE_STANDS[id], [a, b] = line.map(onChart);
    assert.ok(toLine([u, v], [a, b]) < 1, `the line of stand ${id}`);
    assert.ok(Math.abs(Math.atan2(b[1] - a[1], b[0] - a[0]) - heading) < .005, `the heading of stand ${id}`);
  }
});
test("every bridge has its place and its arms from the chart, in the table and in the mesh", () => {
  assert.deepEqual(Object.keys(BRIDGES), Object.keys(CHART_BRIDGES));
  const parts = corners(near, group => group === 2);
  for (const [id, [root, tip, ...arms]] of Object.entries(CHART_BRIDGES)) {
    const row = BRIDGES[id];
    assert.ok(apart(row.root, onChart(root)) < 1 && apart(row.tip, onChart(tip)) < 1, `the fixed part of bridge ${id}`);
    assert.equal(row.arms.length, arms.length, `arms of bridge ${id}`);
    arms.forEach((arm, k) => arm.forEach((p, end) => assert.ok(apart(row.arms[k][end], onChart(p)) < 1, `arm ${k}, end ${end} of bridge ${id}`)));
    if (PARKED[id] === undefined) for (const [, head] of arms) assert.ok(nearest(parts.filter(p => p[2] > 3 && p[2] < 8), onChart(head)) < 2.5, `a head of bridge ${id}`);
  }
});
test("terminal, hangars and control tower stand where the chart draws them", () => {
  assert.deepEqual(TERMINAL.map(row => row.id), Object.keys(CHART_TERMINAL));
  const foot = corners(near, () => true).filter(p => p[2] < .1);
  TERMINAL.forEach(({id}, k) => CHART_TERMINAL[id].forEach((p, c) => {
    if (!p) return;
    assert.ok(apart(buildings[k][c], onChart(p)) < 3, `corner ${c} of ${id}: ${buildings[k][c]}`);
    assert.ok(nearest(foot, onChart(p)) < 3, `corner ${c} of ${id} in the mesh`);
  }));
  CHART_HANGARS.forEach((hangar, k) => hangar.forEach((p, c) => assert.ok(nearest(foot, onChart(p)) < 3, `corner ${c} of hangar ${k}`)));
  const high = corners(near, () => true).filter(p => p[2] > 40), tower = onChart([1220.9, -233.9]);
  assert.ok(high.length > 100);
  for (const p of high) assert.ok(apart(p, tower) < 8, `${p} is not the tower`);
});
test("no tower, mast or vehicle stands in the terminal", () => {
  for (const p of corners(near, group => group === 3)) for (const wall of buildings) assert.ok(p[2] < .2 || room(wall, p) > 0, `${p}`);
});
test("the empty stands 4, 9 and 11 take an A320 as the bridges are baked, stand 7 does not before its arm is folded", () => {
  const sides = [];
  for (let t = 0; t < near.i.length; t += 3) if (near.groups[t / 3] === 2) for (let k = 0; k < 3; k++) {     // points on all edges, not only corners
    const [a, b] = [near.v[near.i[t + k]], near.v[near.i[t + (k + 1) % 3]]], steps = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / .5) || 1;
    for (let s = 0; s < steps; s++) sides.push([a[0] + (b[0] - a[0]) * s / steps + U, a[1] + (b[1] - a[1]) * s / steps + V]);
  }
  const free = Object.keys(BRIDGE_STANDS).filter(id => PARKED[id] === undefined);
  assert.deepEqual(free, ["4", "7", "9", "11"]);
  for (const id of free) {
    const outline = outlineAt(parkedAt(BRIDGE_STANDS[id])), least = Math.min(...sides.filter(p => apart(p, [BRIDGE_STANDS[id].u, BRIDGE_STANDS[id].v]) < 60).map(p => room(outline, p)));
    if (id === "7") assert.ok(least < 3, `stand 7 has ${least} m now: use it like the others`);
    else assert.ok(least > 6, `stand ${id}: ${least}`);
  }
});
test("each bridge shows the number of its own stand", () => {
  for (const night of [false, true]) {
    const texts = [...atlasSvg(night).matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>(\d+)<\/text>/g)].map(m => [+m[1], +m[2], m[3]]);
    for (const {id, tip} of Object.values(BRIDGES)) {
      const shown = new Set();
      for (let t = 0; t < near.i.length; t += 3) {                                                             // upright faces above the tip
        const face = [0, 1, 2].map(k => near.v[near.i[t + k]]);
        if (near.groups[t / 3] !== 2 || face.some(p => p[2] < 7.35 || p[2] > 11 || apart([p[0] + U, p[1] + V], tip) > 1.5)) continue;
        const x = face.map(p => p[6] * 2048), y = face.map(p => p[7] * 1152);                                   // the size of the atlas
        for (const [tx, ty, number] of texts) if (tx > Math.min(...x) && tx < Math.max(...x) && ty > Math.min(...y) && ty < Math.max(...y)) shown.add(number);
      }
      assert.deepEqual([...shown], [id]);
    }
  }
});
test("yellow lines lead into stands 4 to 11, white edges run along the roads", () => {
  for (const [id, stand] of Object.entries(BRIDGE_STANDS)) {
    let yellow = 0, all = 0;
    for (let back = 2; back < GATES[id].lead - 8; back += .5) { all++; if (isYellow(colourAt(...pointOf(parkedAt(stand), EYE_AHEAD - back)))) yellow++; }
    assert.ok(all > 30 && yellow > .75 * all, `stand ${id}: ${yellow} of ${all}`);
  }
  for (const {width, line} of [ROADS.nose, ROADS.inner, ROADS.outer]) for (let i = 1; i < line.length; i++) {
    const [[a, b], [c, d]] = [line[i - 1], line[i]], length = Math.hypot(c - a, d - b), x = (c - a) / length, y = (d - b) / length;
    if (length < 30) continue;
    for (const side of [-1, 1]) {
      let edge = 0, beside = 0, all = 0;
      for (let s = 8; s < length - 8; s += .5) {
        const at = across => light(colourAt(a + x * s - y * across * side, b + y * s + x * across * side));
        all++; edge += at(width / 2 - .1); beside += at(width / 2 - .7);
      }
      assert.ok(edge > 1.4 * beside, `side ${side} of part ${i}: ${edge / all} beside ${beside / all}`);
    }
  }
});
test("one bay of the front stays free up to the road, for a door for vehicles", () => {
  const points = [...corners(near, () => true), ...corners(far, () => true)].filter(p => p[2] > .2 && p[2] < 3.1);
  for (const [u, v] of points) assert.ok(u < 1414.2 || u > 1424.8 || v < 555 || v > terminalFront(u) - .1, `${u}, ${v} before the door`);
  for (const [a, b] of MASTS) if (b + V > 480) {
    assert.ok(a + U < 1412 || a + U > 1427, "a mast before the door");
    const at = [a + U, b + V], {width, line} = ROADS.inner;
    assert.ok(at[1] < terminalFront(at[0]) && at[1] > line.find(p => p[0] >= at[0])[1] && toLine(at, line) > width / 2 + 1.5, "a mast between the wall and the road, not beyond the road");
  }
});

// ---- the picture of the ground
test("the ground picture has pavement under every wheel on the whole way, and grass between the taxiways", () => {
  const route = buildRoute(), pose = {}, around = parkedAt(OUR_STAND), concrete = [];
  for (let s = 0; s <= route.end; s += 1) {
    poseAt(route, s, pose);
    for (const wheel of [[WHEELBASE, 0], [0, OUTER_WHEEL], [0, -OUTER_WHEEL]]) {
      const [u, v] = pointOf(pose, ...wheel), c = colourAt(u, v);
      assert.ok(!isGrass(c), `grass at way ${s} m`);
      if (Math.hypot(u - around.u, v - around.v) < 120) concrete.push(light(c));
    }
  }
  concrete.sort((a, b) => a - b);
  assert.ok(concrete[concrete.length >> 1] > .17 && concrete[concrete.length >> 3] > .1, "concrete around the stand, not asphalt");
  let grass = 0, all = 0;
  // Between the runway and apron 2, between the runway and W, and south of W before the fence.
  for (const [u0, u1, v0, v1] of [[800, 1190, 50, 160], [330, 580, 45, 130], [560, 700, 400, 440]])
    for (let u = u0; u < u1; u += 10) for (let v = v0; v < v1; v += 10) { all++; if (isGrass(colourAt(u, v))) grass++; }
  assert.ok(grass > .85 * all, `only ${grass} of ${all}`);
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
  assert.ok(Math.abs(GROUND_AROUND.turnDeg) < 1e-6 && Math.hypot(GROUND_AROUND.along, GROUND_AROUND.right) < 1e-6);          // the scene is laid out around this very stand
});
