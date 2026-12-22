// SPDX-License-Identifier: GPL-2.0-only
// Register of the tablet's pages, and the picture as a whole: what it shows, whether that has changed, painting, touching.
// To add a page: a module with {id, on, title, parts: [names], note, rows(s, part)} and one entry here. on: false takes a
// page away. At most ROWS rows fit on a part; see tablet-kit-logic.mjs for the fields of a row.
import {createPen} from "./displays-pen-logic.mjs";
import {CHECKLIST_PAGE} from "./tablet-checklist-logic.mjs";
import {GROUND_PAGE} from "./tablet-ground-logic.mjs";
import {ABOUT_PAGE} from "./tablet-about-logic.mjs";
import {TABLET, paintAsleep, paintTablet, touchAt} from "./tablet-kit-logic.mjs";

export {TABLET} from "./tablet-kit-logic.mjs";
export const ALL_PAGES = Object.freeze([CHECKLIST_PAGE, GROUND_PAGE, ABOUT_PAGE]);
export const PAGES = Object.freeze(ALL_PAGES.filter(page => page.on));

/** The glass of both tablets in the model, seen from the seat beside them; corners see glass-logic.mjs. */
export const TABLETS = Object.freeze([
  {part: "EFB_cpt", corners: [[.0232, .4026, 1.007], [-.1759, .4392, .8769], [-.1791, .264, .8325], [.02, .2274, .9626]]},
  {part: "EFB_fo", corners: [[-.1759, .4392, -.8731], [.0232, .4026, -1.0032], [.02, .2274, -.9588], [-.1791, .264, -.8288]]}
]);

/** Everything the tablet shows, as plain data. pages: for tests, the pages there are. */
export function tabletView(s, pages = PAGES) {
  const time = s.scene?.localText || "";
  if (!s.tablet.on || !pages.length) return {on: false, time: time || "--:--"};
  const page = pages.find(p => p.id === s.tablet.page) || pages[0], part = page.parts[s.tablet.part] ? s.tablet.part : 0;
  const count = page.parts.length > 1 ? "（" + (part + 1) + "／" + page.parts.length + "）" : "";
  return {
    on: true, time, tabs: pages.map(({id, title}) => ({id, title, current: id === page.id})),
    title: page.parts[part] + count, note: page.note, part, titles: page.parts, rows: page.rows(s, part)
  };
}
/** Paints a view on a canvas of `width` pixels. trace: see createPen(). */
export function paintTabletView(c, view, width, trace) {
  const k = width / TABLET[0];
  c.setTransform(k, 0, 0, k, 0, 0); c.lineCap = "round"; c.lineJoin = "round";
  const pen = createPen(c, trace);
  if (view.on) paintTablet(pen, view); else paintAsleep(pen, view.time);
}
/** u, v: 0 to 1 from the top left corner of the glass. See touchAt(). */
export const touchTabletView = (view, u, v) => view.on ? touchAt(view, u * TABLET[0], v * TABLET[1]) : {wake: true};
