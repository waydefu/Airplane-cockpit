// SPDX-License-Identifier: GPL-2.0-only
// What of a baked mesh stands in the way of a vehicle: whole faces, because a wall has no corner between the ground and its roof.

/** The part of a face between two heights, seen from above; empty when it is lower or higher. */
function cut(face, low, high) {
  let points = face;
  for (const [limit, side] of [[low, 1], [high, -1]]) {
    const kept = [];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length], a = (p[2] - limit) * side, b = (q[2] - limit) * side;
      if (a >= 0) kept.push(p);
      if (a >= 0 !== b >= 0) { const t = a / (a - b); kept.push([0, 1, 2].map(k => p[k] + (q[k] - p[k]) * t)); }
    });
    points = kept;
  }
  return points.map(([u, v]) => [u, v]);
}
const toSegment = ([x, y], [a, b], [c, d]) => {
  const dx = c - a, dy = d - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a - dx * t, y - b - dy * t);
};
const turn = ([a, b], [c, d], [e, f]) => (c - a) * (f - b) - (d - b) * (e - a);
const cross = (a, b, c, d) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
const within = ([x, y], shape) => {
  let is = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [a, b] = shape[i], [c, d] = shape[j];
    if (b > y !== d > y && x < a + (y - b) * (c - a) / (d - b)) is = !is;
  }
  return is;
};
/** Metres between two shapes, 0 where they touch or one lies in the other. Two points are a line. */
export function between(one, other) {
  if (within(one[0], other) || within(other[0], one)) return 0;
  let least = Infinity;
  for (let i = 0; i < one.length; i++) for (let k = 0; k < other.length; k++) {
    const a = one[i], b = one[(i + 1) % one.length], c = other[k], d = other[(k + 1) % other.length];
    if (cross(a, b, c, d)) return 0;
    least = Math.min(least, toSegment(a, c, d), toSegment(b, c, d), toSegment(c, a, b), toSegment(d, a, b));
  }
  return least;
}
/**
 * Looks up what stands between two heights. faces: triangles of [u, v, z]. Returns (shape, reach) => {metres, at}: how far the nearest
 * thing is from the shape and where it stands; Infinity when nothing is within reach.
 */
export function solids(faces, low, high) {
  const size = 20, cells = new Map(), box = shape => [0, 1].flatMap(k => [Math.min(...shape.map(p => p[k])), Math.max(...shape.map(p => p[k]))]);
  const each = ([u0, u1, v0, v1], visit) => { for (let i = Math.floor(u0 / size); i <= u1 / size; i++) for (let k = Math.floor(v0 / size); k <= v1 / size; k++) visit(i + "," + k); };
  for (const face of faces) {
    const shape = cut(face, low, high);
    if (shape.length) each(box(shape), key => { if (!cells.has(key)) cells.set(key, []); cells.get(key).push(shape); });
  }
  return (shape, reach) => {
    const [u0, u1, v0, v1] = box(shape), seen = new Set(), found = {metres: Infinity, at: null};
    each([u0 - reach, u1 + reach, v0 - reach, v1 + reach], key => {
      for (const thing of cells.get(key) || []) {
        if (seen.has(thing)) continue;
        seen.add(thing);
        const metres = between(shape, thing);
        if (metres < found.metres && metres <= reach) { found.metres = metres; found.at = thing[0]; }
      }
    });
    return found;
  };
}
/** The triangles of a Mesh of build-terrain.mjs in the runway frame. */
export const facesOf = (mesh, u, v, corners = mesh.v, index = mesh.i) => Array.from({length: index.length / 3}, (_, t) => [0, 1, 2].map(k => { const p = corners[index[t * 3 + k]]; return [p[0] + u, p[1] + v, p[2]]; }));
