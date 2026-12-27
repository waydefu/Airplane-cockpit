// SPDX-License-Identifier: GPL-2.0-only
// Lets the phone vibrate. One for the whole page: the picture, the panels and the settings share the level and the pause between two.
import {HAPTIC_GAP, HAPTIC_LEVELS, feelOf, patternOf} from "./haptics-logic.mjs";

let level = HAPTIC_LEVELS[0].id, last = -Infinity;
/** False on every browser of an iPhone, which does not let pages vibrate. */
export const canVibrate = () => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
export function setHapticLevel(id) { level = id; }
/** feel: see patternOf(). */
export function vibrate(feel) {
  const pattern = patternOf(feel, level), now = performance.now();
  if (!pattern || !canVibrate() || now - last < HAPTIC_GAP) return;
  last = now;
  try { navigator.vibrate(pattern); } catch { /* some browsers refuse it */ }
}
/** This control was moved. */
export const vibrateFor = id => vibrate(feelOf(id));
