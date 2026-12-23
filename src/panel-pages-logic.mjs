// SPDX-License-Identifier: GPL-2.0-only
// Splits a tab of the "系統" sheet into leaves that fit on a phone without scrolling. Pure rules, no DOM.
import {NAME, shapeOf} from "./panel-shapes-logic.mjs";

const GAP = 8;
/** From so many positions on, a lever has its name beside it instead of above. */
export const TALL = 5;
/** What fits below the tabs at 360×740 and 740×360 CSS pixels, without the margin of the plate. */
export const LEAF_HEIGHT = 224;
const HEIGHTS = {push: () => 92, dial: () => 176, dimmer: () => 158, encoder: () => 196,
  track: ({positions: {length}}) => length * NAME + (length < TALL ? 40 : 0)};
export const heightOf = control => HEIGHTS[shapeOf(control)](control);

/** Rows of controls: by `place`, or as many side by side as fit. */
export function rowsOf(controls) {
  if (controls[0].place) return [...new Set(controls.map(c => c.place[0]))].map(row => controls.filter(c => c.place[0] === row));
  const wide = controls.length > 8 ? 5 : 4;
  return Array.from({length: Math.ceil(controls.length / wide)}, (_, i) => controls.slice(i * wide, (i + 1) * wide));
}
/** The leaves of a tab, each a list of rows that stay together. */
export function leavesOf(controls) {
  const leaves = [];
  let left = 0;
  for (const row of rowsOf(controls)) {
    const height = Math.max(...row.map(heightOf));
    if (!leaves.length || left < height + GAP) { leaves.push([]); left = LEAF_HEIGHT + GAP; }
    leaves.at(-1).push(row);
    left -= height + GAP;
  }
  return leaves;
}
