// SPDX-License-Identifier: GPL-2.0-only
// Roads, apron 2, fence, buildings, forecourt and arrester bed as they are baked, against numbers that were read a second time.
import test from "node:test";
import assert from "node:assert/strict";
import {MASTS, Mesh, OTHERS, buildAirport, buildCity, forCity, g, groundAt} from "../scripts/build-terrain.mjs";
import {FENCES, GROUNDS, HELICOPTER_STANDS, OTHER_STANDS} from "../scripts/airport-plan.mjs";
import {POINTS, ROADS, TERMINAL} from "../src/airport-logic.mjs";
import {OUTLINE, parkedAt, pointOf} from "../src/aircraft-size-logic.mjs";
import {buildRoute, poseAt} from "../src/tow-route-logic.mjs";
import {QUARTERS, inFloodLand, toMotorway, toStreet, toWater} from "../scripts/surroundings.mjs";
import {sceneToRunway} from "../src/environment-logic.mjs";

const [U, V] = sceneToRunway([0, 0]), EYE_AHEAD = 15.34;            // origin of the baker frame; the flight deck ahead of the main wheels
const none = {pos: [], nrm: [], uv: [], idx: []}, near = new Mesh(), far = new Mesh();
buildAirport(near, far, [none, none]);
const faces = [near, far].flatMap(mesh => Array.from({length: mesh.i.length / 3}, (_, t) => [0, 1, 2].map(k => { const p = mesh.v[mesh.i[t * 3 + k]]; return [p[0] + U, p[1] + V, p[2], p[6], p[7]]; })));
const corners = faces.flat(), foot = corners.filter(p => p[2] < .05);
const colourAt = (u, v) => { groundAt(u - U, v - V); return {...g}; };
const light = c => (c.r + c.g + c.b) / 3;
const isGrass = c => c.b < .68 * c.g && c.r < 1.2 * c.g && c.g < .2, isYellow = c => c.r > .2 && c.b < .5 * c.r, isWhite = c => light(c) > .36 && c.b > .8 * c.r;
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const nearest = (points, p) => points.reduce((least, q) => Math.min(least, apart(q, p)), Infinity);
const toLine = ([x, y], line) => Math.min(...line.slice(1).map(([x1, y1], i) => {
  const [x0, y0] = line[i], dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t);
}));
const inside = ([x, y], outline) => {
  let is = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [a, b] = outline[i], [c, d] = outline[j];
    if (b > y !== d > y && x < a + (y - b) * (c - a) / (d - b)) is = !is;
  }
  return is;
};
/** Places every few metres along a line, each with the direction there. */
function* along(line, step = 2) {
  for (let i = 1; i < line.length; i++) {
    const [[a, b], [c, d]] = [line[i - 1], line[i]], length = Math.hypot(c - a, d - b);
    for (let s = step / 2; s < length; s += step) yield {at: [a + (c - a) * s / length, b + (d - b) * s / length], x: (c - a) / length, y: (d - b) / length};
  }
}

// ---- roads. Second reading of the layout plan (2016), where there is one; the others are the first reading, rounded to metres.
const PLAN_ROADS = {
  nose: [7.7, [[1300, 290.1], [1500, 290.1], [1610, 290.1]]],
  outer: [8, [[1100, 490], [1240, 480.5], [1380, 469], [1490, 459], [1540, 444], [1640, 413.2]]],
  inner: [9, [[1059, 573], [1100, 581], [1142, 579], [1240, 572.5], [1300, 569.5], [1400, 563], [1500, 557], [1537, 544]]],
  "link over E": [11.5, [[1615, 304], [1625, 341], [1634, 374], [1645, 412]]],
  "east of 4": [7, [[1531.3, 480], [1534.2, 520]]],
  "beside 12": [8, [[952, 176], [957.5, 300], [962, 400], [975, 443], [1008, 500], [1013.5, 560], [1017.5, 675]]],
  "west of CC": [8, [[1182, 210], [1195.5, 300], [1210, 400], [1221, 478]]],
  "north of 41": [7.5, [[900, 176.5], [1000, 175], [1100, 174]]],
  "behind 21": [8, [[850, 341], [960, 334.5], [1050, 329], [1198, 320]]]
};
test("the service roads are those of the plan, and painted there", () => {
  assert.deepEqual(Object.keys(ROADS), Object.keys(PLAN_ROADS));
  for (const [id, [width, points]] of Object.entries(PLAN_ROADS)) {
    const road = ROADS[id];
    assert.ok(Math.abs(road.width - width) <= .5 && road.source === "plan 2016", id);
    for (const p of points) assert.ok(toLine(p, road.line) < 1, `${p} is not on the road ${id}`);
    let white = 0, beside = 0, all = 0;
    for (const {at: [u, v], x, y} of along(points, .7)) for (const side of [-1, 1]) {
      const edge = across => isWhite(colourAt(u - y * across * side, v + x * across * side));
      const half = Math.min(...[-1.2, -.9, -.6, -.3, 0, .3, .6, .9, 1.2].map(d => edge(road.width / 2 - .1 + d) ? 0 : 1));
      all++; if (!half) white++; if (edge(road.width / 2 + 2.6)) beside++;
    }
    assert.ok(white > .55 * all && beside < .1 * all, `${id}: ${white} of ${all} places have an edge, ${beside} beside it`);
  }
});
test("no road is left where the plan has none", () => {
  // The road at v 217 behind our tail, that at v 368 across stands 72 to 74, and the one between stands 4 and 5.
  for (const [name, line] of [["v 217", [[1270, 217], [1790, 217]]], ["v 368", [[1290, 368], [1428, 368]]], ["between 4 and 5", [[1458, 470], [1458, 531]]]]) {
    for (const {line: road} of Object.values(ROADS)) for (const {at} of along(line, 10)) assert.ok(toLine(at, road) > 6, name);
    let white = 0, all = 0;
    for (const {at: [u, v], x, y} of along(line, 3)) for (let across = -6; across <= 6; across += .1) { all++; if (isWhite(colourAt(u - y * across, v + x * across))) white++; }
    assert.ok(white < .006 * all, `${name}: ${white} of ${all} are white`);
  }
});
test("masts keep clear of the taxilanes and of stand 71", () => {
  const E = [[1267, 428], [1309, 425], [1434, 415], [1455, 411], [1639, 357], [1760, 320]], tip = 35.8 / 2 + 4.5;
  for (const [a, b] of MASTS) {
    assert.ok(toLine([a + U, b + V], E) > tip, `${a + U}, ${b + V} beside E`);
    assert.ok(Math.abs(a + U - 1513.2) > tip || b + V < 300 || b + V > 400, "beside the line of stand 71");
  }
});

// ---- apron 2 and the other stands: AD 2.8 of the AIP through earth-centred coordinates, not with toRunwayFrame()
const AIP = {
  3: [1622.5, 496.8], "3A": [1642.1, 496], "3B": [1603.3, 507.7], 12: [1040.5, 541], 71: [1513.2, 304.3],
  21: [1174.4, 334.4], 22: [1130.3, 338.3], 23: [1084.7, 341.6], 24: [1039.3, 344.6], 25: [994, 347.6], 26: [933.6, 350.5], 27: [893, 353.3], 28: [852.7, 355.8],
  31: [1152.7, 308.8], 32: [1112.1, 311.6], 33: [1071.8, 314], 34: [1031.3, 316.9], 35: [991, 319.7], 36: [931.7, 323.8], 37: [891.1, 326.3], 38: [854.2, 321.3],
  41: [1153.5, 185.9], 42: [1132.5, 187.9], 43: [1100.6, 182.4], 44: [1060.4, 185.2], 45: [1018.9, 186.5], 46: [976.4, 189.3], 47: [919.9, 186.6], 48: [882.7, 189]
};
const AIP_HELICOPTERS = {51: [759, 239.4], 52: [760.6, 267.3], 53: [747.4, 301.4], 54: [715.2, 317.4], 55: [681.4, 305.8], 56: [663.6, 273.9], 57: [661.6, 245.9]};
test("apron 2 has all published stands, on concrete, each with its yellow line", () => {
  assert.deepEqual(OTHER_STANDS.map(s => s.id).sort(), Object.keys(AIP).sort());
  for (const stand of OTHER_STANDS) {
    assert.ok(apart([stand.u, stand.v], AIP[stand.id]) < .3, stand.id);
    const pose = parkedAt(stand);
    let yellow = 0, all = 0;
    for (let back = 1; back < Math.min(40, OTHERS[stand.id].lead - 1); back += .5) { all++; if (isYellow(colourAt(...pointOf(pose, EYE_AHEAD - back)))) yellow++; }
    assert.ok(all > 14 && yellow > .6 * all, `${stand.id}: ${yellow} of ${all}`);
    for (const [ahead, right] of OUTLINE) { const [u, v] = pointOf(pose, ahead * .6, right * .6); assert.ok(!isGrass(colourAt(u, v)), `grass at stand ${stand.id}`); }
  }
  assert.deepEqual(HELICOPTER_STANDS.map(s => s.id), Object.keys(AIP_HELICOPTERS));
  for (const {id, u, v} of HELICOPTER_STANDS) {
    assert.ok(apart([u, v], AIP_HELICOPTERS[id]) < .3, id);
    let yellow = 0;
    for (let k = 0; k < 90; k++) if ([-.08, 0, .08].some(d => isYellow(colourAt(u + (8 + d) * Math.cos(k / 14.3), v + (8 + d) * Math.sin(k / 14.3))))) yellow++;
    assert.ok(yellow > 65, `the circle of ${id}: ${yellow}`);
  }
  let white = 0;                                                             // the pad: 27 m wide, its middle at 706, 193
  for (let d = -13; d < 13; d += .5) for (const at of [[706.4 + d, 193 - 13.3], [706.4 + d, 193 + 12.9], [706.4 - 13.1, 193 + d], [706.4 + 13.1, 193 + d]]) if (isWhite(colourAt(...at))) white++;
  assert.ok(white > 180, `${white} around the pad`);
});

// ---- south of W
/** From the plan of 2016, which the chart in force agrees with. */
const PLAN_FENCE = [[-109, 70], [-101, 92], [-102, 115], [-80, 136], [-50, 146], [64, 148], [100, 169], [190, 194.5], [240, 200], [300, 232], [370, 271.5], [460, 320.5], [520, 353.5], [580, 421],
  [617, 447], [665, 453], [707, 467], [735, 515], [746, 553], [793, 576], [835, 569], [885, 590], [930, 630], [1000, 678], [1080, 735], [1120, 778], [1152, 827]];
const fence = faces.filter(face => [2.7, 2.4].includes(Math.max(...face.map(p => p[2]))) && Math.min(...face.map(p => p[4])) * 1152 > 1023.9 && face.every(p => p[3] * 2048 > 1535 && p[3] * 2048 < 2049 && p[4] * 1152 < 1089));
/** Drawn on the chart in force round the east end, moved like the terminal. "8FT FENCE" stands beside it, everywhere else 9 ft. */
const CHART_EAST = [[2885.6, 4.8], [2884.4, 23.8], [2881.7, 45.6], [2877.7, 75.7], [2863, 82.4], [2840.8, 88.4], [2821.4, 93.5], [2807.9, 98.3], [2760.4, 118.1], [2717.9, 136.4], [2627.2, 176], [2584.4, 195.4], [2568.9, 229.9]];
test("a fence runs where the plan and the chart draw it, 9 ft high and 8 ft round the east end", () => {
  for (const p of CHART_EAST) assert.ok(fence.some(face => toLine(p, [face[0], face[1]]) < 2 || toLine(p, [face[0], face[2]]) < 2), `${p}`);
  for (const face of fence) {
    const top = Math.max(...face.map(p => p[2])), u = Math.min(...face.map(p => p[0])), v = Math.max(...face.map(p => p[1])), feet = u > 2784 && v < 99 ? 8 : 9;
    assert.ok(Math.abs(top - feet * .3048) < .05, `${top} m at ${u}, ${v}`);
  }
  const line = FENCES.find(row => row.id === "south-west").line;
  for (const p of PLAN_FENCE) assert.ok(toLine(p, line) < 4, `${p}: ${toLine(p, line)}`);
  for (const [u, v] of [[447, -149], [920, -145.5], [1022, -252], [1240, -268], [1700, -286], [1657, -172], [2183, -152], [2400, -129.5], [2745, -142.5], [2785, -136], [2830, -112], [2860, -80], [2884, 0]])
    assert.ok(FENCES.some(row => /north|east/.test(row.id) && toLine([u, v], row.line) < 1), `${u}, ${v}`);
  for (const row of FENCES) for (const {at} of along(row.line, 8)) {
    const standing = fence.some(face => toLine(at, [face[0], face[1]]) < .1 || toLine(at, [face[0], face[2]]) < .1);
    assert.ok(standing, `no fence at ${at}, ${row.id}`);
  }
  for (const face of fence) {                                                // it shows its side to whoever is within
    const [[a, b, za], [c, d, zc], [e, f, ze]] = face, n = [(d - b) * (ze - za) - (zc - za) * (f - b), (zc - za) * (e - a) - (c - a) * (ze - za)], l = Math.hypot(...n);
    const middle = [(Math.min(a, c, e) + Math.max(a, c, e)) / 2, (Math.min(b, d, f) + Math.max(b, d, f)) / 2];
    assert.ok(l > 0 && inside([middle[0] - n[0] / l, middle[1] - n[1] / l], GROUNDS), `${middle}`);
  }
});
test("the town begins right behind the fence, and nowhere before it", () => {
  for (const [u, v] of [[712, 462], [900, 560], [1000, 600], [1270, 750], [1200, 690], [1450, 800], [1100, 700], [400, 250], [1600, -200], [1200, -260], [2800, 60]]) assert.equal(forCity(u - U, v - V), false, `${u}, ${v}`);
  for (const [u, v] of [[640, 535], [400, 340], [900, 660], [1000, 730], [1050, 780], [1280, 930], [1100, 840], [1200, -340], [600, -180], [2760, 450]]) assert.equal(forCity(u - U, v - V), true, `${u}, ${v}`);
  // Nor in the river, a park beside it, on a street or on the motorway.
  for (const [u, v] of [[1302, -670], [1302, -500], [3240, 0], [2300, -290], [1295, -383], [1302, -297], [1200, -290], [2750, -164], [4200, 0]]) assert.equal(forCity(u - U, v - V), false, `${u}, ${v}`);
  // What the builder of the town really puts there: no house, shed or tree within the airport, on W or on an apron.
  const made = {box: [], blob: []};
  const count = buildCity({box: (a, b, hx, hy, z0, z1, rot) => made.box.push([a + U, b + V, hx, hy, rot, z1]), blob: (a, b, z, r) => made.blob.push([a + U, b + V, r]), tri() {}}, () => 2);
  assert.ok(count > 5000 && made.blob.length > 5000);
  for (const [u, v, hx, hy, rot] of made.box) if (u > -200 && u < 3000 && v > -400 && v < 950) for (const [x, y] of [[0, 0], [hx, hy], [-hx, hy], [hx, -hy], [-hx, -hy]]) {
    const p = [u + x * Math.cos(rot) - y * Math.sin(rot), v + x * Math.sin(rot) + y * Math.cos(rot)];
    assert.ok(!inside(p, GROUNDS), `a house at ${p}`);
  }
  for (const [u, v] of made.blob) assert.ok(!inside([u, v], GROUNDS), `a tree at ${u}, ${v}`);
  const {houses: beside} = near.around;       // north of the runway and up to the motorway they stand in the mesh, to be seen from everywhere
  for (const [from, to, least] of [[[-100, 160], [600, 520], 20], [[700, 640], [1000, 880], 20], [[-300, -260], [1000, -160], 15], [[0, -365], [1700, -310], 25]])
    assert.ok([...made.box, ...beside.map(house => house.corners[0])].filter(([u, v]) => u > from[0] && u < to[0] && v > from[1] && v < to[1]).length > least, `no town between ${from} and ${to}`);
  assert.ok(beside.every(house => house.height > 2.5 && house.height < 13 && house.corners.every(p => !inside(p, GROUNDS))));
  // Neither in the picture nor in the mesh does a house stand in water, in a park, between the dikes, on a street or on the motorway.
  // What is thinner than 2 m is the trunk of a tree or a tank on a roof.
  const houses2 = [...made.box.filter(([u, v, hx]) => hx > 1.2 && u > -2600 && u < 5200 && v > -1450 && v < 2000).map(([u, v]) => [u, v]), ...beside.flatMap(house => house.corners)];
  assert.ok(houses2.length > 20000);
  for (const [u, v] of houses2) {
    assert.ok(!inFloodLand(u, v) && toWater(u, v) > 5, `a house in the land of the river, ${u}, ${v}`);
    assert.ok(toStreet(u, v) > 0 && toMotorway(u, v) > 0, `a house on a road, ${u}, ${v}`);
  }
  // As high as the quarters are: the middle of all houses within a third of the figure from the data.
  for (const [name, u0, u1, v0, v1, usual] of QUARTERS.slice(2)) {
    const high = made.box.filter(([u, v, hx, , , z]) => hx > 3 && u > u0 && u < u1 && v > v0 && v < v1).map(p => p[5]).sort((a, b) => a - b), middle = high[high.length >> 1];
    assert.ok(middle > usual * .67 && middle < usual * 1.45, `${name}: ${middle} m, not ${usual} m`);
  }
  // 民族東路 runs along the fence there, 23 m wide, so in places they are up to 62 m away.
  // The first row stands in the mesh: seen from W at 480, 255 there are houses all along, behind the fence and none before it.
  const houses = corners.filter(p => p[2] > 10 && p[1] > 0 && p[0] < 1200 && !inside(p, GROUNDS)), line = FENCES.find(row => row.id === "south-west").line;
  assert.ok(houses.length > 800);
  for (const p of houses) assert.ok(toLine(p, line) > 6 && toLine(p, line) < 62, `${p.slice(0, 3)}`);
  for (let u = 0; u < 560; u += 25) assert.ok(houses.some(p => Math.abs(p[0] - u) < 25), `no house at ${u}`);
});
/** Corners from the chart (moved like the terminal) and the plan. */
const BUILDINGS = {
  "beside W": [[729.6, 476.4], [776.9, 501], [770.5, 512.1], [726.5, 487.5]],
  "fire station": [[811.4, 512.5], [834.8, 508.9], [852.2, 510.1], [878, 518.9], [897.8, 506.6], [879.1, 522], [926.3, 503.8], [902.9, 518.1], [945.3, 505.4], [951.3, 544.2]],
  "domestic cargo": [[929.5, 554.5], [885.9, 586.2], [938.2, 554.1], [983.8, 600.9], [1001.2, 553.3], [988.9, 600.5], [973.6, 618], [1011, 668.5]],
  "tower block": [[1167.5, -237.8], [1167.5, -222], [1283.1, -239.8], [1283.1, -214.4]],
  "north side": [[1299.3, -243.4], [1325.1, -216.8], [1067.4, -237.8], [1138.8, -224], [1024.6, -249.3], [1059.9, -208.1], [1386.5, -276.3], [1251.7, -268], [1421.8, -257.6], [1476.1, -281.4], [1613.2, -231.9], [1559.3, -182.3], [1553.4, -206.5]],
  "international cargo": [[1444.8, 609.6], [1490.8, 606.5], [1410.3, 621.1], [1447.2, 637]],
  "beside the forecourt": [[1086.8, 679.8], [1027, 682.6], [1231, 834], [1280, 860], [1330, 842], [1401, 775], [1475, 765], [1479, 819]]
};
test("all buildings stand on their outlines, closed towards the sky", () => {
  for (const [name, places] of Object.entries(BUILDINGS)) for (const p of places) {
    assert.ok(nearest(foot, p) < .5, `${name}: ${p}`);
    assert.ok(corners.some(q => q[2] > 5 && apart(q, p) < .5), `${name}: no roof at ${p}`);
  }
  // Between the parts of the fire station there is a gap; before, it was one long box.
  const walls = corners.filter(p => p[1] > 500 && p[1] < 525);
  assert.ok(!walls.some(([u]) => u > 836.5 && u < 851.5));
  for (const [u, v, r] of [[829.5, 535.5, 6.2], [845, 532.5, 4.7], [835, 548.5, 4.7], [847, 545, 4.7]])
    assert.ok(foot.filter(p => Math.abs(apart(p, [u, v]) - r) < .1).length > 12, `tank at ${u}, ${v}`);
  // The roofs cover each outline once: their area is that of the outlines.
  const size = ps => Math.abs(ps.reduce((s, [x, y], i) => s + x * ps[(i + 1) % ps.length][1] - y * ps[(i + 1) % ps.length][0], 0)) / 2, cargo = [[973.6, 618], [984, 617.5], [986.5, 651], [995.7, 646], [995.7, 634], [1009.3, 633], [1011, 668.5], [998.5, 668.3], [975.9, 653.2]];
  const roof = faces.filter(face => face.every(p => p[2] === 7 && p[0] > 973 && p[0] < 1012 && p[1] > 617 && p[1] < 669)).reduce((s, face) => s + size(face), 0);
  assert.ok(Math.abs(roof - size(cargo)) < 1, `${roof} of ${size(cargo)}`);
});
test("terminal 1 is 87 m deep", () => {
  const {from: [a, b], to: [c, d], depth} = TERMINAL.find(row => row.id === "terminal 1"), length = Math.hypot(c - a, d - b);
  for (const [u, v] of [[1164.9, 675], [1373.4, 662.3]]) assert.ok(Math.abs(((v - b) * (c - a) - (u - a) * (d - b)) / length - depth) < 1, `${u}, ${v}`);
  assert.ok(nearest(corners.filter(p => p[2] > 18), [1373.4, 662.3]) < 1.5);
});

test("the taxiways that we do not use are paved too, with grass beside them and within apron 3", () => {
  // Middle of the taxiways, read from the chart and moved like the terminal.
  const lines = {"CC north": [[1233, 131], [1233, 75], [1232.7, 36]], EH: [[1682, 73], [1712, 91], [1793, 217], [1807, 262]], E: [[1853, 293], [1953, 263], [2175, 197], [2398, 130], [2561, 108], [2591, 40]], E1: [[2039, 36], [2122, 76], [2183, 111], [2246, 148]]};
  for (const [id, line] of Object.entries(lines)) for (const [u, v] of line) for (const d of [-7, 0, 7]) assert.ok(!isGrass(colourAt(u + d, v)) && !isGrass(colourAt(u, v + d)), `${id} at ${u}, ${v}`);
  const grass = [[1570, 320], [1590, 330], [1650, 312], [1670, 308], [1265, 80], [1200, 80], [1900, 120], [2100, 160], [2300, 100], [1650, 120]];
  for (const [u, v] of grass) assert.ok([[0, 0], [2, 1], [-1, 2], [3, -3], [-3, -2]].filter(([x, y]) => isGrass(colourAt(u + x, v + y))).length >= 3, `${u}, ${v}`);
});

// ---- the land side, the north side and the ends
test("before the terminal lies the forecourt, no wall and no house", () => {
  for (const face of faces) for (const [u, v, z] of face) assert.ok(z < .2 || u < 1155 || u > 1395 || v < 677 || v > 820, `something at ${u}, ${v}`);
  // The island: corners as measured, a white kerb around it, the road outside. At the terminal two pale kerbs.
  const island = [[1160, 727], [1168, 713], [1365, 702], [1387, 714], [1391, 775], [1372, 793], [1200, 805], [1172, 794]];
  for (const p of island) assert.ok([-.4, -.2, 0, .2, .4].some(du => [-.4, -.2, 0, .2, .4].some(dv => light(colourAt(p[0] + du, p[1] + dv)) > .2)), `${p}`);
  let dark = 0;
  for (const p of [[1200, 704.5], [1360, 695], [1396, 740], [1300, 804], [1153, 760]]) if (light(colourAt(...p)) < .15) dark++;
  assert.ok(dark >= 4, "the loop road is asphalt");
  // It is 10 m wide in the north and south: a broken line along its middle, and none where a road of 14 or 8 m would have it.
  const sides = [[[1190, 711.8], [1350, 702.8]], [[1215, 803.9], [1355, 794.3]]];
  for (const [k, line] of sides.entries()) {
    const painted = Object.fromEntries([3, 4, 5, 6, 7, 8, 11].map(out => {
      let white = 0, all = 0;
      for (const {at: [u, v], x, y} of along(line, .5)) { all++; if ([-.5, -.4, -.3, -.2, -.1, 0, .1, .2, .3, .4, .5].some(d => { const o = (k ? 1 : -1) * (out + d); return isWhite(colourAt(u - y * o, v + x * o)); })) white++; }
      return [out, white / all];
    }));
    assert.ok(painted[5] > .35 && [3, 4, 6, 7, 8, 11].every(out => painted[out] < .1), JSON.stringify(painted));
  }
  for (const u of [1200, 1280, 1350]) { const back = 672.9 - (u - 1200) * .0607; assert.ok(light(colourAt(u, back + 15)) > .2 && light(colourAt(u, back + 27)) > .2 && light(colourAt(u, back + 21)) < .16, `kerbs at ${u}`); }
});
test("roads lead from the tower to the runway, and one along the fence", () => {
  const paved = [];
  for (const u of [1073.5, 1190, 1528]) for (let v = -45; v > -118; v -= 6) paved.push([u, v]);
  for (const u of [1190, 1528]) for (let v = -120; v > -170; v -= 6) paved.push([u, v]);
  for (let u = -80; u < 1040; u += 20) if (u < 350 || u > 510) paved.push([u, -140.8]);
  for (const p of [[60, 141], [200, 182.5], [300, 221], [400, 275], [500, 329], [600, 384], [700, 450]]) paved.push(p);
  // The plan bends the road to the south at u 411. Further east the chart has a corner of the fence at [447, -139], [486, -140]: the road passes inside.
  const bend = [[350, -140.5], [380, -137], [411, -131.7], [425, -133], [445, -135], [465, -135], [486, -135]];
  for (const [u, v] of bend) for (const d of [-2, 0, 2]) paved.push([u, v + d]);
  for (const p of [[-85, 123.5], [-70, 133.5], [-50, 140]]) paved.push(p);     // the plan draws it between the fence and a line 9 to 10 m inside
  let grass = 0;
  for (const [u, v] of paved) { const c = colourAt(u, v); if (isGrass(c)) grass++; }
  assert.equal(grass, 0);
  const strip = [];
  for (let u = 1700; u < 2150; u += 10) strip.push([u, -145]);               // the old perimeter road at -150 went on to the east end
  for (const [u, v] of [[1100, -80], [1300, -100], [1160, -120], [1400, -150]]) strip.push([u, v]);
  assert.ok(strip.filter(p => isGrass(colourAt(...p))).length > .9 * strip.length);
});
test("the arrester bed lies behind the runway as published, 122.2 by 69.1 m from u 2716", () => {
  const bed = corners.filter(p => p[0] > 2700 && p[0] < 2850 && Math.abs(p[1]) < 50);
  assert.deepEqual([Math.min(...bed.map(p => p[0])), Math.max(...bed.map(p => p[0]))].map(x => +x.toFixed(1)), [2716, 2838.2]);
  assert.ok(Math.abs(Math.max(...bed.map(p => p[1])) - Math.min(...bed.map(p => p[1])) - 69.1) < .05);
  assert.ok(Math.max(...bed.map(p => p[2])) < .6 && bed.some(p => p[2] > .2));
});
test("our way crosses the two roads of apron 2 on W, and is as wide as W there", () => {
  const route = buildRoute(), pose = {}, crossed = new Set();
  for (let s = route.pushEnd; s < route.hold; s += 2) {
    poseAt(route, s, pose);
    for (const id of ["beside 12", "west of CC"]) if (toLine([pose.u, pose.v], ROADS[id].line) < 4) crossed.add(id);
  }
  assert.deepEqual([...crossed].sort(), ["beside 12", "west of CC"]);
  for (const face of faces) for (const p of face) if (p[2] > .2) assert.ok(toLine(p, [[1267, 428.3], [812.9, 456.5]]) > 16.5, `${p}`);
  assert.ok(Math.abs(POINTS["W/CC"].v - 428.3) < .1);
});
