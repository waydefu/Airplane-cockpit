// SPDX-License-Identifier: GPL-2.0-only
// Brings the lamps beside and in the taxiways, which pavement-logic.mjs places by the chart, into the scene: the airport file
// holds all other lamps. Pure rules; environment.mjs draws them. The pavement itself is still the baked picture.
import {STAND} from "./environment-logic.mjs";
import {layoutPavement, pavementMesh} from "./pavement-logic.mjs";
import {toScene} from "./scene-frame-logic.mjs";

export const BLUE = Object.freeze([25, 76, 255, 255]), GREEN = Object.freeze([20, 255, 107, 255]);
const SIZE = {blue: 1.05, green: .7}, FIXED = 0;

/** The baked lamps, then those of the taxiways: {position, color, info} as in the airport file. */
export function joinLamps(baked, {position, blue} = pavementMesh(layoutPavement()).lamps) {
  const out = {position: [...baked.position], color: [...baked.color], info: [...baked.info]}, spot = [0, 0];
  for (let i = 0; i < position.length / 3; i++) {
    toScene(position[3 * i], position[3 * i + 2], spot);
    out.position.push(spot[0], STAND.groundY + position[3 * i + 1], spot[1]);
    out.color.push(...(i < blue ? BLUE : GREEN));
    out.info.push(i < blue ? SIZE.blue : SIZE.green, FIXED, 0);
  }
  return {position: Float32Array.from(out.position), color: Uint8Array.from(out.color), info: Float32Array.from(out.info)};
}
