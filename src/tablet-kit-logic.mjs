// SPDX-License-Identifier: GPL-2.0-only
// The look of the tablet: one layout for every page, so that pages are nothing but lists of rows. Laid out on 1024 x 768.
// What is painted and what can be touched come from the same numbers. No three.js, no DOM.
//
// view: {tabs: [{id, title, current, now}], title, note, part, titles, rows: [{label, value, tone, done, mark, share, go}]}
//   now    a dot: this tab leads back to what belongs to the present phase of the flight
//   done   true ticked, false open, undefined no box          tone   green | amber | act (what to do next) | "" colour of the value
//   mark   a symbol in the place of the box, see tablet-marks-logic.mjs          share   0 to 1: a bar along the foot of the row
//   go     what a touch on the row asks for, or nothing
import {paintMark} from "./tablet-marks-logic.mjs";

/** What a row says when there is nothing to tell. */
export const NO_DATA = "沒有資料";
/** kg in tonnes with one decimal, as every page writes them. */
export const tons = kg => (Math.round(kg / 100) / 10).toFixed(1);

export const TABLET = Object.freeze([1024, 768]);
// Tabs, heading and rows are nearly equal in height, so that a finger finds the smallest of them as easily as the others.
const BAR = 110, HEAD = 108, ROW = 110, SIDE = 26, ARROW = 180;
// A tab is as wide as its name and some air, never narrower than a finger needs; what is left over is shared out.
const TAB_LETTER = 42, TAB_AIR = 38, CLOCK = 126, MOST_AIR = 60;
export const ROWS = 5;
/** Size of the note's letters; it has to fit between the arrows. */
export const NOTE = 32, NOTE_ROOM = TABLET[0] - 2 * ARROW;
const INK = {night: "#0b141b", plate: "#1c2b36", raised: "#2a3e4c", line: "#3b5162", text: "#eef3f5", soft: "#a9b8c2", green: "#5fdc7a", amber: "#ffb454", blue: "#5cc8f0"};
const CLOSE = {x: 1024 - 122, y: 0, w: 122, h: BAR}, BACK = {x: 0, y: BAR, w: ARROW, h: HEAD}, NEXT = {x: 1024 - ARROW, y: BAR, w: ARROW, h: HEAD};
/** Where the tabs are: [{x, y, w, h}]. Throws when there are more than fit: a page must not be lost without a word. */
export function tabPlaces(tabs) {
  const least = tabs.map(({title}) => [...title].length * TAB_LETTER + TAB_AIR), room = CLOSE.x - CLOCK - least.reduce((sum, w) => sum + w, 0);
  if (room < 0) throw new Error("平板的分頁列放不下 " + tabs.length + " 頁");
  const more = Math.min(MOST_AIR, room / tabs.length);
  let x = 0;
  return least.map(w => { const place = {x, y: 0, w: w + more, h: BAR}; x += place.w; return place; });
}
const rowAt = i => ({x: 0, y: BAR + HEAD + i * ROW, w: 1024, h: ROW});
const inside = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** What a touch at (x, y) asks for: a touch of tablet-rules-logic.mjs, {go}, or null. */
export function touchAt(view, x, y) {
  if (inside(CLOSE, x, y)) return {sleep: true};
  const places = tabPlaces(view.tabs), tab = view.tabs.find((_, i) => inside(places[i], x, y));
  if (tab) return {page: tab.id, title: tab.title};
  for (const [place, step] of [[BACK, -1], [NEXT, 1]]) {
    const part = view.part + step;
    if (view.titles[part] !== undefined && inside(place, x, y)) return {part, of: view.tabs.find(tab => tab.current)?.id, title: view.titles[part]};
  }
  const row = view.rows.slice(0, ROWS).find((_, i) => inside(rowAt(i), x, y));
  return row?.go ? {go: row.go, title: row.label} : null;
}

function tick(p, x, y, done) {
  p.box(x - 21, y - 21, 42, 42, done ? INK.green : INK.soft, 3.5, INK.night);
  if (done) p.line(INK.green, 6, x - 12, y + 1, x - 3, y + 11, x + 13, y - 11);
}
export function paintTablet(p, view) {
  const {c} = p, fill = (r, color) => { c.fillStyle = color; c.fillRect(r.x, r.y, r.w, r.h); };
  const words = (value, x, y, size, color, align) => p.zh(value, x, y, size, color, align);
  c.fillStyle = INK.night; c.fillRect(0, 0, 1024, 768);
  fill({x: 0, y: 0, w: 1024, h: BAR}, INK.plate);
  const places = tabPlaces(view.tabs), last = places.at(-1);
  view.tabs.forEach((tab, i) => {
    const r = places[i];
    if (tab.current) { fill(r, INK.night); fill({...r, h: 8}, INK.blue); }
    words(tab.title, r.x + r.w / 2, BAR / 2 + 4, TAB_LETTER, tab.current ? INK.text : INK.soft, "center");
    if (tab.now) p.arc(r.x + r.w / 2, BAR - 14, 3.5, 0, Math.PI * 2, INK.blue, 7);
  });
  words(view.time, (last.x + last.w + CLOSE.x) / 2, BAR / 2 + 4, 38, INK.soft, "center");
  p.line(INK.line, 2, CLOSE.x, 24, CLOSE.x, BAR - 24);
  words("關閉", CLOSE.x + CLOSE.w / 2, BAR / 2 + 4, 38, INK.text, "center");

  words(view.title, 512, BAR + 33, 40, INK.text, "center");
  words(view.note, 512, BAR + 81, NOTE, INK.soft, "center");
  for (const [r, part, side] of [[BACK, view.part - 1, -1], [NEXT, view.part + 1, 1]]) {
    if (view.titles[part] === undefined) continue;
    const x = r.x + r.w / 2 + side * 13, y = r.y + r.h / 2;
    fill({x: r.x + (side < 0 ? 14 : 40), y: r.y + 12, w: r.w - 54, h: r.h - 24}, INK.raised);
    p.line(INK.text, 6, x - side * 9, y - 18, x + side * 10, y, x - side * 9, y + 18);
  }
  view.rows.slice(0, ROWS).forEach((row, i) => {
    const r = rowAt(i), y = r.y + r.h / 2, boxed = row.done !== undefined || !!row.mark, right = 1024 - (row.go ? 72 : SIDE);
    p.line(INK.line, 2, 0, r.y, 1024, r.y);
    if (row.mark) paintMark(p, row.mark, SIDE + 26, y, row.tone === "amber" ? INK.amber : INK.blue);
    else if (boxed) tick(p, SIDE + 26, y, row.done);
    words(row.label, boxed ? SIDE + 74 : SIDE, y, 40, INK.text);
    words(row.value, right, y, 36, {green: INK.green, amber: INK.amber, act: INK.blue}[row.tone] || INK.soft, "right");
    if (row.share !== undefined) {
      const bar = {x: SIDE, y: r.y + ROW - 14, w: 1024 - 2 * SIDE, h: 5};
      fill(bar, INK.raised); fill({...bar, w: bar.w * row.share}, row.tone === "amber" ? INK.amber : INK.green);
    }
    if (row.go) p.line(INK.soft, 4, 1024 - 46, y - 13, 1024 - 32, y, 1024 - 46, y + 13);
  });
}
/** Asleep: a dim clock and how to go on. */
export function paintAsleep(p, time) {
  p.c.fillStyle = "#020304"; p.c.fillRect(0, 0, 1024, 768);
  p.zh(time, 512, 330, 150, "#4c5a64", "center");
  p.zh("點一下開啟", 512, 480, 54, "#66757f", "center");
}
