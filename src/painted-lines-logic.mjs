// SPDX-License-Identifier: GPL-2.0-only
// The painted lines of apron 3 around stand 88, and the rubber along them, as shapes: sharp from wherever the aircraft goes.
// The picture of the ground (scripts/build-terrain.mjs) is made for the eye on the stand and is too coarse for lines anywhere else, so
// within MARKS_REACH it leaves out what is here. Pure geometry, no three.js; environment-ground.mjs draws it.
//
// Where the stands and the road lie is published (airport-logic.mjs). The curves, bars, figures and red outlines are 示意.
// Frame: a along the runway, b to the right of it, metres, from the flight deck on stand 88, as in scripts/build-terrain.mjs.
import {parkedAt, pointOf} from "./aircraft-size-logic.mjs";
import {POINTS, ROADS, STANDS} from "./airport-logic.mjs";
import {groundRings, runwayToScene} from "./environment-logic.mjs";
import {FIGURES} from "./painted-figures-logic.mjs";
import {BAKED_GROUND, sideways} from "./pavement-logic.mjs";
import {MAIN_X, TURN} from "./scene-frame-logic.mjs";

const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x, table = (u, v) => runwayToScene([u, v]);
export const MARKS_REACH = BAKED_GROUND.radius;
/** Whether the lines at a, b are drawn as shapes, so that no picture must have them. */
export const drawnAsShapes = (a, b) => a * a + b * b < MARKS_REACH * MARKS_REACH;
/**
 * b where the picture of the ground ends towards taxiway N1 once pavement.mjs draws the airport, on a joint between slabs: beyond it has
 * the lines, the rubber and the edge of the taxiway sharp, and nothing of the picture is needed there.
 */
export const PICTURE_NORTH = -65;
/** Linear colours of the paint, for the pictures as well. */
export const PAINTS = Object.freeze({white: [.60, .60, .57], yellow: [.52, .33, .035], red: [.36, .035, .025]});
/** What a shape is, as the shader reads it: the order of PAINTS, then the rubber beside a line. */
export const LOOK = Object.freeze({white: 1, yellow: 2, red: 3, rubber: 4});
/** Half the widths of the lines. */
export const HALF = Object.freeze({lead: .12, stop: .16, bar: .1, red: .14, road: .14, middle: .1, figure: .14});
/** The strip that carries the rubber of a line: metres to each side. */
export const RUBBER_REACH = 5.5;

// ---- the lines that lead to the stands
export const LEAD_TURN = 26; // metres, radius from the taxilane to a stand
/** The taxilane E, chart: scripts/airport-plan.mjs has the others. */
export const LANE_E = Object.freeze([[POINTS["W/CC"].u, POINTS["W/CC"].v], [1308.6, 425], [1433.6, 415], [1454.6, 411], [1638.6, 357], [1760, 320]].map(Object.freeze));
/** b of a line of points at a. */
export function alongLine(line, a) {
  for (let i = 1; i < line.length; i++) {
    const [x, y] = line[i - 1], [X, Y] = line[i];
    if ((a - x) * (a - X) <= 0 && x !== X) return y + (Y - y) * (a - x) / (X - x);
  }
  return line.at(-1)[1];
}
const E = LANE_E.map(p => table(...p)), [LANE_A, LANE_B] = E[0], [BEND_A, BEND_B] = table(POINTS["W bend"].u, POINTS["W bend"].v);
/** Where the taxilane W, or east of CC the taxilane E, runs at a. */
export const laneAt = a => a > LANE_A ? alongLine(E, a) : LANE_B + (LANE_A - a) * (BEND_B - LANE_B) / (LANE_A - BEND_A);
export const N1_B = table(0, POINTS["N1/CC"].v)[1];
const N1 = ["N1/CC", "N1"].map(id => table(POINTS[id].u, POINTS[id].v));
/** Where taxiway N1 runs at the end of the curve from a stand at a: it is not quite parallel to the runway. */
const n1At = a => alongLine(N1, a - LEAD_TURN);
/** A stand: where the flight deck comes to rest, heading, number, and the length of the straight line to it. lane(a): b of the lane it comes from. */
export function placed(stand, lane) {
  const [a, b] = table(...pointOf(parkedAt(stand), MAIN_X));
  return {a, b, h: stand.heading, no: stand.id, lead: Math.abs(b - lane(a)) - LEAD_TURN};
}
export const REMOTE = Object.fromEntries(Object.values(STANDS).map(s => [s.id, placed(s, s.heading > 0 ? n1At : laneAt)]));

/** Half the width of the red outline `ahead` metres before the flight deck; it goes from -43 to 4.5. */
export function outlineHalf(ahead) {
  if (ahead < -9) return ahead > -29 ? 19.5 : 6.5;
  const t = clamp((ahead + 9) / 10);
  return 19.5 - 14.5 * t * t * (3 - 2 * t);
}
export const OUTLINE_FROM = -43, OUTLINE_TO = 4.5;
const FIGURE = {width: 1.6, height: 4, gap: .36, from: 2}; // metres; gap: to the middle of the line, from: metres after its beginning

/** Everything painted on one stand: {line: [[ahead, right]], half, look, closed, along}. */
function onStand({no, lead, h}) {
  const list = [], add = (look, half, line, closed = false) => list.push({look, half, line, closed});
  const side = Math.sign(h), end = -lead, way = [];
  // The curve from the taxilane; aircraft come from the west.
  for (let i = 12; i > 0; i--) {const t = i / 12 * Math.PI / 2; way.push([end - LEAD_TURN * Math.sin(t), side * LEAD_TURN * (1 - Math.cos(t))]);}
  add(LOOK.rubber, RUBBER_REACH, [...way, [end, 0], [-15.5, 0], [-12, 0], [-1.5, 0]]);
  for (const s of [-1, 1]) {
    add(LOOK.red, HALF.red, [[OUTLINE_FROM, s * 6.5], [-29, s * 6.5]]);
    add(LOOK.red, HALF.red, [[-29, s * 19.5], [-9, s * 19.5], ...[1, 2, 3, 4, 5, 6, 7].map(i => [-9 + 1.25 * i, s * outlineHalf(-9 + 1.25 * i)]), [1, s * 5], [OUTLINE_TO, s * 5]]);
  }
  add(LOOK.red, HALF.bar, [[OUTLINE_TO, -5], [OUTLINE_TO, 5]]);
  add(LOOK.yellow, HALF.lead, [...way, [end, 0], [2, 0]]);
  add(LOOK.yellow, HALF.stop, [[2, -1.4], [2, 1.4]]);
  for (const ahead of [.4, -1.3]) add(LOOK.yellow, HALF.bar, [[ahead, -.8], [ahead, .8]]);
  [...no].forEach((figure, i) => {
    const left = i ? FIGURE.gap : -FIGURE.gap - FIGURE.width;
    for (const [line, closed] of FIGURES[figure] || [])
      add(LOOK.yellow, HALF.figure, line.map(([x, y]) => [end + FIGURE.from + FIGURE.height * y, left + FIGURE.width * x]), closed);
  });
  return list;
}
/** The road before the noses: its edges, and pieces of 3 m in its middle. */
function onRoad({width, line}) {
  const path = line.map(p => table(...p)), ways = sideways(path), list = [];
  const beside = by => path.map(([a, b], i) => [a + ways[i][0] * by, b + ways[i][1] * by]);
  for (const s of [-1, 1]) list.push({look: LOOK.white, half: HALF.road, line: beside(s * (width / 2 - .1))});
  for (let i = 1, far = 0; i < path.length; i++) {
    const [[x, y], [X, Y]] = [path[i - 1], path[i]], long = Math.hypot(X - x, Y - y), at = s => [x + (X - x) * s / long, y + (Y - y) * s / long];
    for (let s = -(far % 6); s < long; s += 6) if (s + 3 > 0) list.push({look: LOOK.white, half: HALF.middle, line: [at(Math.max(s, 0)), at(Math.min(s + 3, long))]});
    far += long;
  }
  return list;
}

/** A line cut to the circle of MARKS_REACH and into pieces of at most `most` metres. */
function cut(line, closed, most) {
  const points = closed ? [...line, line[0]] : line, parts = [];
  let part = null;
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]], d = [q[0] - p[0], q[1] - p[1]], A = d[0] ** 2 + d[1] ** 2, B = p[0] * d[0] + p[1] * d[1];
    const root = B * B - A * (p[0] ** 2 + p[1] ** 2 - MARKS_REACH ** 2);
    if (root <= 0 || !A) {part = null; continue;}
    const from = Math.max(0, (-B - Math.sqrt(root)) / A), to = Math.min(1, (-B + Math.sqrt(root)) / A);
    if (from >= to) {part = null; continue;}
    const n = Math.max(1, Math.ceil(Math.sqrt(A) * (to - from) / most)), at = t => [p[0] + d[0] * t, p[1] + d[1] * t];
    if (!part || from > 0) parts.push(part = [at(from)]);
    for (let k = 1; k <= n; k++) part.push(at(from + (to - from) * k / n));
    if (to < 1) part = null;
  }
  return parts;
}
/** All shapes: {line: [[a, b]], half, look, along: metres before the flight deck of its stand for each point of a line of rubber}. */
export function apronMarks() {
  const list = [];
  const pieces = ({line, half, look, closed}, most) => {
    const whole = closed && line.every(([a, b]) => drawnAsShapes(a, b));
    if (whole) list.push({line, half, look, closed: true}); else for (const part of cut(line, closed, most)) list.push({line: part, half, look, closed: false});
  };
  for (const mark of onRoad(ROADS.nose)) pieces(mark, 16);
  for (const stand of Object.values(REMOTE)) {
    const c = Math.cos(stand.h), s = Math.sin(stand.h);
    for (const {line, ...mark} of onStand(stand)) pieces({...mark, line: line.map(([F, R]) => [stand.a + c * F - s * R, stand.b + s * F + c * R])}, mark.look === LOOK.rubber ? 8 : 16);
  }
  return list;
}

/** How many metres before the flight deck of the nearest stand a point of its line lies, along the line; and how much rubber there is. */
function onLead(a, b) {
  let best = 1e9, along = 0, much = 0;
  for (const s of Object.values(REMOTE)) {
    const c = Math.cos(s.h), n = Math.sin(s.h), F = (a - s.a) * c + (b - s.b) * n, R = -(a - s.a) * n + (b - s.b) * c, x = R * Math.sign(s.h), y = F + s.lead;
    const bent = y < 0 && x > -1, off = bent ? Math.abs(Math.hypot(LEAD_TURN - x, y) - LEAD_TURN) : Math.abs(R), t = bent ? Math.atan2(-y, LEAD_TURN - x) : 0;
    if (off < best) {best = off; along = bent ? -s.lead - LEAD_TURN * t : F; much = clamp((Math.PI / 2 - t) * 3);}
  }
  return [along, much];
}
/**
 * The mesh, in the scene: position x, z. mark: way to the outside of the line, x and z, signed metres from its middle, LOOK.
 * place: metres along the line, and the row of the picture of the ground there. For rubber the fraction of LOOK says how much there is.
 */
export function marksMesh(marks = apronMarks()) {
  const position = [], mark = [], place = [], index = [], rings = groundRings(96), cos = Math.cos(TURN), sin = Math.sin(TURN);
  const row = r => {
    let i = 1;
    while (i < 96 && rings[i] > r) i++;
    return clamp((i - 1 + (rings[i - 1] - r) / (rings[i - 1] - rings[i])) / 96);
  };
  for (const {line, half, look, closed} of marks) {
    const ways = sideways(line, closed), first = position.length / 2, n = line.length;
    line.forEach(([a, b], i) => {
      const [along, much] = look === LOOK.rubber ? onLead(a, b) : [0, 0];
      for (const side of [-half, half]) {
        const [x, y] = ways[i], p = a + x * side, q = b + y * side;
        position.push(-(cos * p + sin * q), sin * p - cos * q);
        mark.push(-(cos * x + sin * y) * Math.sign(side), (sin * x - cos * y) * Math.sign(side), side, look + .8 * much);
        place.push(along, row(Math.hypot(p, q)));
      }
    });
    for (let i = closed ? 0 : 1; i < n; i++) {const a = first + 2 * ((i || n) - 1), b = first + 2 * i; index.push(a, a + 1, b, b, a + 1, b + 1);}
  }
  return {position: Float32Array.from(position), mark: Float32Array.from(mark), place: Float32Array.from(place), index: Uint16Array.from(index)};
}
