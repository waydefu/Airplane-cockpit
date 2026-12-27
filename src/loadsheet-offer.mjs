// SPDX-License-Identifier: GPL-2.0-only
// A small button that says that the last load sheet lies on the tablet, and leads there. It comes only while nothing else is asked for, and nobody
// has to press it: see loadsheet-logic.mjs. Fetched and dressed together with the walk-round (public/walk.css).
import {sheetWaits} from "./loadsheet-logic.mjs";
import {isMainButtonShown} from "./ui.mjs";

const ON = {view: "tablet", text: "最下面一列可以接受"};
const PAGE = {of: "departure", part: 1, title: "最後載重表"}; // see tablet-departure-logic.mjs

/** page: {now, look}, see departure-lead.mjs and look-away.mjs. touch(touch): on the glass of the tablet. hasPicture(): there is a cockpit to look at. deck: the element around it. */
export function createSheetOffer({getState, page, touch, hasPicture, deck}) {
  const offer = Object.assign(document.createElement("button"), {type: "button", id: "sheetOffer", className: "wait-chip walk-offer", textContent: "載重表到了：看一看", hidden: true});
  document.getElementById("walkOffer").before(offer); // where both have something to say, the paper that has just come goes first
  offer.addEventListener("click", () => {
    if (!getState().tablet.on) touch({wake: true});
    touch(PAGE);
    void page.look(ON);
  });
  return {
    /** Called whenever something may have changed. */
    update() {
      const s = getState(), {view, panel} = page.now();
      offer.hidden = !sheetWaits(s) || s.departure.stage !== "parked" || !!panel || view === ON.view || !hasPicture() || isMainButtonShown(deck);
    }
  };
}
