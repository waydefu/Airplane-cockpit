// SPDX-License-Identifier: GPL-2.0-only
// Register of the tablet's pages, and the picture as a whole: what it shows, whether that has changed, painting, touching.
// To add a page: a module with {id, on, title, parts: [names], note, notes: [of a part, or nothing],
// counts: [[3, 5] of a part, if they are not counted all in one], rows(s, part)} and one entry here. on: false takes a
// page away; without any page, TABLETS_ON in tablet-rules-logic.mjs has to be false as well. At most ROWS rows fit on a part; see tablet-kit-logic.mjs for the fields of a row.
import {darkAt} from "./lighting-logic.mjs";
import {FLIGHT_PAGE} from "./tablet-flight-logic.mjs";
import {CHECKLIST_PAGE} from "./tablet-checklist-logic.mjs";
import {GROUND_PAGE} from "./tablet-ground-logic.mjs";
import {DEPARTURE_PAGE} from "./tablet-departure-logic.mjs";
import {WEATHER_PAGE} from "./tablet-weather-logic.mjs";
import {ABOUT_PAGE} from "./tablet-about-logic.mjs";
import {TABLET, paintAsleep, paintTablet, touchAt} from "./tablet-kit-logic.mjs";
import {PHASES} from "./tablet-phase-logic.mjs";
import {TABLETS_ON} from "./tablet-rules-logic.mjs";

export {TABLET} from "./tablet-kit-logic.mjs";
export const ALL_PAGES = Object.freeze([FLIGHT_PAGE, CHECKLIST_PAGE, GROUND_PAGE, DEPARTURE_PAGE, WEATHER_PAGE, ABOUT_PAGE]);
export const PAGES = Object.freeze(ALL_PAGES.filter(page => page.on));

/** The glass of both tablets in the model, seen from the seat beside them; corners see glass-logic.mjs. */
export const TABLETS = Object.freeze(!TABLETS_ON ? [] : [
  {part: "EFB_cpt", corners: [[.0232, .4026, 1.007], [-.1759, .4392, .8769], [-.1791, .264, .8325], [.02, .2274, .9626]]},
  {part: "EFB_fo", corners: [[-.1759, .4392, -.8731], [.0232, .4026, -1.0032], [.02, .2274, -.9588], [-.1791, .264, -.8288]]}
]);

/** The rows of a page. One that fails says so and is reported; its neighbours and the tabs go on working. */
function rowsOf(page, s, part, onBroken) {
  try { return [...page.rows(s, part)]; } catch (error) {
    onBroken("tablet " + page.id, error);
    return [{label: "這一頁無法顯示", value: "其他分頁照常", tone: "amber"}];
  }
}
/** Everything the tablet shows, as plain data. pages: for tests, the pages there are. onBroken(what, error): a page failed. */
export function tabletView(s, pages = PAGES, onBroken = () => {}) {
  const time = s.scene?.localText || "";
  if (!s.tablet.on || !pages.length) return {on: false, time: time || "--:--"};
  const wanted = pages.find(p => p.id === s.tablet.page), page = wanted || pages[0], part = wanted?.parts[s.tablet.part] ? s.tablet.part : 0;
  const now = PHASES[s.tablet.phase]?.page;
  const [at, of] = page.counts?.[part] || [part + 1, page.parts.length], count = of > 1 ? "（" + at + "／" + of + "）" : "";
  return {
    on: true, time, dark: darkAt(time), tabs: pages.map(({id, title}) => ({id, title, current: id === page.id, now: id === now && (id !== page.id || s.tablet.chosen)})),
    title: page.parts[part] + count, note: page.notes?.[part] || page.note, part, titles: page.parts, rows: rowsOf(page, s, part, onBroken)
  };
}
/** Paints a view on a canvas of `width` pixels. trace: a list that gets every text with its colour. */
export function paintTabletView(c, view, width, trace) {
  const k = width / TABLET[0];
  c.setTransform(k, 0, 0, k, 0, 0);
  if (view.on) paintTablet(c, view, trace); else paintAsleep(c, view.time, trace);
}
/** u, v: 0 to 1 from the top left corner of the glass. See touchAt(). */
export const touchTabletView = (view, u, v) => view.on ? touchAt(view, u * TABLET[0], v * TABLET[1]) : {wake: true};
