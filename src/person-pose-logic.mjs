// SPDX-License-Identifier: GPL-2.0-only
// The body poses of everybody on the apron, crew and passengers: their names and numbers, and how a body walks, climbs and changes from
// one pose into another. scripts/ground/poses.mjs draws them. Pure rules, no three.js.
//
// What a body does is written into out: a, b (numbers of poses) and mix (0-1 from a to b). arms: the number of a pose whose arms are worn
// over that, or -1.
import {travelled} from "./ground-path-logic.mjs";

/** Poses of one cycle of two steps, and the metres it covers for somebody of 1.74 m. */
export const WALK_POSES = 12, WALK_STRIDE = 1.26;
/** The steps of the passenger stairs; climbing takes two of them in one cycle. */
export const STEP_RISE = .18, STEP_RUN = .3;
/** Steps ahead of the body where the foot comes down; the first pose of the cycle is that moment. */
export const CLIMB_AHEAD = 1.12;
const cycle = name => Array.from({length: WALK_POSES}, (_, i) => name + i);
/** In the order of the rows of the pose table. */
export const POSES = Object.freeze([
  "stand", "shift", "talk", ...cycle("walk"), ...cycle("climb"), "sit", "grab", "carry", "place", "operate",
  "circle0", "circle1", "circle2", "circle3", "across0", "across1", "across2", "across3", "thumb", "reach", "look", "hold",
  "kneel", "push", "guide0", "guide1", "note", "phone", "usher", "pull", "case"
]);
/** Numbers of the poses by name. */
export const P = Object.freeze(Object.fromEntries(POSES.map((name, i) => [name, i])));

export function hold(out, pose) {
  out.a = out.b = pose;
  out.mix = 0;
}
export function between(out, a, b, mix) {
  out.a = a;
  out.b = b;
  out.mix = mix;
}
function step(out, first, cycles) {
  const at = ((cycles % 1) + 1) % 1 * WALK_POSES, i = Math.floor(at);
  between(out, first + i % WALK_POSES, first + (i + 1) % WALK_POSES, at - i);
}
/** The body of somebody of this height who has walked `distance` metres. */
export const walkPose = (out, distance, height) => step(out, P.walk0, distance / (WALK_STRIDE * height));
/** The body of somebody who stands so many steps up; at a whole number he is above the middle of a step. */
export const climbPose = (out, steps) => step(out, P.climb0, (steps + CLIMB_AHEAD - 1) / 2);
/** Sets out or comes to rest: `share` 0-1 of the step is left, the rest of the body already stands in `pose`. */
export function easeInto(out, pose, share) {
  if (share >= 1) return;
  between(out, out.mix < .5 ? out.a : out.b, pose, 1 - travelled(share));
}
