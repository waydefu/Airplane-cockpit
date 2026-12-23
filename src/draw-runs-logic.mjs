// SPDX-License-Identifier: GPL-2.0-only
// Which triangles of a large mesh are worth drawing. The mesh is cut into pieces in the order of its index, each with a
// box around it; what the camera can see are then a few stretches of the index, and each stretch is one draw. Pure
// rules, tested in Node. They only ever err by drawing too much.

/**
 * Puts triangles that lie in the same square of the ground, `cell` metres wide, next to each other in the index, so that
 * the pieces become compact. Within a square the order stays. For a mesh whose index jumps from one end to the other.
 */
export function gather(position, index, start, count, cell) {
  const squares = new Map();
  for (let k = start; k < start + count; k += 3) {
    const at = c => Math.floor((position[index[k] * 3 + c] + position[index[k + 1] * 3 + c] + position[index[k + 2] * 3 + c]) / 3 / cell);
    const key = at(2) + "," + at(0);
    if (!squares.has(key)) squares.set(key, {z: at(2), x: at(0), corners: []});
    squares.get(key).corners.push(index[k], index[k + 1], index[k + 2]);
  }
  index.set([...squares.values()].sort((a, b) => a.z - b.z || a.x - b.x).flatMap(s => s.corners), start);
}

/** Pieces of `size` triangles: where each begins, where the last one ends, and the lowest and highest x, y and z of each. */
export function cutPieces(position, index, start, count, size) {
  const pieces = Math.ceil(count / 3 / size), from = new Uint32Array(pieces + 1), boxes = new Float32Array(pieces * 6);
  for (let i = 0; i < pieces; i++) {
    from[i] = start + i * size * 3;
    const box = boxes.subarray(i * 6, i * 6 + 6).fill(Infinity, 0, 3).fill(-Infinity, 3), end = Math.min(start + count, from[i] + size * 3);
    for (let k = from[i]; k < end; k++) for (let c = 0; c < 3; c++) {
      const x = position[index[k] * 3 + c];
      if (x < box[c]) box[c] = x;
      if (x > box[c + 3]) box[c + 3] = x;
    }
  }
  from[pieces] = start + count;
  return {from, boxes};
}

/** Whether a box may be in the picture. planes: four numbers each, a normal that points inwards and its distance. */
export function boxInView(planes, boxes, at) {
  for (let i = 0; i < planes.length; i += 4) {
    const x = planes[i], y = planes[i + 1], z = planes[i + 2];
    if (x * boxes[at + (x > 0 ? 3 : 0)] + y * boxes[at + (y > 0 ? 4 : 1)] + z * boxes[at + (z > 0 ? 5 : 2)] + planes[i + 3] < 0) return false;
  }
  return true;
}
/** The same for a ball. */
export function ballInView(planes, x, y, z, radius) {
  for (let i = 0; i < planes.length; i += 4) if (planes[i] * x + planes[i + 1] * y + planes[i + 2] * z + planes[i + 3] < -radius) return false;
  return true;
}

const boxAt = (boxes, at) => ({min: {x: boxes[at], y: boxes[at + 1], z: boxes[at + 2]}, max: {x: boxes[at + 3], y: boxes[at + 4], z: boxes[at + 5]}});
/**
 * The stretches of the index to draw, as [[start, count], …], at most `most`. A gap of up to `spare` triangles that
 * nobody sees is drawn as well, because that costs less than another draw; beyond `most` the smallest gaps go first.
 * reaches({min, max}): whether a box is high enough to be seen at all; without it all are.
 */
export function visibleRuns({from, boxes}, planes, {most, spare, reaches = null}) {
  const runs = [];
  for (let i = 0; i + 1 < from.length; i++) {
    if (!boxInView(planes, boxes, i * 6) || reaches && !reaches(boxAt(boxes, i * 6))) continue;
    const last = runs.at(-1);
    if (last && from[i] - last[1] <= spare * 3) last[1] = from[i + 1];
    else runs.push([from[i], from[i + 1]]);
  }
  while (runs.length > most) {
    let k = 1;
    for (let i = 2; i < runs.length; i++) if (runs[i][0] - runs[i - 1][1] < runs[k][0] - runs[k - 1][1]) k = i;
    runs[k - 1][1] = runs[k][1];
    runs.splice(k, 1);
  }
  return runs.map(([a, b]) => [a, b - a]);
}
