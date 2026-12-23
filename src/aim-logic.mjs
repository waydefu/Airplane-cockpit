// SPDX-License-Identifier: GPL-2.0-only
// Where the controls are on the screen, and how to turn the head so that one of them lands on a chosen spot.
// Pure rules, without three.js. A pose is the array of views.mjs. Screen positions are CSS pixels from the upper left
// corner of the picture, `size` is {width, height} of it.
import {axisFor, rotationInto} from "./feedback-logic.mjs";
import {LOOK_LIMITS, aimPose, radiansPerPixel, readDirection} from "./look-logic.mjs";
import {CONTROLS} from "./controls.mjs";

// A finger misses its target by about 8 px. With neighbours closer than this it would often press the wrong one.
export const CROWDED_PX = 32;
const ROOMY_PX = 56;          // the distance after coming closer
const LEAST_CLOSER = 1.3;     // coming closer by less than this is not worth a tap
const RING_MARGIN = 12, RING_LEAST = 36; // the ring around the selected control: this much wider than the part, and its least width
const EDGE = 8;               // the ring of a control that was hidden ends up this far from the interface and the edges
const DEG = Math.PI / 180;

/** Writes the screen position {x, y} of a point and its distance {depth} into `out`; depth <= 0 is behind the eye. */
export function project(pose, point, {width, height}, out = {}) {
  const x = point[0] - pose[0], y = point[1] - pose[1], z = point[2] - pose[2], {yaw, pitch} = readDirection(pose);
  const level = x * Math.cos(yaw) + z * Math.sin(yaw), scale = 1 / radiansPerPixel(pose[6], height);
  const right = z * Math.cos(yaw) - x * Math.sin(yaw);
  const up = y * Math.cos(pitch) - level * Math.sin(pitch);
  out.depth = level * Math.cos(pitch) + y * Math.sin(pitch);
  out.x = width / 2 + right / out.depth * scale - pose[7];
  out.y = height / 2 - up / out.depth * scale - pose[8];
  return out;
}

/** Turns the pose until a point lies at (x, y) of the picture, as seen with the field of view of the pose. */
export function aimAt(pose, point, x, y, {width, height}) {
  const scale = radiansPerPixel(pose[6], height);
  return aimPose(pose, point[0] - pose[0], point[1] - pose[1], point[2] - pose[2], (x - width / 2 + pose[7]) * scale, -(y - height / 2 + pose[8]) * scale);
}

const SLIDING = new Set(["switch", "lever"]); // motion.kind of what is moved along; everything else is turned
/** Moves along its own way on the screen from one position to the next. */
export const slides = ({grip, motion}) => SLIDING.has(motion.kind) && !!grip?.positions;
const matrix = new Float32Array(9);
function turned(point, axis, degrees) {
  const [x, y, z] = point.map((v, i) => v - axis.pivot[i]), m = rotationInto(matrix, axis.direction, degrees);
  return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z].map((v, i) => v + axis.pivot[i]);
}
/** The angle of a control with fixed positions at its first and last one. */
const endAngles = ({motion: {stops}}) => [stops[0], stops.at(-1)];

/** Knows where every control is. meta: cockpit.opt.json with `parts` and `axes`, in the aircraft's own frame. */
export function createPlaces(meta) {
  const parts = new Map(meta.parts.map(p => [p.name, p])), places = new Map();
  for (const control of CONTROLS) {
    const part = parts.get(control.id);
    if (!part) continue;
    const corners = Array.from({length: 8}, (_, i) => part.min.map((v, k) => i >> k & 1 ? part.max[k] : v));
    places.set(control.id, {control, corners, centre: part.min.map((v, i) => (v + part.max[i]) / 2), axis: control.motion.angle ? axisFor(control.id, meta) : null});
  }
  const angleOf = ({control}, state) => control.motion.angle(state);
  const corner = {}, own = {}, near = {};
  const inTurn = (place, point, state) => place.axis ? turned(point, place.axis, angleOf(place, state)) : point;
  return {
    /** Everything a finger can operate. */
    operable: [...places.values()].filter(p => !p.control.unavailable).map(p => p.control.id),
    /** The middle of a control as it stands now. */
    centre(id, state) { const place = places.get(id); return inTurn(place, place.centre, state); },
    /** The ring around a control on the screen, {x, y, radius}, and how wide the control itself is, {part}. */
    ring(id, state, pose, size, out = {}) {
      const place = places.get(id);
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      for (const point of place.corners) {
        project(pose, inTurn(place, point, state), size, corner);
        left = Math.min(left, corner.x); right = Math.max(right, corner.x); top = Math.min(top, corner.y); bottom = Math.max(bottom, corner.y);
      }
      project(pose, this.centre(id, state), size, out);
      out.part = Math.max(right - left, bottom - top);
      out.radius = Math.max(RING_LEAST, out.part + RING_MARGIN) / 2;
      return out;
    },
    /** Distance on the screen to the nearest other control that works. */
    spacing(id, state, pose, size) {
      let least = Infinity;
      project(pose, this.centre(id, state), size, own);
      for (const {control} of places.values()) {
        if (control.id === id || control.unavailable) continue;
        project(pose, this.centre(control.id, state), size, near);
        if (near.depth > 0) least = Math.min(least, Math.hypot(near.x - own.x, near.y - own.y));
      }
      return least;
    },
    /**
     * The pose from which the control can be pressed without hitting a neighbour, with the control under the finger at
     * (x, y); null if it can be pressed right away, or if coming closer would not help.
     */
    closer(id, state, pose, size, x, y) {
      const spacing = this.spacing(id, state, pose, size);
      if (spacing >= CROWDED_PX) return null;
      const now = Math.tan(pose[6] * DEG / 2), fov = Math.max(LOOK_LIMITS.fovMin, 2 * Math.atan(now * spacing / ROOMY_PX) / DEG);
      if (now / Math.tan(fov * DEG / 2) < LEAST_CLOSER) return null;
      const out = Float64Array.from(pose);
      out[6] = fov;
      return aimAt(out, this.centre(id, state), x, y, size);
    },
    /** How a lever or switch moves on the screen from its first to its last position; null for what is turned. */
    travel(id, state, pose, size) {
      const place = places.get(id), {control, axis, corners} = place;
      if (!axis || !slides(control)) return null;
      // Its tip is the corner farthest from the axis.
      const reach = p => Math.hypot(...p.map((v, i) => v - axis.pivot[i])), tip = corners.reduce((a, b) => reach(b) > reach(a) ? b : a);
      const [from, to] = endAngles(control).map(angle => project(pose, turned(tip, axis, angle), size));
      return {x: to.x - from.x, y: to.y - from.y};
    },
    /**
     * The pose in which the control and the way it can be moved lie in the picture, and not behind `covers`: a box {left,
     * top, right, bottom}, several of them, or null. free: the part of the picture that may be used, a box as well. Returns
     * null if that is so already. The picture then stands still while the control moves.
     */
    clear(id, state, covers, pose, size, free = freePart(pose, size)) {
      const place = places.get(id), {control, axis, centre} = place, here = this.centre(id, state), boxes = [covers].flat().filter(Boolean);
      const {x, y, depth} = project(pose, here, size), isSeen = depth > 0 && x >= free.left && y >= free.top && x <= free.right && y <= free.bottom;
      // What is out of sight comes to the middle first. Far aside or behind the eye its size on the screen means nothing.
      const start = isSeen ? null : aimAt(Float64Array.from(pose), here, (free.left + free.right) / 2, (free.top + free.bottom) / 2, size);
      const {radius} = this.ring(id, state, start || pose, size);
      const points = [...axis && slides(control) ? endAngles(control).map(angle => turned(centre, axis, angle)) : [], here];
      const stops = points.flatMap(point => (boxes.length ? boxes : [null]).map(box => ({point, box})));
      return stops.reduce((out, {point, box}) => clearOf(box, {...project(out || pose, point, size), radius}, point, out || pose, size, free) || out, start);
    }
  };
}

/** The part of the picture beside the dock or an open panel, if the picture is centred in it. */
const freePart = (pose, {width, height}) => ({left: 0, top: 0, right: width - 2 * pose[7], bottom: height - 2 * pose[8]});
/** The place nearest to v that keeps the gap from both ends; the middle if there is no such place. */
const within = (v, gap, start, end) => end - start < 2 * gap ? (start + end) / 2 : Math.min(end - gap, Math.max(start + gap, v));

/**
 * Turns the pose, without zooming, until the ring lies in the free part of the picture and is clear of a box {left, top,
 * right, bottom} or null: upwards or to the left, whichever is shorter. Returns null if that is so already.
 */
export function clearOf(box, ring, point, pose, size, free = freePart(pose, size)) {
  const gap = ring.radius + EDGE;
  let x = within(ring.x, gap, free.left, free.right), y = within(ring.y, gap, free.top, free.bottom);
  if (box && x + gap > box.left + .01 && x - gap < box.right && y + gap > box.top + .01 && y - gap < box.bottom) { // .01: rounding
    const above = Math.max(free.top + gap, box.top - gap), aside = Math.max(free.left + gap, box.left - gap);
    // A part wider than the space that is left still gets the larger share of it.
    if (above + gap > box.top || aside + gap <= box.left && y - above > x - aside) x = aside; else y = above;
  }
  return Math.hypot(x - ring.x, y - ring.y) < .01 ? null : aimAt(Float64Array.from(pose), point, x, y, size);
}
