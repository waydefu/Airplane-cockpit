// SPDX-License-Identifier: GPL-2.0-only
// The walk-round on the page: a small button that offers it while the guide waits, and the card that goes with the pictures. Where the walk stops is in
// walk-views.mjs, what is said there in walk-logic.mjs. It only looks: nothing on the aircraft changes, and it can be left at any stop and taken up again.
import {isOutside} from "./views-outside.mjs";
import {STOP_COUNT, asideFor, liftFor, nameAt, stopOf, stopText, viewAt} from "./walk-logic.mjs";

const LAST = STOP_COUNT - 1;
const DONE = "done"; // instead of a stop: the whole walk is
const AFAR = "outFrontLeft"; // a view of views-outside.mjs
const put = (el, text) => {if (el.textContent !== text) el.textContent = text;};
const element = (tag, name, parent) => Object.assign(parent.appendChild(document.createElement(tag)), {className: name});
function key(name, text, parent, act) {
  const button = Object.assign(element("button", name, parent), {type: "button", textContent: text});
  button.addEventListener("click", act);
  return button;
}
/** Resolves when the looks are there. Without them the walk is plain, but it works. */
function loadLooks() {
  const link = Object.assign(document.createElement("link"), {rel: "stylesheet", href: new URL("../public/walk.css", import.meta.url).href});
  document.head.append(link);
  return new Promise(resolve => {link.onload = link.onerror = resolve;});
}

/**
 * page: {now, go, close}, see departure-lead.mjs; go() resolves to true if it has failed. frame(): the card covers more or less of the picture.
 * deck: the element around the picture. from: where the walk was left in an earlier visit, see left.
 */
export async function createWalk({getState, page, deck, from}) {
  await loadLooks();
  const place = document.getElementById("timeBox");
  let at = Math.max(0, stopOf(from)), begun = !!from, finished = from === DONE, flight = getState(); // the stop, once it has begun; the user has left the last stop; the aircraft all this belongs to
  let going = null, failed = null, offered = false, fled = false, covers = [0, 0]; // going: {view, left} until the picture gets there; failed: the same, it does not
  const offer = Object.assign(document.createElement("button"), {type: "button", id: "walkOffer", className: "wait-chip walk-offer", hidden: true});
  offer.addEventListener("click", start);
  const card = Object.assign(document.createElement("div"), {id: "walkCard", className: "card walk-card", hidden: true});
  card.setAttribute("role", "region");
  card.setAttribute("aria-label", "繞機檢查");
  place.before(offer, card);
  const words = element("div", "walk-words", card), head = element("p", "walk-head", words), name = element("strong", "", head), count = element("span", "", head);
  words.setAttribute("aria-live", "polite");
  const looks = element("p", "walk-looks", words), list = element("ul", "walk-now", card), none = element("p", "walk-none", card);
  const keys = element("div", "walk-keys", card);
  const before = key("quiet", "上一站", keys, () => goTo(at - 1)), leave = key("quiet", "回座艙", keys, goBack), next = key("solid", "下一站", keys, () => goTo(failed ? at : at + 1));
  const rows = [];

  function goTo(stop) {
    at = Math.max(0, Math.min(LAST, stop));
    begun = true;
    const view = viewAt(at), {view: left} = page.now();
    failed = null;
    if (view !== left) {
      const trip = going = {view, left};
      void Promise.resolve(page.go(view)).then(isLost => {
        if (!isLost || going !== trip) return;
        failed = trip;
        going = null;
        render();
      });
    }
    render();
  }
  /** Something else has a button that is due: then that one is the main button, not one of the walk. */
  const isDue = () => [...deck.querySelectorAll("#coachGo,#departBar .solid")].some(button => button.offsetHeight);
  function start() {
    if (finished) {at = 0; finished = false;}
    if (page.now().panel) page.close();
    goTo(at);
    next.focus({preventScroll: true});
  }
  function goBack() {
    const {view} = page.now();
    going = failed = null;
    // The button of the page knows the seat, also when the walk began from another outside view. Who has not left yet stays.
    if (isOutside(view)) document.getElementById("placeButton").click();
    else page.go(view);
    render();
  }
  function putLines(now) {
    now.forEach(({what, how, open}, i) => {
      const row = rows[i] ||= (() => {const item = element("li", "", list); return {item, what: element("span", "", item), how: element("b", "", item)};})();
      row.item.hidden = false;
      row.item.classList.toggle("is-open", open);
      put(row.what, what); put(row.how, how);
    });
    for (const row of rows.slice(now.length)) row.item.hidden = true;
  }
  /** [right, bottom] in CSS pixels, only at a stop: the flight deck stays where it is. */
  const covered = () => {
    const box = deck.getBoundingClientRect(), {left, top, height} = card.getBoundingClientRect();
    if (!height || stopOf(page.now().view) < 0) return [0, 0];
    return box.width > box.height ? [Math.round(asideFor(left - box.left, box.width, box.height)), 0] : [0, Math.round(liftFor(top - box.top, box.height))];
  };
  function render() {
    show();
    if (covered().some((px, i) => px !== covers[i])) page.frame();
  }
  function show() {
    const s = getState(), {view, panel} = page.now(), parked = s.departure.stage === "parked", stop = stopOf(view);
    if (going && view !== going.left) going = null; // it is there, or the user has gone somewhere else
    if (failed && view !== failed.left) failed = null;
    if (s !== flight) {flight = s; at = 0; begun = finished = false; going = failed = null;} // another one
    if (!going && stop >= 0) {at = stop; begun = true;} // also when 看機外 leads back to where the walk was left
    if (!going && stop < 0 && begun && at === LAST) finished = true;
    const here = parked && begun && !finished && (!!going || !!failed || stop >= 0);
    // These places are for an aircraft that stands: one that leaves is watched from farther away.
    if (parked) fled = false;
    else if (stop >= 0 && !fled) {fled = true; page.go(AFAR);}
    card.hidden = !here || !!panel;
    offer.hidden = !offered || here || finished || !!panel;
    if (!offer.hidden) put(offer, begun ? "繼續繞機 " + (at + 1) + "／" + STOP_COUNT : "等的時候：繞機檢查");
    if (card.hidden) return;
    const text = stopText(s, at), isFar = !!going && stopOf(going.left) < 0; // nothing of it is in the picture yet
    put(name, text.name); put(count, at + 1 + "／" + STOP_COUNT);
    put(looks, failed ? "機外的畫面沒有載入，還走不過去。請確認網路，再試一次。" : isFar ? "正在走過去……" : text.looks);
    list.hidden = !!failed;
    putLines(text.now);
    none.hidden = !text.none || !!failed;
    put(none, "這裡沒有做：" + text.none + (text.note && "。" + text.note));
    before.hidden = at === 0 || !!failed;
    next.hidden = at === LAST && !failed;
    put(next, failed ? "再試一次" : "下一站");
    const main = isDue() ? "quiet" : "solid";
    next.className = main;
    leave.className = next.hidden ? main : "quiet";
    next.setAttribute("aria-label", failed ? "再試一次" : "下一站" + (at < LAST ? "：" + nameAt(at + 1) : ""));
  }
  return {
    start, goBack,
    /** The card is on the page. */
    get isOpen() {return card.offsetHeight > 0;},
    /** Where the walk goes on: the view of a stop, "done", or null if it has not begun. */
    get left() {return !begun ? null : finished ? DONE : viewAt(at);},
    /** What the interface covers, see insets() in ui.mjs, with what the card takes. */
    room(insets) {
      covers = covered();
      const [right, bottom] = covers;
      return {...insets, right: Math.max(right, insets.right), bottom: Math.max(bottom, insets.bottom)};
    },
    /** offered: there is time for it now, see waiting.mjs. */
    update(now) {({offered} = now); render();}
  };
}
