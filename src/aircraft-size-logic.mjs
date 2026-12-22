// SPDX-License-Identifier: GPL-2.0-only
// The A320neo on the ground as lengths and circles. Pure data and maths.
// Source, unless marked: Airbus, A320 Aircraft Characteristics, revision 2026-07: 2-2-0 dimensions, 4-2-0 and 4-3-0 turning.
// Positions are in the runway frame of airport-logic.mjs. An aircraft stands where the middle between its main wheels stands.
const RAD = Math.PI / 180;

export const LENGTH = 37.57, SPAN = 35.8;   // metres, with sharklets
export const WHEELBASE = 12.64, TRACK = 7.59;
export const NOSE_OVERHANG = 5.07;          // nose tip to nose wheel
export const OUTER_WHEEL = 8.95 / 2;        // centre line to the outer edge of the main tyres
export const MAX_TAKEOFF_MASS = 79000;      // kg, EASA A.064 (highest weight variant)
export const MAX_STEERING = 75 * RAD;       // nose wheel; tyre slip leaves 70 to 72 degrees of it
/**
 * Published radii of turns without slip, metres, for the real angle of the nose wheel in degrees:
 * right main wheel, left main wheel, nose wheel (to the outer face of the tyre), sharklet, nose, tailplane tip.
 */
export const TURNING_RADII = Object.freeze([
  [19.5, 32.6, 40.2, 38.2, 53.8, 39.8, 46], [24.4, 24.8, 32.3, 30.9, 46, 33, 39], [29.3, 19.4, 27, 26.2, 40.7, 28.7, 34.4],
  [34.2, 15.5, 23.1, 22.8, 36.8, 25.7, 31.3], [39, 12.5, 20.1, 20.4, 33.8, 23.6, 28.9], [43.8, 10.1, 17.6, 18.5, 31.4, 22.1, 27.1],
  [48.6, 8, 15.6, 17.1, 29.4, 20.9, 25.7], [53.3, 6.3, 13.9, 16, 27.7, 20.1, 24.6], [57.9, 4.8, 12.4, 15.1, 26.2, 19.4, 23.7],
  [62.4, 3.5, 11.1, 14.4, 24.9, 18.9, 22.9], [66.8, 2.4, 9.9, 13.9, 23.7, 18.5, 22.3], [70.2, 1.5, 9, 13.6, 22.9, 18.3, 21.8]
].map(Object.freeze));

// Outline seen from above: [metres ahead of the main wheels, metres to the right]. The nose and the tail end are exact;
// the wing tips and the tailplane follow from the published radii: with the nose wheel at 70.2 degrees the middle of the
// main wheels turns on 4.55 m and the sharklet on 22.9 m, so its outermost point is 4.6 m behind the main wheels.
const NOSE = WHEELBASE + NOSE_OVERHANG, TAIL = NOSE - LENGTH;
const HALF_BODY = 3.95 / 2, HALF_TAILPLANE = 12.45 / 2;
export const OUTLINE = Object.freeze([
  [NOSE, 0], [NOSE - 4, HALF_BODY], [4, HALF_BODY], [-2.6, SPAN / 2], [-4.6, SPAN / 2], [-3, HALF_BODY],
  [-15, HALF_BODY], [-17.5, HALF_TAILPLANE], [-19, HALF_TAILPLANE], [TAIL, 0],
  [-19, -HALF_TAILPLANE], [-17.5, -HALF_TAILPLANE], [-15, -HALF_BODY], [-3, -HALF_BODY], [-4.6, -SPAN / 2], [-2.6, -SPAN / 2],
  [4, -HALF_BODY], [NOSE - 4, -HALF_BODY]
].map(Object.freeze));

/** The point `ahead` metres before and `right` metres beside the main wheels of an aircraft at u, v. */
export const pointOf = ({u, v, heading}, ahead, right = 0) => [
  u + Math.cos(heading) * ahead - Math.sin(heading) * right,
  v + Math.sin(heading) * ahead + Math.cos(heading) * right
];
export const noseWheelOf = pose => pointOf(pose, WHEELBASE);
/** An aircraft whose nose wheel stands at u, v, as the stands are published. */
export function parkedAt({u, v, heading}) {
  return {u: u - Math.cos(heading) * WHEELBASE, v: v - Math.sin(heading) * WHEELBASE, heading};
}
