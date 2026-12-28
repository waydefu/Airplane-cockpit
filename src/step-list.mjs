// SPDX-License-Identifier: GPL-2.0-only
// The list of all steps of the guide, a page of the panel: opened from the strip, and back from there to where the user was.
// Which steps there are and what is done comes from guide.mjs.
import {stepList} from "./guide.mjs";
import {qs} from "./ui.mjs";

const put = (el, text) => {if (el.textContent !== text) el.textContent = text;};

/** sheet: the panel, see createSheet() in ui.mjs. getStep(): the present step of the guide, or null. */
export function createStepList({sheet, getState, getStep}) {
  let from = null; // where it was opened from: {page, tab}
  const isOpen = () => sheet.current === "systems" && sheet.at.tab === "guide";
  /** Opens the list, or goes back to where the user was. */
  function toggle() {
    const {page, tab} = sheet.at;
    if (!isOpen()) {sheet.open("systems"); sheet.selectTab("guide"); from = {page, tab}; return;}
    const to = from || {page: null};
    if (to.tab && to.tab !== "guide") sheet.selectTab(to.tab);
    if (to.page) sheet.open(to.page); else sheet.close();
  }
  return {
    toggle,
    /** The panel shows something else: there is nothing to go back to. */
    sheetChanged() {if (!isOpen()) from = null;},
    /** To be called whenever something may have changed. */
    refresh() {
      const list = qs("stepList");
      if (!list.offsetParent) return;
      stepList(getState(), getStep()?.index).forEach(({text, done, now}, i) => {
        const line = list.children[i] || list.appendChild(document.createElement("li"));
        put(line, text);
        line.classList.toggle("is-done", done);
        line.classList.toggle("is-now", now);
        line.setAttribute("aria-label", text + (done ? "，已完成" : now ? "，現在這一步" : ""));
      });
    },
    /** For the "back" of the phone, see layers.mjs: only when it was opened over a page of the panel. */
    layer: {isOpen: () => isOpen() && !!from?.page, close: toggle}
  };
}
