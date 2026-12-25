// SPDX-License-Identifier: GPL-2.0-only
// 帶我去 of the departure bar: leads to the control that is missing, back again once there is nothing left for the user to do, and turns
// the head when the bar lies over that control. No DOM.
import {controlById} from "./controls.mjs";

const BACK_MS = 1200;     // long enough to see the switch move and what came of it
const SEAT = "captain";   // for somebody who sat before the overhead panel already: now the aircraft goes

/**
 * page: how this page does it. now(): {view, panel}, the view the user is in and the open panel or null; show(id): goes to a control and
 * opens its panel; go(view); close(): puts the panel away; clear(id): turns the head if the control lies under the interface.
 */
export function createLead({now, show, go, close, clear}, later = setTimeout) {
  let from = null, to = null, led = null, waiting = false, cleared = "";
  /** Only from where it has led to. Who has gone somewhere else meanwhile stays there. */
  function back(away) {
    const start = from, at = now();
    from = null;
    if (!start || at.view !== to) return;
    if (!start.panel && at.panel) close();
    const view = away && start.view === to ? SEAT : start.view;
    if (view !== at.view) go(view);
  }
  return {
    /** The control it has led to last, or null. */
    get led() {return led;},
    to(id) {
      if (!from || now().view !== to) from = now();
      led = id;
      show(id);
      to = now().view;
    },
    /** need: the control that is missing, or undefined. isDone(): nothing is missing that the user could press. isAway(): the aircraft has begun to leave. top: of the bar on the page. */
    update({need, isDone, isAway, top}) {
      if (from && !waiting && isDone()) {
        waiting = true;
        later(() => {waiting = false; if (isDone()) back(isAway());}, BACK_MS);
      }
      const {view, panel} = now(), place = [need, view, panel, Math.round(top)].join();
      if (place === cleared) return; // once: afterwards the user may look wherever they like
      cleared = place;
      if (need && controlById(need).views.includes(view)) clear(need);
    }
  };
}
