// SPDX-License-Identifier: GPL-2.0-only
// The way back as the browser sees it: one history entry for the cockpit itself, and one more for each open layer (panel,
// card, dialog). "Back" then takes the topmost layer away instead of the page. Pure rules; layers.mjs does what they say.
//
// Entries are added and taken away afterwards, when it is seen how many layers there are, so that no part of the page has
// to know about this. Android skips entries that were added without a touch: every layer is opened by one, and it has its
// own entry from then on, so nothing has to be added while going back.

/** depth: entries of the present page before this one, 0 for the entry it was opened with. */
export function createWayBack(depth = 0) {
  let going = false, leaving = false;
  return {
    get depth() { return depth; },
    /** What to do so that the history fits `open` layers: {add: how many} or {go: how far}, or null. */
    settle(open, inCockpit) {
      if (going || leaving) return null;
      const wanted = inCockpit ? open + 1 : 0;
      if (wanted === depth) return null;
      if (wanted > depth) { const add = wanted - depth; depth = wanted; return {add}; }
      going = true;
      return {go: wanted - depth};
    },
    /** The browser has moved to the entry `to`. Returns {close: layers to take away, hint: the next "back" leaves}. */
    moved(to, open, inCockpit) {
      const own = going, forward = to > depth;
      going = false;
      depth = to;
      if (own || forward || !inCockpit) return {close: 0, hint: false};
      if (open) return {close: Math.min(open, Math.max(1, open + 1 - to)), hint: false};
      leaving = to === 0;
      return {close: 0, hint: leaving};
    },
    /** The user stays after all: from now on "back" asks again. */
    touched() { leaving = false; },
    /** The browser has not moved although it was asked to; it is on the entry `at`. */
    stuck(at) { if (going) { going = false; depth = at; } }
  };
}
