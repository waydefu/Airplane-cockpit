// SPDX-License-Identifier: GPL-2.0-only
// Where the control of the present step lies on the screen, and how far the picture has to be shifted so that nothing of
// the interface covers it. Pure rules, without three.js. A pose is the array of views.mjs; distances are CSS pixels.
import {LOOK_LIMITS, radiansPerPixel, readDirection} from "./look-logic.mjs";

const AROUND = 9;       // between the control and the ring around it
const LEAST = 46;       // and the least size of that ring: a touch target
const CLEAR = 14;       // between the ring and the interface
const CROWDED = 44;     // with the next control closer than this, nobody sees or hits the one that is meant
const ROOMY = 56;       // the distance after coming closer

/** The corner points of a box, turned about an axis {pivot, direction} by some degrees (right-hand rule). */
export function cornersOf({min, max}, axis, degrees = 0) {
  const a = degrees * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
  return Array.from({length: 8}, (_, i) => min.map((v, k) => i >> k & 1 ? max[k] : v)).map(p => {
    if (!degrees || !axis) return p;
    const v = p.map((x, k) => x - axis.pivot[k]), u = axis.direction.map(x => x / Math.hypot(...axis.direction)), dot = v.reduce((sum, x, k) => sum + x * u[k], 0);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    return v.map((x, k) => x * cos + cross[k] * sin + u[k] * dot * (1 - cos) + axis.pivot[k]);
  });
}
/**
 * The ring around some points as this pose shows them, before the picture is shifted. null: they are behind the eye.
 * gap: the distance to the next control, which the ring leaves alone.
 */
export function ringAround(pose, points, {width, height}, gap = Infinity) {
  const {yaw, pitch} = readDirection(pose), scale = 1 / radiansPerPixel(pose[6], height);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const p of points) {
    const x = p[0] - pose[0], y = p[1] - pose[1], z = p[2] - pose[2], level = x * Math.cos(yaw) + z * Math.sin(yaw);
    const depth = level * Math.cos(pitch) + y * Math.sin(pitch);
    if (depth <= .01) return null;
    const sx = width / 2 + (z * Math.cos(yaw) - x * Math.sin(yaw)) / depth * scale, sy = height / 2 - (y * Math.cos(pitch) - level * Math.sin(pitch)) / depth * scale;
    left = Math.min(left, sx); right = Math.max(right, sx); top = Math.min(top, sy); bottom = Math.max(bottom, sy);
  }
  const wide = size => Math.min(Math.max(LEAST, size + 2 * AROUND), Math.max(size + 4, gap + 4));
  return {x: (left + right) / 2, y: (top + bottom) / 2, width: wide(right - left), height: wide(bottom - top)};
}
/** Distance from one ring to the nearest of the others, middle to middle. */
export const gapBetween = (ring, others) => Math.min(...others.map(o => o ? Math.hypot(o.x - ring.x, o.y - ring.y) : Infinity));
export const isRoomy = gap => gap >= CROWDED;
/**
 * The view {p, t, f} that shows a control in the middle and upright: the eye of its usual view, moved sideways until it is
 * straight before `middle`. Seen from the side, a panel overhead would stand askew. It looks closer if the control could not
 * be told from its neighbours or hit otherwise. gapIn(view): the distance to the next control as that view shows it.
 */
export function squareView({p, f}, middle, gapIn) {
  const square = {p: [p[0], p[1], middle[2]], t: middle, f}, gap = gapIn(square);
  if (isRoomy(gap)) return square;
  const half = f * Math.PI / 360, zoom = Math.max(1, ROOMY / gap);
  return {...square, f: Math.max(LOOK_LIMITS.fovMin, Math.atan(Math.tan(half) / zoom) * 360 / Math.PI)};
}

/** One direction of clearShift(): the shift nearest to the usual one at which the ring lies between low and high. */
function along(middle, size, low, high, usual) {
  const from = low + CLEAR + size / 2, to = high - CLEAR - size / 2;
  return from > to ? middle - (low + high) / 2 : middle - Math.min(to, Math.max(from, middle - usual));
}
/** How many pixels the picture moves left and up, {x, y}. free: {left, top, right, bottom} of what nothing covers. */
export const clearShift = (ring, free, usual) => ({
  x: along(ring.x, ring.width, free.left, free.right, usual.x), y: along(ring.y, ring.height, free.top, free.bottom, usual.y)
});
/** Is a ring clear of the interface with the picture shifted like this? */
export const isClear = ({x, y, width, height}, shift, {left, top, right, bottom}) =>
  x - shift.x - width / 2 >= left && x - shift.x + width / 2 <= right && y - shift.y - height / 2 >= top && y - shift.y + height / 2 <= bottom;
