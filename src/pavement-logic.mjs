// SPDX-License-Identifier: GPL-2.0-only
// The pavement that our aircraft rolls on: runway 10/28, taxiways W, CC and N1, apron 3 and the concrete in front of the
// terminal, with paint, lamps and a sloping edge. Pure geometry in the runway frame of airport-logic.mjs, metres.
// pavement.mjs draws it, so far only behind the switch of depart-switch-logic.mjs.
//
// Areas may lie over each other: they are all level, and their colour must follow from the place alone (the runway is
// |v| <= 30). Only edges that no other area covers get a slope, a painted line and lamps.
//
// Lengths, widths and the points of the centre lines are published (eAIP). The outlines marked "chart" are measured on the
// CAA aerodrome chart, good to about 3 m. The size of the figures and of the thin lines is 示意.
import {parkedAt, pointOf} from "./aircraft-size-logic.mjs";
import {APRON_SHAPES} from "./pavement-outlines-logic.mjs";
import {HOLDING_POSITION, OUR_STAND, POINTS, RUNWAY, TAXIWAY_WIDTH} from "./airport-logic.mjs";
import {FIGURES} from "./painted-figures-logic.mjs";
import {MAIN_X} from "./scene-frame-logic.mjs";

const [DECK_U, DECK_V] = pointOf(parkedAt(OUR_STAND), MAIN_X);
/**
 * Inside this circle the baked ground picture is the ground, outside it the pavement. The picture is laid out around the
 * flight deck on stand 88 by scripts/build-terrain.mjs, and gets coarser with the distance; all eight stands lie inside.
 * Only for a picture that was built that way: the older one lies around the origin of the scene.
 */
export const BAKED_GROUND = Object.freeze({u: DECK_U, v: DECK_V, radius: 120});
export const SLOPE = Object.freeze({width: 4, drop: .5});
/** `apart` metres on straights; in curves closer, one more for each `turn` radians, but never closer than `least`. 示意, like the chart. */
export const LAMPS = Object.freeze({
  blue: Object.freeze({apart: 30, turn: .8, least: 8, out: 1.5, height: .35}),
  green: Object.freeze({apart: 15, turn: .375, least: 3, height: .05})
});
/** What a painted line looks like: its colour, or two yellow lines with a gap of a third between them. */
export const PAINT = Object.freeze({white: 0, yellow: 1, doubleYellow: 2});
/** Half the width of the lines that a nose wheel follows, the narrowest of all. rubber-logic.mjs has the rubber beside them. */
const CENTRE_LINE = .1;

const HALF_RUNWAY = RUNWAY.width / 2;
const at = (id, radius = 0) => [POINTS[id].u, POINTS[id].v, radius];
const CC_RUNWAY = [1232.7, 0];           // chart, like all numbers of the next lines
const W_EAST = [1326, 424], N1_EAST = [1560, 183.7]; // here the taxiways go on, but not this table

// ---- the areas
const RIBBONS = [
  {id: "W", width: TAXIWAY_WIDTH.W,
    path: [W_EAST, at("W/CC"), at("W bend", 95), at("W jog east", 150), at("W jog west", 150), at("W parallel")]},
  {id: "CC", width: TAXIWAY_WIDTH.CC, path: [at("W/CC"), at("N2/CC", 150), at("CC"), at("N1/CC"), CC_RUNWAY]},
  {id: "N1", width: TAXIWAY_WIDTH.N1, path: [N1_EAST, at("N1"), at("N1/CC")]}
];
/** Inner corners between two taxiways: where they meet, a point on each, radius. */
const FILLETS = [
  ["N1/CC", ["CC", CC_RUNWAY], ["N1", at("N1")], 22], ["N1/CC", ["N1", at("N1")], ["CC", at("CC")], 35],
  ["W/CC", ["CC", at("N2/CC")], ["W", W_EAST], 25]
];
/** Areas with an outline of their own, chart; every corner can be seen from `middle`. */
const SHAPES = [
  {id: "W at the runway", middle: [100, 70], rim: [[0, 30], [0, 93], [1, 98], [3.5, 103], [8, 108], [13, 111], [75, 111], [97, 113], [120, 120],
    [193, 160], [290, 160], [300, 153], [291, 136.4], [270, 98], [264, 92], [255, 89.5], [221, 74], [191, 56], [186, 51.5],
    [183.8, 47], [183.6, 42.5], [185.5, 37], [189, 33], [195, 30]]},
  {id: "CC at the runway", middle: [1233, 38], rim: [[1203, 30], [1207, 32], [1210.5, 36], [1212.8, 41], [1214.2, 48], [1222.3, 130],
    [1244.8, 130], [1251, 48], [1251.8, 41], [1254, 36], [1258, 32], [1264, 30]]},
  {id: "corner of W and CC", middle: [1246, 415], rim: [[1262, 330], [1241.3, 330], [1240.6, 392], [1238, 401], [1232, 408],
    [1224, 411.5], [1207, 414], [1145, 425], [1145, 432], [1262, 435]]},
  {id: "apron 3", apron: true, middle: [1400, 300], rim: [[1238, 192], [1245, 290], [1262, 395], [1290, 425], [1324, 416], [1336, 407], [1450, 402],
    [1541, 375], [1541, 192]]},
  // 示意: how far the concrete in front of the terminal reaches. It lies under W and apron 3, and ends under the terminal.
  {id: "aprons 1 and 2", apron: true, middle: [1290, 480], rim: [[996, 446], [1267, 428], [1330, 405], [1450, 395], [1541, 375], [1541, 532], [996, 532]]}
];
/** These lie wholly under other concrete by now. They still say where a taxiway ends and its lamps stand, but nobody needs to draw them. */
const UNDER = ["corner N1/CC N1 CC", "corner W/CC CC W", "corner of W and CC"];
/** Where a taxiway borders on aprons and taxiways that are not here, or goes on as one: no painted edge and no lamps, chart. */
const OPEN = [
  {id: "WH", rim: [[485, 235], [655, 235], [640, 362], [485, 252]]},
  {id: "N2 and apron 2", rim: [[775, 405], [1210, 405], [1210, 430], [830, 456], [775, 437]]},
  {id: "N2 from CC", rim: [[1215, 215], [1232, 215], [1235, 255], [1215, 255]]},
  {id: "apron 1", rim: [[925, 455], [1330, 428], [1330, 470], [925, 470]]},
  {id: "E", rim: [[1290, 400], [1340, 400], [1340, 445], [1290, 445]]},
  {id: "apron 3 beside N1", rim: [[1262, 190], [1600, 190], [1600, 230], [1262, 230]]},
  {id: "N1 to the east", rim: [[1555, 160], [1570, 160], [1570, 210], [1555, 210]]}
];

// ---- the painted centre lines. The first is the way of our aircraft; its radii are those of the tow route.
const CENTRE_LINES = [
  [N1_EAST, at("N1"), at("N1/CC", 40), at("N2/CC", 150), at("W/CC", 45), at("W bend", 95), at("W jog east", 150), at("W jog west", 150),
    at("W parallel", 230), at("W corner", 40), [POINTS["W corner"].u, 0, 30], [84, 0]],
  [[1190, 0], [...CC_RUNWAY, 36], at("N1/CC"), at("CC"), at("N2/CC", 150), [1240.2, 244]],
  [[1275, 0], [...CC_RUNWAY, 36], [1233, 45]],
  [[1290, POINTS["N1/CC"].v - .4], at("N1/CC", 40), [1233.5, 130]],
  [W_EAST, at("W/CC"), [1200, 432.8]],
  [[1258.2, 368], at("W/CC", 40), [1313, 425]]
];
/** Runway-holding markings: the edge farther from the runway. */
export const HOLDING = [HOLDING_POSITION, {id: "CC", from: [1246.5, 88.9], to: [1218.5, 89.5], source: "chart"}];

// ---- lines
const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const unit = ([u, v]) => [u / Math.hypot(u, v), v / Math.hypot(u, v)];
const move = (p, way, by) => [p[0] + way[0] * by, p[1] + way[1] * by];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const length = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** To the right of the direction a → b, seen from above. */
const rightOf = (a, b) => {
  const [u, v] = unit(minus(b, a));
  return [-v, u];
};
const FLATNESS = .03;                    // metres that a straight piece may cut off a curve

/** The corner p between the directions to a and to b, rounded: points from the side of a to the side of b. */
function arc(a, p, b, radius) {
  const to = unit(minus(a, p)), on = unit(minus(b, p)), half = Math.acos(to[0] * on[0] + to[1] * on[1]) / 2;
  const cut = radius / Math.tan(half), centre = move(p, unit([to[0] + on[0], to[1] + on[1]]), radius / Math.sin(half));
  const first = minus(move(p, to, cut), centre), turn = (Math.PI - 2 * half) * Math.sign(cross(to, on)) * -1;
  const n = Math.max(1, Math.ceil(Math.abs(turn) / (2 * Math.acos(1 - FLATNESS / radius))));
  return Array.from({length: n + 1}, (_, i) => {
    const c = Math.cos(turn * i / n), s = Math.sin(turn * i / n);
    return [centre[0] + first[0] * c - first[1] * s, centre[1] + first[0] * s + first[1] * c];
  });
}
/** A line through [u, v, radius] with its corners rounded. */
const rounded = points => points.flatMap((p, i) =>
  p[2] && i && i < points.length - 1 ? arc(points[i - 1], p, points[i + 1], p[2]) : [[p[0], p[1]]]);

/** The lines that nose wheels follow, [[[u, v]]]. */
export const centreLines = () => CENTRE_LINES.map(rounded);

/** For each point the way to its right, longer in corners, so that a shifted line keeps its distance. */
export function sideways(path, closed) {
  const n = path.length, sides = path.map((p, i) => i < n - 1 || closed ? rightOf(p, path[(i + 1) % n]) : null);
  return path.map((_, i) => {
    const a = sides[i ? i - 1 : closed ? n - 1 : 0], b = sides[i] || a, sum = [a[0] + b[0], a[1] + b[1]];
    const longer = 2 / (sum[0] ** 2 + sum[1] ** 2);
    return [sum[0] * longer, sum[1] * longer];
  });
}
const shifted = (path, by, closed) => sideways(path, closed).map((way, i) => move(path[i], way, by));

// ---- areas: {id, apron, faces: [three points], rim: [[a, b]]}. All faces and rims turn to the right, so that the outside
// is always on the left.
const turnOf = points => points.reduce((sum, p, i) => sum + cross(p, points[(i + 1) % points.length]), 0);

function ribbon({id, width, path}) {
  const line = rounded(path), left = shifted(line, -width / 2), right = shifted(line, width / 2), faces = [];
  for (let i = 1; i < line.length; i++) faces.push([left[i - 1], left[i], right[i]], [left[i - 1], right[i], right[i - 1]]);
  return {id, faces, rim: closedRim([...left, ...right.reverse()])};
}
const closedRim = points => points.map((a, i) => [a, points[(i + 1) % points.length]]);
function shape({id, rim, middle = rim[0], apron = false}) {
  const edges = closedRim(turnOf(rim) > 0 ? rim : rim.slice().reverse());
  const faces = edges.map(([a, b]) => [middle, a, b]), size = ([m, a, b]) => cross(minus(a, m), minus(b, m));
  if (faces.some(face => size(face) < -1e-6)) throw Error(id + ": a corner cannot be seen from the middle");
  return {id, apron, faces: faces.filter(face => size(face) > 1e-6), rim: edges};
}
function fillet([corner, [idA, a], [idB, b], radius]) {
  const p = at(corner), wayA = unit(minus(a, p)), wayB = unit(minus(b, p)), sine = Math.abs(cross(wayA, wayB));
  // Where the two edges on the inside of the corner meet.
  const x = move(move(p, wayA, TAXIWAY_WIDTH[idB] / 2 / sine), wayB, TAXIWAY_WIDTH[idA] / 2 / sine);
  const round = arc(move(x, wayA, 1), x, move(x, wayB, 1), radius);
  return shape({id: "corner " + corner + " " + idA + " " + idB, middle: x, rim: [x, ...round]});
}
function inFace([a, b, c], p) {
  return cross(minus(b, a), minus(p, a)) >= 0 && cross(minus(c, b), minus(p, b)) >= 0 && cross(minus(a, c), minus(p, c)) >= 0;
}
const covers = (area, p) => area.faces.some(face => inFace(face, p));

/** The edges of `areas` together: what no other area and none of `more` covers, as connected lines {points, closed}. */
function border(areas, more = []) {
  const left = [];
  for (const area of areas) for (const [a, b] of area.rim) {
    if (length(a, b) < 1e-6) continue;
    const others = [...areas, ...more].filter(o => o !== area), way = minus(b, a), cuts = [0, 1];
    for (const o of others) for (const [c, d] of o.rim) {
      const their = minus(d, c), k = cross(way, their);
      if (Math.abs(k) < 1e-9) continue;
      const t = cross(minus(c, a), their) / k, s = cross(minus(c, a), way) / k;
      if (t > 0 && t < 1 && s > -1e-6 && s < 1 + 1e-6) cuts.push(t);
    }
    cuts.sort((x, y) => x - y);
    for (let i = 1; i < cuts.length; i++) {
      const from = mix(a, b, cuts[i - 1]), to = mix(a, b, cuts[i]);
      if (length(from, to) < .002) continue;
      const outside = move(mix(from, to, .5), rightOf(a, b), -.01);
      if (!others.some(o => covers(o, outside))) left.push([from, to]);
    }
  }
  return connected(left);
}
function connected(edges) {
  const rest = edges.slice(), near = (a, b) => length(a, b) < .02, lines = [];
  while (rest.length) {
    const points = rest.pop().slice();
    for (let more = true; more;) {
      more = false;
      const next = rest.findIndex(e => near(e[0], points.at(-1))), before = rest.findIndex(e => near(e[1], points[0]));
      if (next >= 0) points.push(rest.splice(next, 1)[0][1]);
      else if (before >= 0) points.unshift(rest.splice(before, 1)[0][0]);
      more = next >= 0 || before >= 0;
    }
    const closed = near(points[0], points.at(-1));
    if (closed) points.pop();
    lines.push({points, closed});
  }
  return lines;
}

/** Areas, the edge of the whole pavement, the edges of the taxiways that carry a line and lamps, and the centre lines. */
export function layoutPavement() {
  const L = RUNWAY.length, H = HALF_RUNWAY;
  const runway = shape({id: "runway", middle: [L / 2, 0], rim: [[0, -H], [L, -H], [L, H], [0, H]]});
  const taxiways = [...RIBBONS.map(ribbon), ...FILLETS.map(fillet), ...SHAPES.map(shape)];
  const areas = [runway, ...taxiways];
  return {
    areas, edge: border(areas), marked: border(taxiways.filter(a => !a.apron), [runway, ...OPEN.map(shape)]),
    centres: centreLines()
  };
}

/**
 * What is drawn, {areas, edge}: the pavement of layoutPavement() and the concrete beside it, where our aircraft has no business. It is a table of its
 * own, because the rules for rolling by hand and what they count as solid end at `areas`.
 */
export function drawnGround({areas}) {
  const all = [...areas.filter(a => !UNDER.includes(a.id)), ...APRON_SHAPES.map(shape)];
  return {areas: all, edge: border(all)};
}

function toSegment(p, a, b) {
  const way = minus(b, a), t = Math.max(0, Math.min(1, ((p[0] - a[0]) * way[0] + (p[1] - a[1]) * way[1]) / (way[0] ** 2 + way[1] ** 2)));
  return length(p, move(a, way, t));
}
/** Metres from a point to the edge of the pavement, or of what is drawn: positive on it, negative beside it. */
export function roomAt(layout, u, v) {
  let least = Infinity;
  for (const {points, closed} of layout.edge)
    for (let i = closed ? 0 : 1; i < points.length; i++) least = Math.min(least, toSegment([u, v], points.at(i - 1), points[i]));
  return layout.areas.some(a => covers(a, [u, v])) ? least : -least;
}

// ---- paint: [line, half width, look, closed]
const straight = (from, to, half, look = PAINT.white) => [[from, to], half, look];

function runwayPaint() {
  const out = [], L = RUNWAY.length, H = HALF_RUNWAY;
  for (const side of [-1, 1]) out.push(straight([0, side * (H - .45)], [L, side * (H - .45)], .45));
  for (let u = 85; u < L - 85; u += 60) out.push(straight([u, 0], [u + 36, 0], .45)); // chart: 36 m with gaps of 24 m
  for (const [end, way] of [[0, 1], [L, -1]]) {
    const place = (along, right) => [end + way * along, way * right];
    const bar = (from, to, right, half) => out.push(straight(place(from, right), place(to, right), half));
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) bar(6, 46, side * (2.7 + 3.6 * i), .9);
      bar(400, 447, side * 15.75, 4.75);  // chart: the aiming point, and beside it one to three bars for the distance
      for (const [from, count] of [[150, 3], [300, 3], [600, 2], [750, 1]])
        for (let i = 0; i < count; i++) bar(from, from + 22.5, side * (12 + 3.8 * i), 1);
    }
    [...(end ? "28" : "10")].forEach((figure, i) => {
      for (const [line, closed] of FIGURES[figure]) // their strokes are 1.6 m wide
        out.push([line.map(([x, y]) => place(54 + 18 * y, (i ? 5.5 : -5.5) + 6.5 * (x - .5))), .8, PAINT.white, closed]);
    });
  }
  return out;
}

/** Two solid lines on the side of the taxiway, two broken ones on the side of the runway. */
function holdingPaint({from, to}) {
  const out = [], way = unit(minus(to, from)), long = length(from, to) - .6, side = rightOf(from, to);
  const runwards = side[1] < 0 ? side : [-side[0], -side[1]]; // the runway is at smaller v
  for (let row = 0; row < 4; row++) {
    const place = along => move(move(from, way, along + .3), runwards, .15 + .6 * row);
    if (row < 2) out.push(straight(place(0), place(long), .15, PAINT.yellow));
    else for (let along = 0; along < long - .9; along += 1.8) out.push(straight(place(along), place(along + .9), .15, PAINT.yellow));
  }
  return out;
}

/** Adds lamps along a line to `out`. */
function spread({points, closed}, {apart, turn, least}, out) {
  const line = closed ? [...points, points[0]] : points;
  let due = .5, before = null;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], way = Math.atan2(b[1] - a[1], b[0] - a[0]), long = length(a, b);
    if (before !== null) due += Math.abs(Math.atan2(Math.sin(way - before), Math.cos(way - before))) / turn;
    before = way;
    let along = Math.max(0, (1 - due) * apart);
    for (; along <= long; along += apart) {
      const p = mix(a, b, along / long);
      if (!out.some(q => length(p, q) < least)) out.push(p);
      due = 0;
      if (along + apart > long) break;
    }
    due += (along <= long ? long - along : long) / apart;
  }
}

/**
 * No side of a face is longer when it is drawn, and no piece of a line longer than twice that. Seen from the ground, a corner far
 * away and one beside the eye do not say well enough how deep the points between them lie: paint would come and go.
 */
export const LONGEST = 160;
const inPieces = (points, closed) => points.flatMap((p, i) => {
  const q = points[(i + 1) % points.length], n = i + 1 < points.length || closed ? Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (2 * LONGEST)) : 1;
  return Array.from({length: Math.max(1, n)}, (_, k) => k ? [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n] : p);
});

/**
 * Everything for the picture; ground: see drawnGround(). Positions are [u, height, v], three.js style with y up; every face looks up.
 * surface  the pavement, level at 0, and the slope around it, whose outer edge has the height -SLOPE.drop
 * paint    to be drawn over it, positions only [u, v]. line: way to the outside of the line (u, v, 127 = 1), half width with the sign of the side in
 *          units of 5 cm, PAINT. With these the drawing can widen a line that is thinner than a pixel, and fade it instead.
 * lamps    the first `blue` stand beside the edges, the others are green and lie in the centre lines
 */
export function pavementMesh(layout, ground = drawnGround(layout)) {
  const surface = {position: [], index: []}, paint = {position: [], line: [], index: []};
  const corners = new Map();
  const corner = ([u, v], height) => {
    const key = u.toFixed(3) + " " + v.toFixed(3) + " " + height;
    if (!corners.has(key)) corners.set(key, surface.position.push(u, height, v) / 3 - 1);
    return corners.get(key);
  };
  // From above, u to the right and v downwards: a face that turns to the right there has to be turned round to look up.
  for (const {faces} of ground.areas) for (const [a, b, c] of faces)
    surface.index.push(corner(a, 0), corner(c, 0), corner(b, 0));
  for (const {points, closed} of ground.edge) {
    const low = shifted(points, -SLOPE.width, closed);
    for (let i = closed ? 0 : 1; i < points.length; i++) {
      const k = (i || points.length) - 1, a = corner(points[k], 0), b = corner(points[i], 0);
      const c = corner(low[i], -SLOPE.drop), d = corner(low[k], -SLOPE.drop);
      surface.index.push(a, b, c, a, c, d);
    }
  }

  const draw = ([points, half, look, closed = false]) => {
    const path = inPieces(points, closed), ways = sideways(path, closed);
    const first = paint.position.length / 2, n = path.length;
    path.forEach((p, i) => {
      for (const side of [-1, 1]) {
        const [u, v] = move(p, ways[i], half * side), way = unit(ways[i]);
        paint.position.push(u, v);
        paint.line.push(...way.map(x => Math.round(127 * side * x)), Math.round(half * side / .05), look);
      }
    });
    for (let i = closed ? 0 : 1; i < n; i++) {
      const a = first + 2 * ((i || n) - 1), b = first + 2 * i;
      paint.index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  };
  for (const line of runwayPaint()) draw(line);
  for (const line of layout.centres) draw([line, CENTRE_LINE, PAINT.yellow]);
  for (const {points, closed} of layout.marked) draw([shifted(points, .25, closed), .25, PAINT.doubleYellow, closed]);
  for (const place of HOLDING) holdingPaint(place).forEach(line => draw(line));

  const blue = [], green = [];
  for (const {points, closed} of layout.marked) spread({points: shifted(points, -LAMPS.blue.out, closed), closed}, LAMPS.blue, blue);
  for (const points of layout.centres) spread({points}, LAMPS.green, green);
  const lamps = [...blue.map(p => [p[0], LAMPS.blue.height, p[1]]), ...green.map(p => [p[0], LAMPS.green.height, p[1]])];
  return {
    surface: {position: Float32Array.from(surface.position), index: Uint16Array.from(surface.index)},
    paint: {position: Float32Array.from(paint.position), line: Int8Array.from(paint.line), index: Uint16Array.from(paint.index)},
    lamps: {position: Float32Array.from(lamps.flat()), blue: blue.length}
  };
}
