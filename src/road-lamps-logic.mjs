// SPDX-License-Identifier: GPL-2.0-only
// The lamps of cars: on National Freeway 1 beside the airport and on the vehicles of the service roads. Pure rules, no three, no DOM.
// How many drive there, how fast and in which lane is 示意. The way of the motorway comes from the lamps in its middle, which are in the file of the airport.
import {VEHICLES} from "./traffic-logic.mjs";

/** Lamps of the motorway in the file: their size and how high they hang above the road, see motorwayLamps() in scripts/surroundings-mesh.mjs. */
const MOTORWAY_LAMP = Object.freeze({size: 1.5, kind: 0, green: 204, above: 12});
/** Every third lamp is a corner of the way: few enough for a list in the shader. */
export const CORNER_EVERY = 3;
/** Metres beside the middle, whoever drives east keeps to the south, on the right; and metres a second, as in evening traffic. */
export const LANES = Object.freeze([[4.2, 23], [7.8, 21], [11.2, 18]].map(Object.freeze));
const BETWEEN = 95;
/** Of the lamps above the road, so high that the parapet hides nobody: 示意. */
const HEIGHT = 1.5;

/** Corners of the motorway, [x, y, z] of the scene one after another, at the height where car lamps are. */
export function motorwayWay({position, color, info}) {
  const out = [];
  for (let i = 0, n = 0; i < info.length / 3; i++) {
    if (Math.abs(info[3 * i] - MOTORWAY_LAMP.size) > .01 || info[3 * i + 1] !== MOTORWAY_LAMP.kind || color[4 * i + 1] !== MOTORWAY_LAMP.green) continue;
    if (n++ % CORNER_EVERY === 0) out.push(position[3 * i], position[3 * i + 1] - MOTORWAY_LAMP.above + HEIGHT, position[3 * i + 2]);
  }
  return out;
}
/**
 * One point for each car and four for each vehicle of the airport.
 * car: [metres along the way, metres to the right of the middle, metres a second], or [metres ahead, metres to the right, -1 - number of the vehicle].
 * look: [strength, 1 ahead or -1 astern or 0 both].
 */
export function roadLamps(length, random) {
  const car = [], look = [];
  for (const way of [1, -1]) for (const [lane, speed] of LANES) for (let s = 0; s < length - BETWEEN / 2; s += BETWEEN) {
    car.push(s + (random() - .5) * BETWEEN * .7, lane * way, speed * way); look.push(.7 + .6 * random(), 0);
  }
  VEHICLES.forEach(({front, back, half}, i) => {
    for (const side of [-.75, .75]) { car.push(front + .1, side * half, -1 - i, back - .1, side * half, -1 - i); look.push(1, 1, 1, -1); }
  });
  return {car, look};
}

const MOST = .1; // seconds: what a car drives between two pictures, however long the first one stood
/** The clock of the cars after a picture at `now`, the one before at `last`: they go on where they were seen, without a jump. */
export const roadTime = (clock, last, now) => (clock + Math.min(MOST, Math.max(0, now - last))) % 4096;
