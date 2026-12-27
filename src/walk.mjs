// SPDX-License-Identifier: GPL-2.0-only
// The walk-round on the page: a small button that offers it while the guide waits, and the card that goes with the pictures. Where the walk stops is in
// walk-views.mjs, what is said there in walk-logic.mjs. It only looks: nothing on the aircraft changes, and it can be left at any stop and taken up again.
import {isOutside} from "./views-outside.mjs";
import {STOP_COUNT, nameAt, stopOf, stopText, viewAt} from "./walk-logic.mjs";

const LOOK_MS = 200; // how often it is looked whether the picture has got there; the first one has to be downloaded
const LAST = STOP_COUNT - 1;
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

/** page: {now, go, close}, see departure-lead.mjs. deck: the element around the picture. */
export async function createWalk({getState, page, deck}) {
  await loadLooks();
  const place = document.getElementById("timeBox");
  let at = 0, begun = false, finished = false, flight = null; // the stop, once it has begun; the user has left the last stop; the aircraft all this belongs to
  let going = null, offered = false, fled = false; // going: {view, left} until the picture gets there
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
  const before = key("quiet", "上一站", keys, () => goTo(at - 1)), leave = key("quiet", "回座艙", keys, goBack), next = key("solid", "下一站", keys, () => goTo(at + 1));
  const rows = [];

  function goTo(stop) {
    at = Math.max(0, Math.min(LAST, stop));
    begun = true;
    const view = viewAt(at), {view: left} = page.now();
    if (view !== left) {
      going = {view, left};
      page.go(view);
      watch();
    }
    render();
  }
  /** Something else has a button that is due: then that one is the main button, not one of the walk. */
  const isDue = () => [...deck.querySelectorAll("#coachGo,#departBar .solid")].some(button => button.offsetHeight);
  /** The picture follows when it is ready; nobody tells. */
  function watch() {
    if (!going) return;
    render();
    setTimeout(watch, LOOK_MS);
  }
  function start() {
    if (finished) {at = 0; finished = false;}
    if (page.now().panel) page.close();
    goTo(at);
    next.focus({preventScroll: true});
  }
  function goBack() {
    const {view} = page.now();
    going = null;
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
  function render() {
    const s = getState(), {view, panel} = page.now(), parked = s.departure.stage === "parked", stop = stopOf(view);
    if (going && view !== going.left) going = null; // it is there, or the user has gone somewhere else
    if (s !== flight) {flight = s; at = 0; begun = finished = false;} // another one
    if (!going && stop >= 0) {at = stop; begun = true;} // also when 看機外 leads back to where the walk was left
    if (!going && stop < 0 && begun && at === LAST) finished = true;
    const here = parked && begun && !finished && (!!going || stop >= 0);
    // These places are for an aircraft that stands: one that leaves is watched from farther away.
    if (parked) fled = false;
    else if (stop >= 0 && !fled) {fled = true; page.go(AFAR);}
    card.hidden = !here || !!panel;
    offer.hidden = !offered || here || finished || !!panel;
    if (!offer.hidden) put(offer, begun ? "繼續繞機 " + (at + 1) + "／" + STOP_COUNT : "等的時候：繞機檢查");
    if (card.hidden) return;
    const text = stopText(s, at);
    put(name, text.name); put(count, at + 1 + "／" + STOP_COUNT);
    put(looks, going && stopOf(going.left) < 0 ? "正在走過去……" : text.looks);
    putLines(text.now);
    none.hidden = !text.none;
    put(none, "這裡沒有做：" + text.none);
    before.hidden = at === 0;
    next.hidden = at === LAST;
    const main = isDue() ? "quiet" : "solid";
    next.className = main;
    leave.className = at === LAST ? main : "quiet";
    next.setAttribute("aria-label", "下一站" + (at < LAST ? "：" + nameAt(at + 1) : ""));
  }
  return {
    start,
    /** offered: there is time for it now, see waiting.mjs. */
    update(now) {({offered} = now); render();}
  };
}
