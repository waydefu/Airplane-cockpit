// SPDX-License-Identifier: GPL-2.0-only
// The figures 0 to 9 as they are painted on the ground, for the runway (pavement-logic.mjs) and the stands (painted-lines-logic.mjs).
// Pure geometry. Their size and the exact form are 示意.
//
// Each is a list of [line, closed] in a box from 0 to 1, x to the right and y upwards. The lines are the middles of the strokes.
const RING = 18;
const turn = (from, to, y, high, wide, n = Math.round(Math.abs(to - from) / 360 * RING)) => Array.from({length: n + 1}, (_, i) => {
  const a = (from + (to - from) * i / n) * Math.PI / 180; // degrees to the right of straight up
  return [.5 + wide * Math.sin(a), y + high * Math.cos(a)];
});
const ring = (y, high, wide) => [turn(0, 360, y, high, wide).slice(0, -1), true];

export const FIGURES = Object.freeze({
  0: [ring(.5, .455, .38)],
  1: [[[[.55, 0], [.55, 1]]], [[[.2, .8], [.5, .93]]]],
  2: [[[[.13, .74], [.17, .86], [.3, .94], [.5, .955], [.7, .94], [.83, .86], [.87, .74], [.83, .62], [.7, .5], [.2, .15],
    [.12, .045]]], [[[0, .045], [1, .045]]]],
  3: [[turn(-70, 180, .735, .22, .33)], [turn(0, 250, .28, .235, .38)]],
  4: [[[[.72, 0], [.72, 1]]], [[[.72, .97], [.1, .3]]], [[[.05, .28], [1, .28]]]],
  6: [ring(.31, .265, .38), [[[.12, .31], [.16, .56], [.33, .79], [.68, .97]]]],
  7: [[[[.04, .955], [.96, .955]]], [[[.9, .96], [.62, .52], [.42, 0]]]],
  8: [ring(.735, .22, .33), ring(.28, .235, .38)],
  9: [ring(.69, .265, .38), [[[.88, .69], [.84, .44], [.67, .21], [.32, .03]]]]
});
