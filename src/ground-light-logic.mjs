// SPDX-License-Identifier: GPL-2.0-only
// Where the light of the aircraft's own lamps falls on the ground once it does not stand level on its wheels any more. Pure maths.
//
// pavement.mjs knows how the lamps light the ground around an aircraft that stands on it (示意). Their rays are fixed to the
// aircraft: when it raises its nose, banks or climbs, each of them goes on to another place, farther away and flatter, and
// is as much weaker there. So the shader only has to ask, for a place on the ground, which ray that is.
import {STAND} from "./environment-logic.mjs";

const GROUND = STAND.groundY;
/**
 * The lamps that light the ground ahead, [aft, up] in metres of the ship, midway between left and right: nose and turn-off lights
 * on the nose leg, landing lights under the roots of the wing. Places of the upstream model, as in aircraft-lights.mjs.
 */
export const LAMPS_AT = Object.freeze({nose: Object.freeze([2.76, -2.21]), wing: Object.freeze([14.27, -1.63])});

/**
 * Writes a 3 x 3 matrix, column by column as Matrix3.elements of three.js has it. It takes [x, z, 1], a place on the ground in
 * metres of the scene from the point m[12], m[14] of the aircraft, to [ahead * w, left * w, w]: the ray that arrives there meets
 * the ground this far ahead and to the left of the lamp when the aircraft stands. Of its light 1 / w³ is left. Standing, w is 1;
 * it is 0 or less for what does not lie below the lamp as the aircraft sees it. m: ship to scene, 16 numbers, see pose-logic.mjs.
 */
export function carryLight(m, [x, y], out9) {
  const high = y - GROUND, down = GROUND - m[13], w = (y - m[5] * down) / high;
  // Light on a surface goes with height / distance³. w compares the distances, this the heights of the lamp.
  const by = Math.cbrt(high / (m[1] * x + m[5] * y + m[13] - GROUND));
  out9[0] = -m[0] * by; out9[1] = m[8] * by; out9[2] = -m[4] / high * by;
  out9[3] = -m[2] * by; out9[4] = m[10] * by; out9[5] = -m[6] / high * by;
  out9[6] = (x - m[1] * down) * by; out9[7] = m[9] * down * by; out9[8] = w * by;
  return out9;
}
