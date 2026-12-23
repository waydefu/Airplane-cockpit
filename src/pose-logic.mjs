// SPDX-License-Identifier: GPL-2.0-only
// The pose of the aircraft and what follows from it for pictures: matrix, quaternion, points seen from the ship, and the
// frame that the outside camera follows. Pure maths; nothing here allocates once `out` exists.
// A pose = {u, v, height, heading, pitch, roll} in the runway frame, as in state.motion: heading clockwise, pitch nose
// up, roll right wing down, radians. It turns about the point midway between the main wheels.
import {STAND} from "./environment-logic.mjs";
import {approach} from "./rates-logic.mjs";
import {MAIN_X, sceneYaw, toScene} from "./scene-frame-logic.mjs";

const TURN_AROUND = 2 * Math.PI;
const SMOOTHING = .5; // s, time constant of the follow heading: nearly there after 1.5 s
const matrix = new Float64Array(16), ground = [0, 0];

/** The shorter way round from one heading to another, so that a full turn more or less never shows. */
const turnFrom = (from, to) => to - from - TURN_AROUND * Math.round((to - from) / TURN_AROUND);

export function poseOf(motion, out = {}) {
  out.u = motion.u; out.v = motion.v; out.height = motion.height;
  out.heading = motion.heading; out.pitch = motion.pitch; out.roll = motion.roll;
  return out;
}
/** The pose `share` (0 to 1) of the way from one step to the next. `out` may be one of the two. */
export function poseBetween(before, now, share, out = {}) {
  out.u = before.u + (now.u - before.u) * share;
  out.v = before.v + (now.v - before.v) * share;
  out.height = before.height + (now.height - before.height) * share;
  out.heading = before.heading + turnFrom(before.heading, now.heading) * share;
  out.pitch = before.pitch + (now.pitch - before.pitch) * share;
  out.roll = before.roll + (now.roll - before.roll) * share;
  return out;
}

/** Ship to scene, 16 numbers column by column as Matrix4.elements of three.js has them. */
export function poseMatrix(pose, out16) {
  const yaw = sceneYaw(pose.heading), ct = Math.cos(yaw), st = Math.sin(yaw);
  const cp = Math.cos(-pose.pitch), sp = Math.sin(-pose.pitch), cr = Math.cos(-pose.roll), sr = Math.sin(-pose.roll);
  out16[0] = ct * cp; out16[1] = sp; out16[2] = -st * cp; out16[3] = 0;
  out16[4] = st * sr - ct * sp * cr; out16[5] = cp * cr; out16[6] = st * sp * cr + ct * sr; out16[7] = 0;
  out16[8] = ct * sp * sr + st * cr; out16[9] = -cp * sr; out16[10] = ct * cr - st * sp * sr; out16[11] = 0;
  toScene(pose.u, pose.v, ground);
  // The point of the ship under [MAIN_X, groundY, 0] comes to lie over u, v at the height of the wheels.
  const x = -MAIN_X, y = -STAND.groundY;
  out16[12] = ground[0] + out16[0] * x + out16[4] * y;
  out16[13] = STAND.groundY + pose.height + out16[1] * x + out16[5] * y;
  out16[14] = ground[1] + out16[2] * x + out16[6] * y;
  out16[15] = 1;
  return out16;
}
/** The turn of the same matrix as [x, y, z, w]. */
export function poseQuaternion(pose, out4) {
  const x = -pose.roll / 2, y = sceneYaw(pose.heading) / 2, z = -pose.pitch / 2;
  const c1 = Math.cos(x), c2 = Math.cos(y), c3 = Math.cos(z), s1 = Math.sin(x), s2 = Math.sin(y), s3 = Math.sin(z);
  out4[0] = s1 * c2 * c3 + c1 * s2 * s3;
  out4[1] = c1 * s2 * c3 + s1 * c2 * s3;
  out4[2] = c1 * c2 * s3 - s1 * s2 * c3;
  out4[3] = c1 * c2 * c3 - s1 * s2 * s3;
  return out4;
}

function turnBack(x, y, z, out3) {
  out3[0] = matrix[0] * x + matrix[1] * y + matrix[2] * z;
  out3[1] = matrix[4] * x + matrix[5] * y + matrix[6] * z;
  out3[2] = matrix[8] * x + matrix[9] * y + matrix[10] * z;
  return out3;
}
/** A point of the scene as the ship sees it. `out3` may be `p`. */
export function intoShip(pose, p, out3) {
  poseMatrix(pose, matrix);
  return turnBack(p[0] - matrix[12], p[1] - matrix[13], p[2] - matrix[14], out3);
}
/** A direction of the scene (the sun, say) in the ship frame. `out3` may be `d`. */
export function directionIntoShip(pose, d, out3) {
  poseMatrix(pose, matrix);
  return turnBack(d[0], d[1], d[2], out3);
}

/**
 * The level frame behind the outside camera: place and height of the aircraft, its heading smoothed, no pitch, no roll.
 * `old` is the frame of the picture before (may be `out`), null after a jump; `seconds` of real time since then;
 * `still`: the user asked for less motion, so the heading is taken as it is.
 */
export function followFrame(old, pose, seconds, still, out = {}) {
  let heading = pose.heading;
  if (old && !still) heading = approach(old.heading, old.heading + turnFrom(old.heading, pose.heading), seconds, SMOOTHING, 1e-5);
  out.u = pose.u; out.v = pose.v; out.height = pose.height; out.heading = heading;
  out.pitch = out.roll = 0;
  return out;
}
