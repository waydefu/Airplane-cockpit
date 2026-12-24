// SPDX-License-Identifier: GPL-2.0-only
// The direct sun on the flight deck while the aircraft turns. Its map of light and shadow is too dear for every picture, and
// redrawn only now and then its patches would jump. So while the aircraft turns there are two maps, the last and the one before,
// and the light goes over from one to the other until the next is made: see materials.mjs. A turn that begins and ends all the
// time, as when the aircraft climbs and holds its speed with the pitch, counts as one. Pure rules. Times are 示意.

const TURNING = .3 * Math.PI / 180, CALM = .15 * Math.PI / 180; // rad per second on the screen: it turns above, and may have ended below
const REST_SECONDS = 2;
export const STILL_GAP_MS = 150, TURNING_GAP_MS = 250; // between two redraws of the map

export function createSunTurn() {
  let turning = false, calm = 0; // seconds since it turned faster than CALM
  return {
    /** Milliseconds in which the light goes over to a new map; 0: at once. */
    get blend() {return turning ? TURNING_GAP_MS : 0;},
    /** For every picture. rate: of the turn on the screen, rad per second without a sign. */
    step(seconds, rate) {
      calm = rate > CALM ? 0 : calm + seconds;
      turning = rate > TURNING || turning && calm < REST_SECONDS;
    },
    /** After a jump nothing is seen on its way. */
    reset() {turning = false; calm = 0;},
    /**
     * Milliseconds that must have gone by since the last redraw; never in a picture that has sent a display to the graphics
     * processor already.
     */
    gap(uploaded) {return uploaded && turning ? Infinity : turning ? TURNING_GAP_MS : STILL_GAP_MS;}
  };
}
