// SPDX-License-Identifier: GPL-2.0-only
// A small button that says that the last load sheet lies on the tablet, and leads there. It comes only while nothing else is asked for, nobody has to
// press it, and it has done its work once the sheet has been looked at: see loadsheet-logic.mjs. Fetched and dressed together with the walk-round (public/walk.css).
import {lookAtSheet, sheetIsOffered} from "./loadsheet-logic.mjs";
import {PHASES} from "./tablet-phase-logic.mjs";
import {isMainButtonShown} from "./ui.mjs";

const ON = {view: "tablet", text: "最下面一列可以接受"};
const TABLETS = [ON.view, "tabletRight"]; // views of views.mjs; both show the same page
const {page: PAGE, part: PART} = PHASES.loadsheet;
const isOnGlass = ({on, page, part}) => on && page === PAGE && part === PART;

/** page: {now, look}, see departure-lead.mjs and look-away.mjs. turnTablet(touch): turns its page without a hand on the aircraft. hasPicture(): there is a cockpit to look at. deck: the element around it. */
export function createSheetOffer({getState, page, turnTablet, hasPicture, deck}) {
  const offer = Object.assign(document.createElement("button"), {type: "button", id: "sheetOffer", className: "wait-chip walk-offer", textContent: "載重表到了：看一看", hidden: true});
  document.getElementById("walkOffer").before(offer); // where both have something to say, the paper that has just come goes first
  offer.addEventListener("click", () => {
    turnTablet({show: "loadsheet"});
    void page.look(ON);
  });
  return {
    /** Called whenever something may have changed. */
    update() {
      const s = getState(), {view, panel} = page.now();
      if (TABLETS.includes(view) && hasPicture() && isOnGlass(s.tablet)) lookAtSheet(s);
      offer.hidden = !sheetIsOffered(s) || s.departure.stage !== "parked" || !!panel || view === ON.view || !hasPicture() || isMainButtonShown(deck);
    }
  };
}
