// SPDX-License-Identifier: GPL-2.0-only
// Where the runway frame of airport-logic.mjs lies in the scene that the windows look at. Pure maths.
// The scene keeps its origin where the flight deck stood when it was made; the aircraft gets a pose in it instead.
// Scene and ship have the same axes when unturned: +x aft, +y up, +z left, metres.
import {OUR_STAND, trueBearing} from "./airport-logic.mjs";
import {DEPART} from "./depart-switch-logic.mjs";
import {RAD, STAND} from "./environment-logic.mjs";

/** The runway as the scene lays it out: 92 degrees true, while airport-logic.mjs has 92.22. */
export const TURN = (STAND.trueHeadingDeg - STAND.runwayBearing) * RAD;
const ORIGIN_U = STAND.runwayLength / 2 + STAND.along, ORIGIN_V = STAND.right;
/** x in the ship of the point midway between the main wheels, which is what a motion places; they stand at STAND.groundY. */
export const MAIN_X = 15.34;
const COS = Math.cos(TURN), SIN = Math.sin(TURN);

/**
 * Degrees by which the windows show the parked aircraft too far to the left: 32.2. The scene still looks along
 * STAND.trueHeadingDeg, while the rules have the aircraft on stand 88. Until the pictures are rebuilt around that stand,
 * the instruments of the parked aircraft take this off, so that they say the same as the windows. This is the only place
 * that knows about it: it is 0 where the scene is drawn from the pose of the aircraft, and goes with the new pictures.
 */
export const PARKED_TURN = DEPART ? 0 : trueBearing(OUR_STAND.heading) - STAND.trueHeadingDeg;

/** A point on the ground at u, v, written into out as [x, z] of the scene. */
export function toScene(u, v, out) {
  const a = u - ORIGIN_U, b = v - ORIGIN_V;
  out[0] = -(COS * a + SIN * b);
  out[1] = SIN * a - COS * b;
  return out;
}
/** The turn about +y that lays the ship along a heading of the runway frame, radians. */
export const sceneYaw = heading => TURN - heading;
