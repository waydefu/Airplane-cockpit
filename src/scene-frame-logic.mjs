// SPDX-License-Identifier: GPL-2.0-only
// Where the runway frame of airport-logic.mjs lies in the scene that the windows look at. Pure maths.
// The scene has its origin at the flight deck on stand 88; once the aircraft moves, it gets a pose in it.
// Scene and ship have the same axes when unturned: +x aft, +y up, +z left, metres.
import {RAD, STAND} from "./environment-logic.mjs";

/** From the runway to the nose of the parked aircraft, as the scene was made. */
export const TURN = (STAND.trueHeadingDeg - STAND.runwayBearing) * RAD;
const ORIGIN_U = STAND.runwayLength / 2 + STAND.along, ORIGIN_V = STAND.right;
/** x in the ship of the point midway between the main wheels, which is what a motion places; they stand at STAND.groundY. */
export const MAIN_X = 15.34;
const COS = Math.cos(TURN), SIN = Math.sin(TURN);

/** A point on the ground at u, v, written into out as [x, z] of the scene. */
export function toScene(u, v, out) {
  const a = u - ORIGIN_U, b = v - ORIGIN_V;
  out[0] = -(COS * a + SIN * b);
  out[1] = SIN * a - COS * b;
  return out;
}
/** The other way round: x, z of the scene to [u, v]. */
export function fromScene(x, z, out) {
  out[0] = ORIGIN_U - COS * x + SIN * z;
  out[1] = ORIGIN_V - SIN * x - COS * z;
  return out;
}
/** The turn about +y that lays the ship along a heading of the runway frame, radians. */
export const sceneYaw = heading => TURN - heading;
