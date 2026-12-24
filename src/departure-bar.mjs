// SPDX-License-Identifier: GPL-2.0-only
// The bar of the departure, in the place of the strip of the guide: what the demonstration is doing, what is missing, and
// the buttons. What it says comes from departure-view-logic.mjs. Fetched together with the pavement and the tractor when the
// aircraft could leave: this module hands them on.
import {OUR_STAND} from "./airport-logic.mjs";
import {departureView} from "./departure-view-logic.mjs";
import * as pavement from "./pavement.mjs";
import {onPavement} from "./taxi-ground-logic.mjs";
import {createTaxiPanel} from "./taxi-panel.mjs";
import * as tug from "./tug.mjs";
import {tugPlan} from "./tug-logic.mjs";

const TAP_MS = 400; // a second quick tap must not reach the button that has just taken the place of the first one
const element = (tag, name, parent) => Object.assign(parent.appendChild(document.createElement(tag)), {className: name});
const put = (el, text) => {if (el.textContent !== text) el.textContent = text;};

/** after: the element it follows. deck: gets the height in --coach. onPress(does, need): see departure-view-logic.mjs. onAsk(asked, begins): see taxi-panel.mjs. onSize(): it has come or gone. */
export function createDepartureBar({after, deck, onPress, onAsk, onSize}) {
  tugPlan(OUR_STAND); onPavement(0, 0); // each takes some hundredths of a second once, better now than under the finger
  const box = document.createElement("div");
  box.id = "departBar"; box.className = "coach depart"; box.hidden = true;
  box.setAttribute("role", "region"); box.setAttribute("aria-label", "離場示範");
  const words = element("div", "depart-words", box), title = element("strong", "", words);
  const detail = element("p", "depart-detail", words), moving = element("p", "depart-moving", words);
  title.setAttribute("aria-live", "polite"); detail.setAttribute("aria-live", "polite");
  const row = element("div", "depart-keys", box), keys = ["main", "second", "third"].map(name => {
    const key = element("button", name === "main" ? "solid" : "quiet", row);
    key.type = "button";
    key.addEventListener("click", () => {if (performance.now() - changedAt > TAP_MS && view?.[name]) onPress(view[name].does, view.need);});
    return {name, key};
  });
  let view = null, changedAt = 0;
  const taxi = createTaxiPanel({parent: box, onAsk});
  after.after(box);
  // As the strip of the guide does, see coach.mjs; only one of the two is there at a time.
  new ResizeObserver(() => {
    if (box.offsetHeight || !after.offsetHeight) deck.style.setProperty("--coach", box.offsetHeight ? box.offsetHeight + 10 + "px" : "0px");
    onSize();
  }).observe(box);
  return {
    /** What the picture needs once the aircraft leaves. */
    scenery: {pavement, tug},
    /** The control that is missing: {control, position}, or null. */
    get need() {return view?.need || null;},
    /** Where it covers the page, or null. */
    box: () => box.offsetHeight ? box.getBoundingClientRect() : null,
    update(s) {
      const before = view;
      view = departureView(s);
      put(title, view.title); put(detail, view.detail); put(moving, view.who + (view.moving && "・" + view.moving));
      for (const {name, key} of keys) {
        key.hidden = !view[name];
        if (view[name]) put(key, view[name].label);
      }
      if (before && before.main?.does !== view.main?.does) changedAt = performance.now();
      taxi.update(s);
      box.classList.toggle("is-missing", !!view.need || !!s.motion.trouble); // these words stay when the tools of a phone are put away
      box.hidden = false;
    },
    hide() {box.hidden = true; taxi.hide();}
  };
}
