// SPDX-License-Identifier: GPL-2.0-only
// Register of the small instrument windows. viewer-screens.mjs draws all of them as one mesh with one sheet of pictures.
//
//   id, on            name in the code; on: false leaves the glass dark, everything else goes on working
//   name              what a tap calls it
//   size [w, h]       pixels on the sheet, in the proportions of the glass
//   places            [{part | painted, corners, lift}]: glass of the model it lies on, as a node of the model (part) or as
//                     a painted area without a node; corners see glass-logic.mjs; lift in metres. Several places: same picture
//   lit(s)            has power
//   fields            [[name, read(s)]]: all that paint() may use; it is painted again when one of them changes
//   paint(pen, m)     draws in pixels of `size`
//   tell(s)           what a tap says after the name
//   unbuilt           true: says 未實作 instead of showing anything
import {COLORS, createPen, readFields} from "./displays-pen-logic.mjs";
import {packCells} from "./glass-logic.mjs";
import {ISIS} from "./screen-isis-logic.mjs";
import {CLOCK} from "./screen-clock-logic.mjs";
import {BATTERY_WINDOWS} from "./screen-battery-logic.mjs";
import {UNBUILT_SCREENS} from "./screen-unbuilt-logic.mjs";

export const ALL_SCREENS = Object.freeze([ISIS, CLOCK, ...BATTERY_WINDOWS, ...UNBUILT_SCREENS]);
export const SCREENS = Object.freeze(ALL_SCREENS.filter(row => row.on));
/** Pixels of the sheet. With mipmaps 1.4 MB. */
export const SHEET = Object.freeze([512, 512]);
export const LIFT = .001;

/** Copies what the window depends on into `seen`; true if anything differs from before. Allocates nothing. */
export function screenChanged(row, s, seen) {
  const lit = row.lit(s);
  let changed = seen[0] !== lit;
  seen[0] = lit;
  if (lit) row.fields.forEach(([, read], i) => { const v = read(s); if (seen[i + 1] !== v) { seen[i + 1] = v; changed = true; } });
  return changed;
}
/** Paints one window into its cell {x, y, w, h}. trace: see createPen(). */
export function paintScreen(c, row, s, {x, y, w, h}, trace) {
  c.save();
  c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip();
  c.fillStyle = row.back || COLORS.off; c.fillRect(0, 0, w, h);
  c.lineJoin = "round"; c.lineCap = "butt";
  if (row.lit(s)) row.paint(createPen(c, trace), readFields(row.fields, s));
  c.restore();
}
export const screenText = (row, s) => row.name + "：" + (row.lit(s) ? row.tell(s) : "沒有電力" + (row.unbuilt ? "；" + row.tell(s) : ""));

const DEEPEST = 32; // more than any picture nests
/** Back to dark glass after a picture broke off in the middle: undoes the shifts and clips it has left behind, too. */
export function darken(c, {x, y, w, h}) {
  for (let i = 0; i < DEEPEST; i++) c.restore(); // does nothing once all are undone
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = COLORS.off; c.fillRect(x, y, w, h);
}
/** All windows on one sheet of pictures. One that fails goes dark, is reported once as onBroken(id, error) and left alone; the others go on. */
export function createWindows(rows, sheet, onBroken) {
  const cells = packCells(rows, ...sheet), seen = new Map(rows.map(row => [row, []])), broken = new Set();
  const fail = (row, error) => { broken.add(row); onBroken(row.id, error); };
  function paint(c, row, s) {
    if (broken.has(row)) return false;
    try {
      if (!screenChanged(row, s, seen.get(row))) return false;
      paintScreen(c, row, s, cells.get(row.id));
    } catch (error) { fail(row, error); darken(c, cells.get(row.id)); }
    return true;
  }
  return {
    cells,
    /** Paints what differs from the last call; true if anything did. */
    update(c, s) { let some = false; for (const row of rows) if (paint(c, row, s)) some = true; return some; },
    /** What a tap says. Never throws. */
    text(row, s) {
      if (!broken.has(row)) try { return screenText(row, s); } catch (error) { onBroken(row.id, error); }
      return row.name + "：無法顯示，原因列在「設定」的診斷";
    }
  };
}
