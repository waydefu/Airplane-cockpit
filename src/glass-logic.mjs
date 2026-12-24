// SPDX-License-Identifier: GPL-2.0-only
// Geometry of the thin panes that carry our own pictures in front of the dark glass of the model: small instrument
// windows and tablets. Pure calculation, testable in node; glass.mjs makes the mesh.
//
// A pane is four corners [x,y,z] in the aircraft's frame (metres), in the order in which the crew sees them:
// top left, top right, bottom right, bottom left.

const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Unit vector out of the glass, towards the crew. */
export function paneNormal([topLeft, topRight, , bottomLeft]) {
  const n = cross(minus(bottomLeft, topLeft), minus(topRight, topLeft)), length = Math.hypot(...n);
  return n.map(v => v / length);
}
export function liftPane(corners, metres) {
  const n = paneNormal(corners);
  return corners.map(p => p.map((v, i) => v + n[i] * metres));
}
/** Where a line of sight meets the front of a pane: {u, v, distance}, u and v from 0 to 1 from the top left corner; or null. */
export function paneHit(origin, direction, corners) {
  const n = paneNormal(corners), towards = dot(direction, n);
  if (towards > -1e-6) return null;
  const distance = dot(minus(corners[0], origin), n) / towards;
  if (!(distance > 0)) return null;
  const at = minus(origin.map((v, i) => v + direction[i] * distance), corners[0]);
  const right = minus(corners[1], corners[0]), down = minus(corners[3], corners[0]);
  const rr = dot(right, right), dd = dot(down, down), rd = dot(right, down), ar = dot(at, right), ad = dot(at, down), k = rr * dd - rd * rd;
  const u = (ar * dd - ad * rd) / k, v = (ad * rr - ar * rd) / k;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? {u, v, distance} : null;
}

const GAP = 8; // pixels between cells, so that small mipmaps do not mix neighbours
/** Places pictures {id, size: [w, h]} in rows on one sheet. Returns a map id → {x, y, w, h}; throws if the sheet is too small. */
export function packCells(cells, width, height) {
  const places = new Map(), order = [...cells].sort((a, b) => b.size[1] - a.size[1] || b.size[0] - a.size[0]);
  let x = GAP, y = GAP, row = 0;
  for (const {id, size: [w, h]} of order) {
    if (x + w + GAP > width) { x = GAP; y += row + GAP; row = 0; }
    if (x + w + GAP > width || y + h + GAP > height) throw new Error("no room for the picture of " + id);
    places.set(id, {x, y, w, h});
    x += w + GAP; row = Math.max(row, h);
  }
  return places;
}

const millimetres = (a, b) => Math.hypot(...minus(a, b)) * 1000;
/**
 * One mesh for all panes: panes [{corners, cell}], cell in pixels of a sheet of width × height with y downwards.
 * rim: distances to the left, upper, right and lower edge of the pane in millimetres, for the light on the glass.
 */
export function paneArrays(panes, width, height) {
  const position = new Float32Array(panes.length * 12), normal = new Float32Array(panes.length * 12), uv = new Float32Array(panes.length * 8), rim = new Float32Array(panes.length * 16), index = [];
  panes.forEach(({corners, cell: {x, y, w, h}}, i) => {
    const n = paneNormal(corners), at = i * 4;
    corners.forEach((p, k) => { position.set(p, (at + k) * 3); normal.set(n, (at + k) * 3); });
    uv.set([x, y, x + w, y, x + w, y + h, x, y + h].map((v, k) => v / (k % 2 ? height : width)), at * 2);
    const wide = millimetres(corners[0], corners[1]), tall = millimetres(corners[0], corners[3]);
    rim.set([0, 0, wide, tall, wide, 0, 0, tall, wide, tall, 0, 0, 0, tall, wide, 0], at * 4);
    index.push(at, at + 3, at + 2, at, at + 2, at + 1);
  });
  return {position, normal, uv, rim, index};
}
