// SPDX-License-Identifier: GPL-2.0-only
// What changes a tablet: a touch, and the phase of the flight. The tablets have a battery of their own, so none of this
// depends on the aircraft's power. 簡化: both tablets always show the same page.
// Pages and drawing are in the other tablet-*-logic.mjs modules, the phases in tablet-phase-logic.mjs. Pure rules.
//
// The tablet turns to the page of a phase when that phase begins, once, also while it is dark. A page or part that the user
// has chosen stays, whatever happens. It follows the phases again when the user goes to the page of the present phase, which
// has a dot on its tab, or puts the tablet to sleep: opened again it shows what is of use now.
import {lookAtBriefing} from "./briefing-logic.mjs";
import {acceptLoadsheet} from "./loadsheet-logic.mjs";
import {partDone} from "./tablet-checklist-logic.mjs";
import {PHASES, initialRest, phaseOf, restNow} from "./tablet-phase-logic.mjs";

/** false takes both tablets away as a whole: glass, taps and views. */
export const TABLETS_ON = true;

/**
 * page, part: on show; phase, rest: of the flight, see tablet-phase-logic.mjs; chosen: the page is the user's own choice.
 * look: a button has led to this page, as long as the user is there: what was on show before, {page, part, chosen}. Not there otherwise, and not kept.
 */
export function initialTablet() {
  const {page, part} = PHASES.cold;
  return {on: false, page, part, phase: "cold", chosen: false, rest: initialRest()};
}
function follow(t) {
  const {page, part} = PHASES[t.phase];
  Object.assign(t, {page, part, chosen: false});
  delete t.look;
}
function choose(t, page, part, chosen) {
  Object.assign(t, {page, part, chosen});
  delete t.look;
}
/** The user has gone away from the page that a button had led to: the tablet is as it was before, or turns to what is of use now. */
function endLook(t) {
  if (t.look && !t.look.chosen) follow(t);
  Object.assign(t, t.look);
  delete t.look;
}

/**
 * touch: {wake} | {sleep} | {accept}: the load sheet | {page: id, title} | {part: index, of: id of the page on the glass, title}. That page may be another
 * one than t.page, which can name a page that is no longer there. {look: {page, part, title}}: a button of the site leads there, which is no choice of a
 * page | {leave}: the user has gone away from the tablet again. {finish}: the briefing has been read to its end; the page then leads
 * the user away, see useTablet() in app.mjs. Returns the sentence shown to the user.
 */
export function touchTablet(s, touch) {
  const t = s.tablet, now = PHASES[t.phase];
  if (touch.wake) { t.on = true; if (!t.chosen) follow(t); return "平板已開啟（示意內容，不是航空公司的軟體）"; }
  if (touch.sleep) { t.on = false; follow(t); return "平板已關閉"; }
  if (touch.look) {
    const {page, part, title} = touch.look, look = t.look || {page: t.page, part: t.part, chosen: t.chosen};
    Object.assign(t, {on: true, page, part, chosen: false, look});
    return "平板：" + title;
  }
  if (touch.leave) { endLook(t); return ""; }
  if (touch.finish) { lookAtBriefing(s); return ""; }
  if (touch.accept) return acceptLoadsheet(s);
  if (touch.page === now.page) follow(t);
  else if (touch.page !== undefined) choose(t, touch.page, 0, true);
  if (touch.part !== undefined) {
    const page = touch.of ?? t.page;
    if (t.look && page === t.page) t.part = touch.part; // leafing through what a button has led to
    else choose(t, page, touch.part, page !== now.page || touch.part !== now.part);
  }
  return "平板：" + touch.title;
}

/** To be called after every change of the state. */
export function settleTablet(s) {
  const t = s.tablet, phase = phaseOf(s, t.phase, t.rest);
  t.rest = phase === "shutdown" ? restNow(s, t.rest, partDone(s, PHASES.shutdown.part)) : initialRest();
  if (phase === t.phase) return;
  t.phase = phase;
  if (!t.chosen && !t.look) follow(t); // never turned before the eyes of somebody who reads it
}
