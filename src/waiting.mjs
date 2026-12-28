// SPDX-License-Identifier: GPL-2.0-only
// Something to do while the guide has nothing but a wait: offers it, and fetches it once it could be wanted. Nothing here is ever needed to go on.
// The walk-round (walk.mjs), which can also be begun from the list of the outside views, and what there is to read on the tablet (tablet-offer.mjs): together part "walk" of code.mjs.
import {sheetIsOffered} from "./loadsheet-logic.mjs";
import {runningProcedures} from "./procedures-logic.mjs";
import {qs, toast} from "./ui.mjs";
import {WALK_NAMES} from "./views-outside.mjs";

const LEAST_SECONDS = 60;   // for less nobody goes for a walk, 示意
const AGAIN_MS = 10000;     // after a failed download

/** The guide waits, for so long that there is time for something else. wanted: the procedure that it waits for, or "". */
export function hasTime(s, wanted) {
  if (!wanted || s.departure.stage !== "parked") return false;
  const one = runningProcedures(s).find(({id}) => id === wanted);
  return !!one && (one.left === null || one.left >= LEAST_SECONDS);
}

/**
 * time: see time-control.mjs. importPart(name): see code.mjs. page: how this page goes somewhere, see departure-lead.mjs and look-away.mjs. deck: the element around the
 * picture. turnTablet(touch): turns the page of the tablets, see tablet-rules-logic.mjs; it only shows something, so a wait that is being passed quickly goes on. hasPicture(): the cockpit is there.
 */
export function createWaiting({time, getState, importPart, page, deck, turnTablet, hasPicture}) {
  const button = Object.assign(document.createElement("button"), {type: "button", id: "walkButton", textContent: "繞機檢查：沿著飛機走一圈"});
  button.style.gridColumn = "1/-1";
  qs("outsideMap").append(button);
  let walk = null, papers = null, asked = -Infinity, wished = false; // wished: the user has asked for it before it was there
  let resumed = {}; // {flight, left}: the aircraft of an earlier visit, and where its walk was left
  const left = () => walk ? walk.left : resumed.flight === getState() ? resumed.left : null;
  async function fetchWalk() {
    if (performance.now() - asked < AGAIN_MS) return;
    asked = Infinity;
    try {
      const part = await importPart("walk");
      walk = await part.createWalk({getState, page, deck, from: left()});
      papers = part.createTabletOffer({getState, page, deck, turnTablet, hasPicture});
      update();
      if (wished) walk.start();
    } catch (error) {
      console.warn("繞機檢查無法載入", error);
      if (wished) toast("繞機檢查沒有載入。請確認網路，再按一次");
      asked = performance.now();
    }
    wished = false;
  }
  function begin() {
    if (walk) {walk.start(); return;}
    wished = true;
    if (asked !== Infinity) asked = -Infinity; // the user does not have to wait for the next try
    void fetchWalk();
  }
  button.addEventListener("click", begin);
  /** Called whenever something may have changed. */
  function update() {
    const s = getState(), offered = hasTime(s, time.wanted);
    button.hidden = s.departure.stage !== "parked";
    if (walk) {walk.update({offered}); papers?.update({hasTime: offered});}
    else if (offered || sheetIsOffered(s) || WALK_NAMES.includes(page.now().view)) void fetchWalk(); // a later visit begins where the walk was left
  }
  return {
    update,
    /** What a later visit goes on with, and does: see left in walk.mjs. */
    get left() {return left();},
    goOnFrom(stop) {resumed = {flight: getState(), left: stop};},
    /** For the "back" of the phone, see layers.mjs. */
    layer: {isOpen: () => !!walk?.isOpen, close: () => walk.goBack()},
    room: insets => walk ? walk.room(insets) : insets
  };
}
