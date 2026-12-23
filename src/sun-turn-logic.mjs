// SPDX-License-Identifier: GPL-2.0-only
// The direct sun on the flight deck while the aircraft turns. Its map of light and shadow is too dear for every picture, and
// redrawn only now and then its patches would jump. So the direct sun fades while the aircraft turns, the map follows at a
// slower pace, and the sun comes back when the turn is over. A turn that begins and ends all the time, as when the aircraft climbs
// and holds its speed with the pitch, must not make it pulse: so there are two limits, and it waits before it comes back. Pure rules. Times and shares are 示意.

const TURNING = .3 * Math.PI / 180, CALM = .15 * Math.PI / 180; // rad per second on the screen: fades above, may come back below
const REST_SECONDS = 2;
const FAINT = .4, FADE_SECONDS = .7;
export const STILL_GAP_MS = 150, TURNING_GAP_MS = 250; // between two redraws of the map

export function createSunTurn() {
  let share = 1, turning = false, calm = 0; // seconds since it turned faster than CALM
  return {
    /** Of the direct sun, FAINT to 1. */
    get share() {return share;},
    /** For every picture. rate: of the turn on the screen, rad per second without a sign. True if the share has changed. */
    step(seconds, rate) {
      const before = share, by = (1 - FAINT) / FADE_SECONDS * seconds;
      calm = rate > CALM ? 0 : calm + seconds;
      turning = rate > TURNING || turning && calm < REST_SECONDS;
      share = turning ? Math.max(FAINT, share - by) : Math.min(1, share + by);
      return share !== before;
    },
    /** After a jump nothing is seen on its way. */
    reset() {share = 1; turning = false; calm = 0;},
    /**
     * Milliseconds that must have gone by since the last redraw; never in a picture that has sent a display to the graphics
     * processor already.
     */
    gap(uploaded) {return uploaded && share < 1 ? Infinity : share < 1 ? TURNING_GAP_MS : STILL_GAP_MS;}
  };
}
