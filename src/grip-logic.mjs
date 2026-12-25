// SPDX-License-Identifier: GPL-2.0-only
// Controls that are selected first and then turned or slid: which way a finger moves them and how far one step is.
// Pure rules. The field `grip` of a control is one of
//   {positions, position(state), select(state, index)}   fixed positions, made by multiPosition() of controls-kit.mjs
//   {name, keys, value(state), room(state), turn(state, steps)}   a value: what it is called, the steps of the buttons,
//                                                        its text, how many steps are left [down, up], and turning it.
export const KNOB_STEP_PX = 14, POSITION_STEP_PX = 28; // CSS pixels a finger moves for one step
export const DETENT = .6;                              // part of a step after which the next one is taken
const WHEEL_STEP = 60;                                 // pixels of a mouse wheel; one notch is about 100

/** How many steps are left, [down, up]. */
export function roomOf(grip, state) {
  if (!grip.positions) return grip.room(state);
  const at = grip.position(state);
  return [at, grip.positions.length - 1 - at];
}
/** Where the fixed positions of a control are described: in its grip, or in the entry itself if a tap just switches it. */
export const positionsOf = control => control?.grip?.positions ? control.grip : control;
export const withinRoom = (steps, [down, up]) => Math.max(-down, Math.min(up, steps));

/** Moves by some steps, not past the ends. Returns the sentence for the user. */
export function turnGrip(grip, state, steps) {
  const allowed = withinRoom(steps, roomOf(grip, state));
  if (!allowed) return "已經到底";
  return grip.positions ? grip.select(state, grip.position(state) + allowed) : grip.turn(state, allowed);
}

/** Knobs follow the direction the finger took first: to the right or upwards is clockwise and means more. */
const KNOB_RIGHT = Object.freeze({x: 1, y: 0}), KNOB_UP = Object.freeze({x: 0, y: -1});
/**
 * travel: how the part moves on the screen from its first to its last position, {x, y} in CSS pixels, or null for a knob.
 * dx, dy: the first movement of the finger. Returns {x, y, pixels}: the direction of "more" and the length of a step.
 */
export function slideAxis(grip, travel, dx, dy) {
  const length = travel ? Math.hypot(travel.x, travel.y) : 0;
  if (length > 1) return {x: travel.x / length, y: travel.y / length, pixels: Math.max(POSITION_STEP_PX, length / (grip.positions.length - 1))};
  return {...(Math.abs(dx) >= Math.abs(dy) ? KNOB_RIGHT : KNOB_UP), pixels: grip.positions ? POSITION_STEP_PX : KNOB_STEP_PX};
}

/** Follows one finger from (x, y) on. to() returns the steps to take now; `room` is what is left, see roomOf(). */
export function createSlide(axis, x, y) {
  let startX = x, startY = y; // where the finger was when the present step was reached
  return {
    to(atX, atY, room) {
      const way = ((atX - startX) * axis.x + (atY - startY) * axis.y) / axis.pixels;
      const taken = Math.abs(way) < DETENT ? 0 : Math.sign(way) * Math.floor(Math.abs(way) + 1 - DETENT);
      const steps = withinRoom(taken, room);
      // Past an end nothing is saved up: turning back answers at once.
      const spent = steps === taken ? steps : way;
      startX += axis.x * axis.pixels * spent; startY += axis.y * axis.pixels * spent;
      return steps;
    }
  };
}

/** Which position was refused with this sentence, or -1. refusal(id, position): why it cannot be chosen now, or "". */
export const refusedAt = (id, grip, text, refusal) => grip?.positions ? grip.positions.findIndex((_, i) => text !== "" && refusal(id, i) === text) : -1;

/** A mouse wheel turns one step for each notch. Rolling away from the user means more, or up for a lever. */
export function createWheel() {
  let sum = 0;
  return (pixels, axis) => {
    sum = Math.sign(pixels) === Math.sign(sum) ? sum + pixels : pixels;
    if (Math.abs(sum) < WHEEL_STEP) return 0;
    const up = sum < 0;
    sum = 0;
    return up === (axis.y > .3) ? -1 : 1;
  };
}
