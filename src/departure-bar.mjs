// SPDX-License-Identifier: GPL-2.0-only
// The bar of the departure, in the place of the strip of the guide: what the demonstration is doing, what is missing, and
// the buttons; those that are seldom wanted unfold from one of their own. What it says comes from departure-view-logic.mjs. Fetched together with the pavement and the tractor when the
// aircraft could leave: this module hands them on.
import {OUR_STAND} from "./airport-logic.mjs";
import {departureView} from "./departure-view-logic.mjs";
import * as pavement from "./pavement.mjs";
import {onPavement} from "./taxi-ground-logic.mjs";
import {createTaxiPanel} from "./taxi-panel.mjs";
import * as tug from "./tug.mjs";
import {tugPlan} from "./tug-logic.mjs";

const TAP_MS = 400; // a tap that was meant for the buttons as they were must not reach one that has just come, changed its meaning or moved
const CLICK_MS = 700; // a click so soon after a finger has pressed belongs to that finger
const SLOP = 12; // pixels beside a key where a finger that began on it may be lifted
const element = (tag, name, parent) => Object.assign(parent.appendChild(document.createElement(tag)), {className: name});
const put = (el, text) => {if (el.textContent !== text) el.textContent = text;};

let touched = -Infinity;
/**
 * A press of this key by finger, mouse, keyboard or screen reader. A finger counts when it is lifted on the key: while another
 * one is on the page, as on the pad of taxi-panel.mjs, a browser makes no click of it. Nothing happens when the key has got another meaning meanwhile.
 */
function onTap(key, act) {
  let finger = null, meant = "";
  key.style.touchAction = "none"; // or two fingers are taken for a zoom
  key.addEventListener("pointerdown", e => {if (e.pointerType === "touch") {finger = e.pointerId; meant = key.textContent;}});
  key.addEventListener("pointercancel", () => {finger = null;});
  key.addEventListener("pointerup", e => {
    if (e.pointerId !== finger) return;
    finger = null;
    const r = key.getBoundingClientRect(), {clientX: x, clientY: y} = e;
    if (x < r.left - SLOP || x > r.right + SLOP || y < r.top - SLOP || y > r.bottom + SLOP) return; // it has slid off
    touched = performance.now();
    if (meant === key.textContent) act();
  });
  key.addEventListener("touchend", e => {if (performance.now() - touched < CLICK_MS && e.cancelable) e.preventDefault();}); // no click, not even on what is under a list that has just gone
  key.addEventListener("click", e => {if (!e.detail || performance.now() - touched >= CLICK_MS) act();});
}

/** after: the element it follows. deck: gets the height in --coach. onPress(does, need): see departure-view-logic.mjs. onAsk(asked, begins): see taxi-panel.mjs. onSize(): it has come or gone. */
export function createDepartureBar({after, deck, onPress, onAsk, onSize}) {
  tugPlan(OUR_STAND); onPavement(0, 0); // each takes some hundredths of a second once, better now than under the finger
  const box = document.createElement("div");
  box.id = "departBar"; box.className = "coach depart"; box.hidden = true;
  box.setAttribute("role", "region"); box.setAttribute("aria-label", "離場示範");
  const words = element("div", "depart-words", box), title = element("strong", "", words);
  const detail = element("p", "depart-detail", words), moving = element("p", "depart-moving", words);
  title.setAttribute("aria-live", "polite"); detail.setAttribute("aria-live", "polite");
  const row = element("div", "depart-keys", box), keys = ["main", "second", "third", "more"].map(name => {
    const key = element("button", name === "main" ? "solid" : "quiet", row);
    key.type = "button";
    const own = {name, key, changedAt: -Infinity, does: "", place: ""};
    onTap(key, () => {
      if (performance.now() - own.changedAt <= TAP_MS || !shows(name)) return;
      if (name === "more") unfold(fold.hidden);
      else onPress(view[name].does, view.need);
    });
    return own;
  });
  const more = keys.at(-1).key, fold = element("div", "depart-more", row);
  more.classList.add("depart-dots"); more.textContent = "⋯"; more.setAttribute("aria-label", "更多");
  fold.id = "departMore"; more.setAttribute("aria-controls", fold.id);
  let view = null, shown = "", listed = "", unfoldedAt = 0, homeless = false; // homeless: the focus was in the bar when it went
  const shows = name => name === "more" ? view?.more.length > 0 : Boolean(view?.[name]);
  function unfold(open) {
    if (open && fold.hidden) unfoldedAt = performance.now();
    fold.hidden = !open;
    more.setAttribute("aria-expanded", String(open));
  }
  unfold(false);
  const isIn = () => box.contains(document.activeElement);
  /** Whoever uses the keyboard stays in the bar when the key that had the focus has gone. */
  function keepFocus() {
    if (isIn() && document.activeElement.offsetHeight) return;
    [more, ...keys.map(({key}) => key)].find(key => key.offsetHeight)?.focus({preventScroll: true});
  }
  /** The list as it is now. Another list under the finger counts as newly unfolded. */
  function putList() {
    const now = view.more.map(({does}) => does).join();
    if (now === listed) return;
    listed = now; unfoldedAt = performance.now();
    if (!now) unfold(false);
    fold.replaceChildren(...view.more.map(({does, label}) => {
      const key = Object.assign(document.createElement("button"), {type: "button", className: "quiet", textContent: label});
      onTap(key, () => {
        if (performance.now() - unfoldedAt <= TAP_MS) return;
        const had = isIn();
        unfold(false); onPress(does, null);
        if (had) keepFocus();
      });
      return key;
    }));
  }
  document.addEventListener("pointerdown", e => {if (!fold.hidden && !fold.contains(e.target) && !more.contains(e.target)) unfold(false);}, true);
  box.addEventListener("keydown", e => {if (e.key === "Escape" && !fold.hidden) {e.stopPropagation(); unfold(false); more.focus();}});
  /** When one comes or goes, others may move. Those that stay as they are can be pressed all the time. */
  function noteChanges() {
    const doing = name => name === "more" ? shows(name) ? name : "" : view[name]?.does || "", now = keys.map(({name}) => doing(name)).join();
    if (now === shown) return;
    for (const own of keys) {
      const {x, y} = own.key.getBoundingClientRect(), place = Math.round(x) + " " + Math.round(y), does = doing(own.name);
      if (shown && (does !== own.does || place !== own.place)) own.changedAt = performance.now();
      Object.assign(own, {does, place});
    }
    shown = now;
  }
  const taxi = createTaxiPanel({parent: box, onAsk});
  after.after(box);
  // As the strip of the guide does, see coach.mjs; only one of the two is there at a time.
  new ResizeObserver(() => {
    if (box.offsetHeight || !after.offsetHeight) deck.style.setProperty("--coach", box.offsetHeight ? box.offsetHeight + 10 + "px" : "0px");
    onSize();
    if (homeless && !box.offsetHeight) after.querySelector("button:not([hidden])")?.focus({preventScroll: true});
    homeless = false;
  }).observe(box);
  return {
    /** What the picture needs once the aircraft leaves. */
    scenery: {pavement, tug},
    /** The control that is missing: {control, position}, or null. */
    get need() {return view?.need || null;},
    /** Where it covers the page, or null. */
    box: () => box.offsetHeight ? box.getBoundingClientRect() : null,
    update(s) {
      const had = isIn();
      view = departureView(s);
      put(title, view.title); put(detail, view.detail || view.note); put(moving, view.who + (view.moving && "・" + view.moving));
      for (const {name, key} of keys) {
        key.hidden = !shows(name);
        if (name !== "more" && view[name]) put(key, view[name].label);
      }
      putList();
      taxi.update(s);
      box.classList.toggle("is-halting", view.main?.does === "halt"); // by hand the brake does that, see public/taxi.css
      box.classList.toggle("is-note", !view.detail); put(document.getElementById("departNote"), view.note); // a phone has no room for it in the bar
      box.hidden = false;
      noteChanges();
      if (had) keepFocus();
    },
    hide() {
      homeless ||= isIn();
      box.hidden = true; unfold(false); view = null; taxi.hide();
    }
  };
}
