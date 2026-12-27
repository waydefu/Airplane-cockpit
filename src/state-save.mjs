// SPDX-License-Identifier: GPL-2.0-only
// Writes the flight to the browser's storage and reads it again; state-save-logic.mjs decides what is kept and believed.
// Written shortly after something was done, now and then while something runs by itself, and at once when the page goes
// into the background or away, because a phone may end it there without another word. Never with each frame.
import {isCold, openSave, packSave} from "./state-save-logic.mjs";

const KEY = "a320-save";
const SOON_MS = 2000;      // after the user did something
const RUNNING_MS = 15000;  // while the aircraft only changes by itself
const browserStorage = () => { try { return globalThis.localStorage; } catch { return null; } }; // some privacy settings make the mere access fail

/**
 * read(): {state, guideDone, endSeen, seat, outside, walk} of the present flight. The flight of an earlier visit stays until this one
 * has something to keep, so that a wrong tap on the start screen loses nothing.
 */
export function createKeeper({read, storage = browserStorage(), page = globalThis, now = Date.now}) {
  let own = false, timer = 0, due = Infinity, kept = false;
  let body = null, stored = null; // what this page wrote last: the flight without the time, and the text in the storage
  function write() {
    clearTimeout(timer);
    timer = 0;
    due = Infinity;
    if (!own) return;
    const flight = read(), cold = isCold(flight.state), present = JSON.stringify(packSave(flight, 0));
    try {
      // Nothing new here, but another tab has written since: its flight stays.
      if (present === body && storage.getItem(KEY) !== stored) { kept = false; return; }
      const text = cold ? null : JSON.stringify(packSave(flight, now()));
      if (cold) storage.removeItem(KEY);
      else storage.setItem(KEY, text);
      body = present;
      stored = text;
      kept = !cold;
    } catch { kept = false; } // private mode or a full disk: the flight lasts for this visit
  }
  const hidden = () => { if (page.document.visibilityState === "hidden") write(); };
  page.document.addEventListener("visibilitychange", hidden);
  page.addEventListener("pagehide", write);
  return {
    /** The flight has changed. byItself: nobody touched anything, so there is no hurry. */
    changed(byItself = false) {
      own = true;
      const at = now() + (byItself ? RUNNING_MS : SOON_MS);
      if (at >= due) return;
      clearTimeout(timer);
      due = at;
      timer = setTimeout(write, at - now());
    },
    write,
    /** The last writing worked, so leaving loses nothing. */
    get kept() { return kept; },
    /** The flight of the last visit as openSave() returns it, or null. */
    last(views) {
      try { return openSave(JSON.parse(storage.getItem(KEY)), views); } catch { return null; }
    },
    clear() {
      clearTimeout(timer);
      timer = 0;
      due = Infinity;
      own = kept = false;
      body = stored = null;
      try { storage.removeItem(KEY); } catch { /* there was nothing */ }
    }
  };
}
