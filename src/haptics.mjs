// SPDX-License-Identifier: GPL-2.0-only
// Lets the phone vibrate. One for the whole page: the picture, the panels and the settings share the level and the pause between two.
import {HAPTIC_LEVELS, HAPTIC_PAUSE, feelOf, lengthOf, patternOf} from "./haptics-logic.mjs";

let level = HAPTIC_LEVELS[0].id, next = -Infinity, last = null, waiting = 0; // next: before this moment nothing new begins; last: what was felt; waiting: the timer of a refusal
/** False on every browser of an iPhone, which does not let pages vibrate. */
export const canVibrate = () => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
export function setHapticLevel(id) { level = id; }
/**
 * feel: see patternOf(). What comes too soon after another one is left out, but not a refusal: that is told only once for each press
 * and may come right after the detent of choosing the control. It waits until that is over; two refusals at once are one.
 */
export function vibrate(feel) {
  const pattern = patternOf(feel, level), now = performance.now();
  if (!pattern || !canVibrate() || waiting) return;
  if (now < next) {
    if (feel === "refused" && last !== feel) waiting = setTimeout(() => { waiting = 0; vibrate(feel); }, next - now);
    return;
  }
  last = feel;
  next = now + lengthOf(pattern) + HAPTIC_PAUSE;
  try { navigator.vibrate(pattern); } catch { /* some browsers refuse it */ }
}
/** This control was moved. */
export const vibrateFor = id => vibrate(feelOf(id));
