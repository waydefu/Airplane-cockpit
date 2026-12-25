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
  const fingers = new Set(); // that are down now
  let from = null, to = null, opened = null, led = null, waiting = false, cleared = "";
  /** Only from where it has led to, and it closes only the panel that it has opened. Who has gone somewhere else meanwhile stays there. */
  function back(away) {
    const start = from, at = now();
    from = null;
    if (!start || at.view !== to || at.panel && at.panel !== opened) return;
    if (!start.panel && at.panel) close();
    const view = away && start.view === to ? SEAT : start.view;
    if (view !== at.view) go(view);
  }
  function backSoon({isDone, isAway}) {
    waiting = true;
    later(() => {
      waiting = false;
      if (!from || !isDone()) return;
      if (fingers.size) backSoon({isDone, isAway}); // still on the last switch
      else back(isAway());
    }, BACK_MS);
  }
  return {
    /** The user does something. After the last switch that ends the way back: nothing is taken away from under their hands. */
    touched() {if (waiting) from = null;},
    /** A finger goes down, or up again. */
    down(id) {fingers.add(id);},
    up(id) {fingers.delete(id);},
    /** None is down any more, although nobody has said so. */
    lifted() {fingers.clear();},
    /** The control it has led to last, or null. */
    get led() {return led;},
    to(id) {
      if (!from || now().view !== to) from = now();
      led = id;
      show(id);
      ({view: to, panel: opened} = now());
    },
    /** need: the control that is missing, or undefined. isDone(): nothing is missing that the user could press. isAway(): the aircraft has begun to leave. top: of the bar on the page. */
    update({need, isDone, isAway, top}) {
      if (from && !waiting && isDone()) backSoon({isDone, isAway});
      const {view, panel} = now(), place = [need, view, panel, Math.round(top)].join();
      if (place === cleared) return; // once: afterwards the user may look wherever they like
      cleared = place;
      if (need && controlById(need).views.includes(view)) clear(need);
    }
  };
}
