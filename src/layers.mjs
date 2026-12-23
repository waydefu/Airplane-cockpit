// SPDX-License-Identifier: GPL-2.0-only
// The "back" button or gesture of the phone closes the topmost open layer; layers-logic.mjs keeps the count.
import {createWayBack} from "./layers-logic.mjs";

const GO_MS = 1000; // going back within the page takes a moment, but no longer than this
const FIELD = "a320Layer";

/**
 * layers: [{isOpen(), close()}] with the topmost first. inCockpit(): past the start screen, where there is something to
 * lose. onHint(): nothing is open and the next "back" leaves the page.
 */
export function createLayers({layers, inCockpit, onHint, page = globalThis}) {
  const {history} = page, here = () => { const at = history.state?.[FIELD]; return Number.isInteger(at) && at > 0 ? at : 0; };
  let watch = 0;
  const way = createWayBack(here()), open = () => layers.filter(layer => layer.isOpen()).length; // after a reload the entries are still there
  function sync() {
    const todo = way.settle(open(), inCockpit());
    if (todo?.add) for (let i = todo.add; i > 0; i--) history.pushState({...history.state, [FIELD]: way.depth - i + 1}, "");
    else if (todo) { history.go(todo.go); watch = setTimeout(() => way.stuck(here()), GO_MS); }
  }
  page.addEventListener("popstate", () => {
    clearTimeout(watch);
    const {close, hint} = way.moved(here(), open(), inCockpit());
    for (let i = 0; i < close; i++) layers.find(layer => layer.isOpen())?.close();
    if (hint) onHint();
  });
  for (const type of ["pointerup", "keydown"]) page.addEventListener(type, way.touched, {capture: true, passive: true});
  page.addEventListener("click", () => sync()); // after everything that the click does
  return {sync};
}

/** A layer that is an element of the page with a button that closes it. `when`: a further condition. */
export const elementLayer = (element, button, when = () => true) => ({
  isOpen: () => !element.hidden && when(),
  close: () => button.click()
});
