// SPDX-License-Identifier: GPL-2.0-only
// One small button for what lies on the tablet to be read: the last load sheet, the take-off briefing. It leads there. It comes only while nothing else
// is asked for, nobody has to press it, and it has done its work once the page has been looked at. Fetched and dressed together with the walk-round
// (public/walk.css), which has its place when there is nothing to read.
import {BRIEFING, briefingIsOffered, lookAtBriefing} from "./briefing-logic.mjs";
import {lookAtSheet, sheetIsOffered} from "./loadsheet-logic.mjs";
import {PHASES} from "./tablet-phase-logic.mjs";
import {isMainButtonShown} from "./ui.mjs";

const VIEW = "tablet", TABLETS = [VIEW, "tabletRight"]; // views of views.mjs; both show the same page
/**
 * The first one that is offered has the button. place: the page and part it leads to, and how many parts belong to it if there are more; isOffered(s, hasTime); lookAt(s): it is
 * in front of the user; text: on the button; hint: said on arrival.
 */
const PAPERS = [
  {place: PHASES.loadsheet, isOffered: sheetIsOffered, lookAt: lookAtSheet, text: "載重表到了：看一看", hint: "最下面一列可以接受"},
  {place: BRIEFING, isOffered: (s, hasTime) => hasTime && briefingIsOffered(s), lookAt: lookAtBriefing, text: "等的時候：起飛簡報", hint: "點最下面一列看下一頁"}
];
const isOnGlass = ({on, page, part}, {place: {page: name, part: first, parts = 1}}) => on && page === name && part >= first && part < first + parts;

/** page: {now, look}, see departure-lead.mjs and look-away.mjs. turnTablet(touch): turns its page without a hand on the aircraft. hasPicture(): there is a cockpit to look at. deck: the element around it. */
export function createTabletOffer({getState, page, turnTablet, hasPicture, deck}) {
  const offer = Object.assign(document.createElement("button"), {type: "button", id: "tabletOffer", className: "wait-chip walk-offer", hidden: true});
  let paper = null, wasThere = false;
  document.getElementById("walkOffer").before(offer); // where both have something to say, what is on the tablet goes first
  offer.addEventListener("click", () => {
    const {place: {page: name, part, title}, hint} = paper;
    turnTablet({look: {page: name, part, title}});
    void page.look({view: VIEW, text: hint});
  });
  return {
    /** Called whenever something may have changed. hasTime: the guide waits for something that takes long. */
    update({hasTime}) {
      const s = getState(), {view, panel} = page.now(), isThere = TABLETS.includes(view) && hasPicture();
      if (isThere) PAPERS.find(one => isOnGlass(s.tablet, one))?.lookAt(s);
      else if (wasThere && s.tablet.look) turnTablet({leave: true});
      wasThere = isThere;
      const next = PAPERS.find(one => one.isOffered(s, hasTime));
      if (next && next !== paper) offer.textContent = next.text;
      paper = next || paper;
      offer.hidden = !next || s.departure.stage !== "parked" || !!panel || view === VIEW || !hasPicture() || isMainButtonShown(deck);
    }
  };
}
