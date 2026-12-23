// SPDX-License-Identifier: GPL-2.0-only
// A finger that slides a control of the "系統" sheet: when it counts as sliding, which way means more, and where the
// control goes. Pure rules, no DOM. In the 3D cockpit the same is done by its own modules.
export const START_PX = 6;       // CSS pixels: less is a tap
export const KNOB_PX = 28;       // a finger moves so far for one position of a knob
export const ENCODER_PX = 14;    // and so far for one step of a knob without end
const DETENT = .6;               // part of a step after which the next one is taken

/**
 * Follows one finger from (x, y) on. at: the position now. last: the last position, or null for a knob without end.
 * way: pixels down the screen for one position of a lever or switch, negative if the list goes upwards; without it a
 * knob follows the direction the finger takes first, and right or up means more.
 * move() returns null for as long as it may be a tap, then {at, index}: where the finger holds the control, in parts of a
 * position, and the position that this means.
 */
export function createSlide({x, y, at, last, way}) {
  const pixels = way ? Math.abs(way) : last === null ? ENCODER_PX : KNOB_PX;
  let index = at, axis = way ? {x: 0, y: Math.sign(way)} : null, sliding = false, fromX = x, fromY = y, from = at;
  return {
    move(toX, toY) {
      if (!sliding) {
        const dx = toX - x, dy = toY - y;
        if (Math.hypot(dx, dy) < START_PX) return null;
        sliding = true;
        axis ||= Math.abs(dx) >= Math.abs(dy) ? {x: 1, y: 0} : {x: 0, y: -1};
      }
      let now = from + ((toX - fromX) * axis.x + (toY - fromY) * axis.y) / pixels;
      if (last !== null && (now < 0 || now > last)) {
        now = Math.min(last, Math.max(0, now));
        // A lever waits until the finger is back on it. A knob past its end answers at once when the finger turns back.
        if (!way) { from = now; fromX = toX; fromY = toY; }
      }
      if (Math.abs(now - index) >= DETENT) index = Math.round(now);
      return {at: now, index};
    }
  };
}

/**
 * A horizontal slider on a page that scrolls: the first movement decides. Sideways moves the slider; up or down scrolls
 * the page and leaves the value alone. Returns "wait", "slide" or "scroll".
 */
export const rangeIntent = (dx, dy) => Math.hypot(dx, dy) < START_PX ? "wait" : Math.abs(dx) > Math.abs(dy) ? "slide" : "scroll";
