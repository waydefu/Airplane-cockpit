// SPDX-License-Identifier: GPL-2.0-only
// What a control feels like under the finger: the patterns of the vibration, in milliseconds on (and off, and on again), and
// how strong the user wants them. A page cannot say how hard a motor pushes, only for how long.
import {controlById} from "./controls.mjs";

/** The choice in the settings. The first one is none. */
export const HAPTIC_LEVELS = Object.freeze([["off", "關"], ["light", "輕"], ["middle", "中"], ["strong", "強"]].map(([id, label]) => Object.freeze({id, label})));
/**
 * push: a button. detent: anything that goes from one place to the next, and choosing a control. refused: two knocks, for what does not
 * move or is held at the moment. A phone in the hand needs some 30 ms to be felt, so no pulse is shorter.
 */
const FEELS = Object.freeze({
  light: {push: 40, detent: 30, refused: [30, 40, 30]},
  middle: {push: 50, detent: 37, refused: [33, 40, 33]},
  strong: {push: 60, detent: 45, refused: [35, 40, 35]}
});
export const HAPTIC_PAUSE = 50; // after each one, else a fast slide blurs into one long one; a new one would also cut the last one short
export const FEEL_OF_KIND = Object.freeze({button: "push", switch: "detent", knob: "detent", dimmer: "detent", encoder: "detent", lever: "detent", handle: "detent"});

/** The pattern of push, detent or refused; null: none. */
export const patternOf = (feel, level) => FEELS[level]?.[feel] ?? null;
export const lengthOf = pattern => Array.isArray(pattern) ? pattern.reduce((sum, ms) => sum + ms) : pattern;
/** What moving this control feels like, or null. A guard in the real aircraft makes no difference: here the button does work. */
export function feelOf(id) {
  const motion = controlById(id)?.motion;
  return !motion ? null : motion.denied ? "refused" : FEEL_OF_KIND[motion.kind];
}
/** What has been stored: a level, or true and false from the time when there was only on and off. */
export const levelFrom = (stored, usual) => stored === false ? HAPTIC_LEVELS[0].id : HAPTIC_LEVELS.some(({id}) => id === stored) ? stored : usual;
