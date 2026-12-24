// SPDX-License-Identifier: GPL-2.0-only
// What changes a tablet: a touch, and the phase of the flight. The tablets have a battery of their own, so none of this
// depends on the aircraft's power. 簡化: both tablets always show the same page.
// Pages and drawing are in the other tablet-*-logic.mjs modules, the phases in tablet-phase-logic.mjs. Pure rules.
//
// The tablet turns to the page of a phase when that phase begins, once, also while it is dark. A page or part that the user
// has chosen stays, whatever happens. It follows the phases again when the user goes to the page of the present phase, which
// has a dot on its tab, or puts the tablet to sleep: opened again it shows what is of use now.
import {PHASES, phaseOf} from "./tablet-phase-logic.mjs";

/** false takes both tablets away as a whole: glass, taps and views. */
export const TABLETS_ON = true;

/** page, part: on show; phase: that of the flight, see tablet-phase-logic.mjs; chosen: the page is the user's own choice. */
export function initialTablet() {
  const {page, part} = PHASES.cold;
  return {on: false, page, part, phase: "cold", chosen: false};
}
function follow(t) {
  const {page, part} = PHASES[t.phase];
  Object.assign(t, {page, part, chosen: false});
}

/** touch: {wake} | {sleep} | {page: id, title} | {part: index, title}. Returns the sentence shown to the user. */
export function touchTablet(s, touch) {
  const t = s.tablet, now = PHASES[t.phase];
  if (touch.wake) { t.on = true; if (!t.chosen) follow(t); return "平板已開啟（示意內容，不是航空公司的軟體）"; }
  if (touch.sleep) { t.on = false; follow(t); return "平板已關閉"; }
  if (touch.page === now.page) follow(t);
  else if (touch.page !== undefined) Object.assign(t, {page: touch.page, part: 0, chosen: true});
  if (touch.part !== undefined) Object.assign(t, {part: touch.part, chosen: t.page !== now.page || touch.part !== now.part});
  return "平板：" + touch.title;
}

/** To be called after every change of the state. */
export function settleTablet(s) {
  const t = s.tablet, phase = phaseOf(s, t.phase);
  if (phase === t.phase) return;
  t.phase = phase;
  if (!t.chosen) follow(t);
}
