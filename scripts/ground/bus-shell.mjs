// SPDX-License-Identifier: GPL-2.0-only
// The shell of the bus that takes passengers over the apron: walls, roof, wheel arches and windows, cut from one outline. Original design: it shows
// how such buses are built (low floor, wide doors on both sides, a dark band of glass) and copies no manufacturer. Sizes: REFERENCES 20.
// Frame of a vehicle: +x forward, +y up, +z to its right. Everything is given for one side and mirrored.
import {REGIONS, SIZE} from "./atlas.mjs";
import {dot, unit} from "./mesh.mjs";

/** Metres. doors: middle of each; the same on both sides. Read by src/bus.mjs from bus.glb. */
export const BUS_SHAPE = Object.freeze({length: 13.9, width: 3, height: 3.1, floor: .3, doors: Object.freeze([.75, -2.35, -5.55]), half: .73, sill: .32, head: 2.5, axles: Object.freeze([[3, .5], [-4.1, .42]])});
const L = BUS_SHAPE.length / 2, W = BUS_SHAPE.width / 2, {doors: DOORS, half: HALF, sill: STEP, head: HEAD, axles: AXLES} = BUS_SHAPE;
export const WALL = .06; // thickness

export const LOOK = {
  white: {colour: [.9, .91, .9], rough: .34}, line: {colour: [.16, .4, .56], rough: .34}, skirt: {colour: [.2, .21, .22], rough: .7}, black: {colour: [.025, .028, .03], rough: .12},
  rubber: {colour: [.05, .05, .055], rough: .85}, under: {colour: [.08, .08, .085], rough: .95}, seam: {colour: [.3, .31, .32], rough: .7}
};
const DIRT = [.62, .56, .48], DIRTY = 1.1;      // brown of the apron on the lower part of the walls, up to this height
/** Metres of the wall as pixels of the plain paint, whose sheet brings stains and scratches. */
const paintAt = (along, y) => {
  const [x0, y0, w, h] = REGIONS.paint, u = (along / 5.6) % 2, fold = u < 0 ? u + 2 : u;
  return [(x0 + 4 + (w - 8) * (fold > 1 ? 2 - fold : fold)) / SIZE, (y0 + 4 + (h - 8) * Math.min(1, Math.max(0, y / 3.4))) / SIZE];
};
export const worn = (style, y) => {
  const share = Math.max(0, 1 - y / DIRTY) ** 1.5 * .3;
  return {...style, colour: style.colour.map((v, k) => v * (1 - share) + v * DIRT[k] * share)};
};
/** Four corners in any order round; it is turned so that it faces along the normals. normals: one for all, or one each. */
export function patch(m, corners, normals, style, uv = null) {
  const each = Array.isArray(normals[0]) ? normals : corners.map(() => normals), [a, b, c, d] = corners;
  const face = [0, 1, 2].map(k => {const i = (k + 1) % 3, j = (k + 2) % 3; return (c[i] - a[i]) * (d[j] - b[j]) - (c[j] - a[j]) * (d[i] - b[i]);});
  const ids = corners.map((p, k) => m.vertex(p, unit(each[k]), uv ? uv[k] : paintAt(p[0] + p[2], p[1]), worn(style, p[1])));
  if (dot(face, each.reduce((sum, n) => sum.map((v, k) => v + n[k]), [0, 0, 0])) < 0) ids.reverse();
  return m.face(...ids);
}

// ---- the outline from above, and how it changes with height
const FRONT = 5.82, ROUND = .45, REAR = .14, TOP = 2.74;
const rake = y => y < .95 ? .05 * (1 - y / .95) ** 2 : .5 * ((y - .95) / 1.9) ** 1.15;       // how far the front leans back
const inset = y => y <= 2.62 ? 0 : y <= TOP ? .03 : .13;                                      // the walls bend into the roof
const tilt = y => y <= 2.62 ? 0 : y <= TOP ? .55 : 1.6;
/** A point of the outline: x, z before the change with height, and its normal from above. */
const at = ([x, z, nx, nz], y) => {
  const lean = Math.max(0, (x - FRONT) / (L - FRONT)), side = Math.min(1, W / (Math.abs(z) || 1e-6)), by = inset(y);
  return {p: [x - lean * rake(y) - nx * by * (side > 0 ? 1 : 0), y, z - nz * by], n: [nx, tilt(y) + (nx > .3 && y > .95 ? .3 * nx : 0), nz]};
};
const arc = (cx, cz, r, from, to, steps) => Array.from({length: steps + 1}, (_, i) => {
  const a = (from + (to - from) * i / steps) * Math.PI / 180;
  return [cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
});
/** Corners of the right side (+z), from the wall to the middle of the front, and of the rear. */
const FRONT_CORNER = arc(L - ROUND, W - ROUND, ROUND, 90, 0, 5), REAR_CORNER = arc(-L + REAR, W - REAR, REAR, 90, 180, 2);
const mirrored = ([x, z, nx, nz]) => [x, -z, nx, -nz];

// ---- what the walls are made of, row by row
const ROWS = [.24, .42, .92, 1, 1.2, 1.28, 2.42, HEAD, 2.62, TOP, 2.84], SIDE_ROWS = [ROWS[0], STEP, ...ROWS.slice(1)]; // the doors begin at STEP
const within = (v, [a, b]) => v > a && v < b, DOOR_SPANS = DOORS.map(x => [x - HALF, x + HALF]), ARCHES = AXLES.map(([x, r]) => [x - r - .16, x + r + .16]);
const PANES = [[-4.72, -3.18], [-1.52, -.08], [1.58, 3.02], [3.12, 4.4], [4.62, 5.74]];
/** Along a side wall: x where something begins or ends. */
const STATIONS = [...new Set([-L + REAR, L - ROUND, FRONT, ...DOOR_SPANS.flat(), ...ARCHES.flat(), ...PANES.flat()])].sort((a, b) => a - b);
function wallAt(x, y) {
  if (DOOR_SPANS.some(span => within(x, span)) && y > STEP && y < HEAD) return "hole";
  if (y < 1.2 && ARCHES.some(span => within(x, span))) return "arch";
  if (y < .42) return "skirt";
  if (y > 1.2 && y < HEAD) return y > 1.28 && y < 2.42 && PANES.some(span => within(x, span)) ? "glass" : "black";
  return y > .92 && y < 1 ? "line" : "white";
}
const frontAt = (k, y) => y < .42 ? "skirt" : y < .92 ? "white" : y > 1.2 && y < 2.42 && k > 1 ? "glass" : y < 2.62 ? "black" : "white";
const rearAt = y => y < .42 ? "skirt" : y > 1.2 && y < HEAD ? "black" : y > .92 && y < 1 ? "line" : "white";

/** Walls and roof into m, panes into glass; what is seen from inside comes from bus.mjs. */
export function shell(m, glass) {
  const put = (kind, a, b, y0, y1) => {
    const corners = [at(a, y0), at(b, y0), at(b, y1), at(a, y1)];
    if (kind !== "glass") return patch(m, corners.map(c => c.p), corners.map(c => c.n), LOOK[kind]);
    return patch(glass, corners.map(c => c.p), corners.map(c => c.n), LOOK.black);
  };
  for (const flip of [p => p, mirrored]) {
    SIDE_ROWS.slice(1).forEach((y1, r) => {
      const y0 = SIDE_ROWS[r], y = (y0 + y1) / 2;
      // Side: neighbours made of the same are one piece, except where the front begins to lean.
      let from = 0;
      for (let i = 1; i < STATIONS.length; i++) {
        const kind = wallAt((STATIONS[i - 1] + STATIONS[i]) / 2, y), next = i + 1 < STATIONS.length ? wallAt((STATIONS[i] + STATIONS[i + 1]) / 2, y) : "";
        if (kind === next && STATIONS[i] !== FRONT) continue;
        if (kind !== "hole" && kind !== "arch") put(kind, flip([STATIONS[from], W, 0, 1]), flip([STATIONS[i], W, 0, 1]), y0, y1);
        from = i;
      }
    });
    ROWS.slice(1).forEach((y1, r) => {
      const y0 = ROWS[r], y = (y0 + y1) / 2;
      FRONT_CORNER.slice(1).forEach((b, k) => put(frontAt(k, y), flip(FRONT_CORNER[k]), flip(b), y0, y1));
      REAR_CORNER.slice(1).forEach((b, k) => put(rearAt(y), flip(REAR_CORNER[k]), flip(b), y0, y1));
    });
    for (const [x, r] of AXLES) arch(m, x, r, flip([0, 1, 0, 1])[1]);
  }
  const front = FRONT_CORNER.at(-1), rear = REAR_CORNER.at(-1), rearPane = y => y > 1.28 && y < 2.42;
  ROWS.slice(1).forEach((y1, r) => {
    const y0 = ROWS[r], y = (y0 + y1) / 2, wide = [-1.05, 1.05];
    put(frontAt(9, y), front, mirrored(front), y0, y1);
    if (!rearPane(y)) return void put(rearAt(y), rear, mirrored(rear), y0, y1);
    put("glass", [rear[0], wide[0], -1, 0], [rear[0], wide[1], -1, 0], y0, y1);
    for (const s of [-1, 1]) put("black", [rear[0], s * 1.05, -1, 0], [rear[0], s * rear[1], -1, 0], y0, y1);
  });
  // Roof: one more ring towards the middle, then from side to side. Below: the bottom.
  const half = [...REAR_CORNER].reverse().concat(FRONT_CORNER), edge = p => at(p, 2.84), crown = p => {const {p: [x, , z]} = at(p, 2.84); return {p: [x - Math.sign(x) * .3, 2.9, z - Math.sign(z) * .42], n: [0, 1, 0]};};
  for (let i = 1; i < half.length; i++) {
    const [a, b] = [half[i - 1], half[i]];
    for (const flip of [p => p, mirrored]) {
      const c = [edge(flip(a)), edge(flip(b)), crown(flip(b)), crown(flip(a))];
      patch(m, c.map(v => v.p), c.map(v => v.n), LOOK.white);
    }
    const c = [crown(a), crown(b), crown(mirrored(b)), crown(mirrored(a))], low = [a, b, mirrored(b), mirrored(a)].map(p => at(p, .24).p);
    patch(m, c.map(v => v.p), [0, 1, 0], LOOK.white);
    patch(m, low, [0, -1, 0], LOOK.under);
  }
  for (const [a, b] of [[front, mirrored(front)], [rear, mirrored(rear)]]) {
    const c = [edge(a), edge(b), crown(b), crown(a)];
    patch(m, c.map(v => v.p), c.map(v => v.n), LOOK.white);
  }
}

/** The wall round a wheel, its rubber lip and the dark space behind. side: 1 right, -1 left. */
function arch(m, x, r, side) {
  const wide = r + .16, y0 = .24, y1 = 1.2, radius = r + .1, z = side * W, deep = side * (W - .62), low = Math.asin((y0 - r) / radius);
  const angles = [low, Math.atan2(y1 - r, wide), Math.atan2(y1 - r, -wide), Math.PI - low];
  for (let k = 1; k < 14; k++) angles.push(low + (Math.PI - 2 * low) * k / 14);
  angles.sort((a, b) => a - b);
  const on = (a, far) => [x + Math.cos(a) * far, Math.max(y0, r + Math.sin(a) * far)];
  const rim = a => {const c = Math.cos(a), s = Math.sin(a), k = Math.min(Math.abs(c) < 1e-9 ? 1e9 : wide / Math.abs(c), s <= 0 ? 1e9 : (y1 - r) / s); return [x + c * k, Math.max(y0, r + s * k)];};
  for (let i = 1; i < angles.length; i++) {
    const [a, b] = [angles[i - 1], angles[i]], p = on(a, radius), q = on(b, radius), p2 = on(a, radius + .045), q2 = on(b, radius + .045), mid = (a + b) / 2;
    patch(m, [[...p, z], [...q, z], [...rim(b), z], [...rim(a), z]], [0, 0, side], LOOK.white);
    patch(m, [[...p, z + side * .012], [...q, z + side * .012], [...q2, z + side * .012], [...p2, z + side * .012]], [0, 0, side], LOOK.rubber);
    patch(m, [[...p, z], [...q, z], [...q, deep], [...p, deep]], [-Math.cos(mid), -Math.sin(mid), 0], LOOK.under);
    patch(m, [[...p, deep], [...q, deep], [q[0], y0, deep], [p[0], y0, deep]], [0, 0, side], LOOK.under);
  }
}
