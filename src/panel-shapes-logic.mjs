// SPDX-License-Identifier: GPL-2.0-only
// How the "系統" sheet draws each kind of control: which shape, where its position names go and where its pointer or lever
// stands. Everything comes from the control's `motion`, so a new control gets the right shape by itself. No DOM here.
export const NAME = 44;      // CSS pixels: smallest height and width of a position name, a touch target
export const DIAL = 60;      // width of a drawn knob
const GRIP = 22;             // half of the part of it that can be touched
const NUDGE = 8;             // how far a word may stand from the middle of its touch area
const DROP = 30;             // from the middle of the knob down to the state text

/** The shape for each motion kind of controls-kit.mjs. */
export const SHAPES = Object.freeze({
  button: "push", knob: "dial", handle: "dial", dimmer: "dimmer", encoder: "encoder", switch: "track", lever: "track"
});
export const shapeOf = control => SHAPES[control.motion.kind];

/** Degrees clockwise as the pilot sees them. Knobs turn about an axis into their panel, a handle about one out of it. */
export const clockwise = (motion, degrees) => (motion.kind === "handle" ? -degrees || 0 : degrees);

const cot = degrees => 1 / Math.tan(degrees * Math.PI / 180);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/**
 * Places the names around a knob. Each gets {column, y, text}: y is the middle of its touch area above (-) or below the
 * middle of the knob, text how far the word itself is moved from there towards its real angle: at most NUDGE, so that a
 * finger beside the word still means it. `above` and `below` are the space the whole needs. Columns: "left", "right"
 * and "over" (a name between them, higher up) for a knob that turns both ways; "top" and "beside" for one that only
 * turns clockwise from straight up.
 */
export function dialPlaces(degrees) {
  const both = Math.min(...degrees) < 0, half = NAME / 2;
  if (both && degrees.length === 3 && degrees[1] === 0) {
    const y = -GRIP - half;
    const side = a => ({column: a < 0 ? "left" : "right", y, text: clamp(-28 * cot(Math.abs(a)) - y, -NUDGE, -2)});
    return {places: degrees.map(a => a ? side(a) : {column: "over", y: y - NAME, text: 4}), above: GRIP + 2 * NAME - 6, below: DROP};
  }
  if (!both && degrees[0] === 0) {
    let last = -Infinity; // names on the right must not overlap
    const places = degrees.map(a => a ? {column: "beside", y: last = Math.max(last + NAME, -44 * cot(a)), text: 0} : {column: "top", y: -GRIP - half, text: 4});
    return {places, above: GRIP + NAME - 6, below: Math.max(DROP, last + half)};
  }
  // Any other knob: a list beside it.
  const middle = (degrees.length - 1) / 2, places = degrees.map((_, i) => ({column: "beside", y: (i - middle) * NAME, text: 0}));
  return {places, above: Math.max(DROP, (middle + .5) * NAME), below: Math.max(DROP, (middle + .5) * NAME)};
}

/** The row of a position of a switch or lever, 0 at the top. The list goes from front to back: overhead, the back is up. */
export const trackRow = (motion, index) => motion.kind === "switch" ? motion.stops.length - 1 - index : index;
