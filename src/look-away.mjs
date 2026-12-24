// SPDX-License-Identifier: GPL-2.0-only
// A look at something else and back again: 去看 in the list of the countdown, and the key 退回 afterwards. No DOM.

/**
 * now(): the view the user is in. go(view): shows another one, a promise. offer(on): shows the key that leads back, or takes
 * it away. say(text): what there is to be seen.
 */
export function createLookAway({now, go, offer, say}) {
  let from = null;
  const forget = () => {if (from !== null) {from = null; offer(false);}};
  return {
    /** hint: {view, text} of look-hints-logic.mjs. */
    async look({view, text}) {
      const start = now(), first = from ?? start;
      say(text);
      if (view === start) return;
      await go(view);
      if (now() !== view) return; // not loaded, or the user has chosen something else meanwhile
      from = first;
      offer(true);
    },
    /** Back to where the user was before; false if they have not looked away. */
    back() {
      if (from === null) return false;
      const to = from;
      forget();
      void go(to);
      return true;
    },
    /** The user has chosen a view: there is nothing to go back from. */
    forget
  };
}
