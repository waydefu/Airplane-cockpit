// SPDX-License-Identifier: GPL-2.0-only
// The look of the tablet: one layout for every page, so that pages are nothing but lists of rows. Laid out on 1024 x 768.
// What is painted and what can be touched come from the same numbers. No three.js, no DOM.
//
// view: {tabs: [{id, title, current, now}], title, note, part, titles, dark, rows: [{label, value, tone, done, mark, share, go, touch}]}
//   now    a dot: this tab leads back to what belongs to the present phase of the flight
//   done   true ticked, false open, undefined no box          tone   green | amber | act (what to do next) | "" colour of the value
//   mark   a symbol in the place of the box, see tablet-marks-logic.mjs          share   0 to 1: a bar along the foot of the row
//   go     where a touch on the row leads to, or nothing          touch   what it does instead, see touchTablet() in tablet-rules-logic.mjs
import {createPen} from "./displays-pen-logic.mjs";
import {paintMark} from "./tablet-marks-logic.mjs";

/** What a row says when there is nothing to tell. */
export const NO_DATA = "沒有資料";
/** kg in tonnes with one decimal, as every page writes them. */
export const tons = kg => (Math.round(kg / 100) / 10).toFixed(1);

export const TABLET = Object.freeze([1024, 768]);
// Tabs, heading and rows are nearly equal in height, so that a finger finds the smallest of them as easily as the others.
const BAR = 110, HEAD = 108, ROW = 110, SIDE = 30, ARROW = 180, RIM = 7;
// A tab is as wide as its name and some air, never narrower than a finger needs; what is left over is shared out.
const TAB_LETTER = 42, TAB_AIR = 38, CLOCK = 126, MOST_AIR = 60;
export const ROWS = 5;
/** Size of the note's letters; it has to fit between the arrows. */
export const NOTE = 32, NOTE_ROOM = TABLET[0] - 2 * ARROW;
// Quiet colours of one family; each has one meaning. name: what a value belongs to, a step below the value.
// After dark the app changes to its night colours, as such apps do.
export const DAY = {body: "#11171b", bar: "#1b2328", raised: "#263037", now: "#182127", line: "#2f3a42", text: "#e3e7e8", name: "#ccd4d8", soft: "#acb8bf", faint: "#7b8992",
  green: "#8ccfa3", ticked: "#2f4c3e", amber: "#dcab62", accent: "#82b4cc", edge: "#05070a"};
export const NIGHT = {...DAY, body: "#0d1215", bar: "#151b1f", raised: "#1e272c", now: "#131a1f", line: "#263036", text: "#dfe4e5", name: "#c8d0d4", soft: "#aeb9c0"};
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
  if (row?.touch) return {title: row.label, ...row.touch};
  return row?.go ? {go: row.go, title: row.label} : null;
}

// Letters of the app: B612 for figures and Latin, the font of the device for Chinese; hierarchy by weight and colour.
const FONTS = 'B612, "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC", sans-serif';
function printer(c, trace) {
  c.textBaseline = "middle";
  return (value, x, y, size, color, align = "left", weight = 400) => {
    trace?.push({text: value, color});
    c.font = weight + " " + size + "px " + FONTS;
    c.textAlign = align; c.fillStyle = color; c.fillText(value, x, y);
  };
}
function stroke(c, color, width, ...points) {
  c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = "round"; c.beginPath();
  for (let i = 0; i < points.length; i += 2) if (i) c.lineTo(points[i], points[i + 1]); else c.moveTo(points[i], points[i + 1]);
  c.stroke();
}
function plate(c, x, y, w, h, r, color) { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
function tick(c, ink, x, y, done) {
  if (done) {
    plate(c, x - 20, y - 20, 40, 40, 7, ink.ticked);
    stroke(c, ink.green, 4.5, x - 10, y + 1, x - 3, y + 9, x + 11, y - 9);
    return;
  }
  c.strokeStyle = ink.faint; c.lineWidth = 2.5; c.beginPath(); c.roundRect(x - 19, y - 19, 38, 38, 7); c.stroke();
}
/** The rim of the panel that never lights up lies over the edge of the picture. Four bars: one path around it all takes much longer. */
function rim(c, color) {
  c.fillStyle = color;
  c.fillRect(0, 0, 1024, RIM); c.fillRect(0, 768 - RIM, 1024, RIM); c.fillRect(0, 0, RIM, 768); c.fillRect(1024 - RIM, 0, RIM, 768);
}

function paintBar(pen, words, ink, view) {
  const {c} = pen;
  c.fillStyle = ink.bar; c.fillRect(0, 0, 1024, BAR);
  c.fillStyle = ink.line; c.fillRect(0, BAR - 2, 1024, 2);
  const places = tabPlaces(view.tabs), last = places.at(-1);
  view.tabs.forEach(({title, current, now}, i) => {
    const middle = places[i].x + places[i].w / 2, wide = [...title].length * 40;
    words(title, middle, BAR / 2 + 3, 40, current ? ink.text : ink.soft, "center", current ? 700 : 400);
    if (current) plate(c, middle - wide / 2, BAR - 7, wide, 5, 2, ink.accent); // as wide as the word
    if (now) pen.arc(middle, BAR - 20, 3, 0, Math.PI * 2, ink.accent, 6);
  });
  words(view.time, (last.x + last.w + CLOSE.x) / 2, BAR / 2 + 4, 34, ink.soft, "center");
  plate(c, CLOSE.x + 6, 24, CLOSE.w - 22, BAR - 50, 9, ink.raised);
  words("關閉", CLOSE.x + CLOSE.w / 2 - 5, BAR / 2 + 1, 34, ink.text, "center");
}
function paintHead(c, words, ink, view) {
  const [name, count] = view.title.split(/(?=（)/), y = BAR + 36;
  words(name, count ? 512 - 46 : 512, y, 40, ink.text, "center", 700);
  if (count) words(count.slice(1, -1), 512 - 46 + [...name].length * 20 + 18, y + 2, 32, ink.soft);
  words(view.note, 512, BAR + 82, NOTE, ink.soft, "center");
  for (const [r, part, side] of [[BACK, view.part - 1, -1], [NEXT, view.part + 1, 1]]) {
    if (view.titles[part] === undefined) continue;
    const x = r.x + r.w / 2 + side * 22, middle = r.y + r.h / 2;
    plate(c, x - 48, middle - 36, 96, 72, 12, ink.raised);
    stroke(c, ink.text, 4.5, x - side * 6, middle - 14, x + side * 8, middle, x - side * 6, middle + 14);
  }
}
function paintRow(pen, words, ink, row, y, isNow) {
  const {c} = pen, middle = y + ROW / 2, boxed = row.done !== undefined || !!row.mark, from = boxed ? SIDE + 74 : SIDE, leads = row.go || row.touch;
  // On a list the first thing that is still open stands out and what is done steps back; elsewhere the value matters.
  if (isNow) { c.fillStyle = ink.now; c.fillRect(0, y, 1024, ROW); plate(c, 7, y + 22, 5, ROW - 44, 2, ink.accent); }
  if (row.mark) paintMark(pen, row.mark, SIDE + 28, middle, row.tone === "amber" ? ink.amber : ink.accent);
  else if (boxed) tick(c, ink, SIDE + 28, middle, row.done);
  words(row.label, from, middle + 1, 40, row.done ? ink.soft : row.done === false ? ink.text : ink.name, "left", isNow ? 700 : 400);
  const value = row.done ? ink.soft : {green: ink.green, amber: ink.amber, act: ink.accent}[row.tone] || (row.done === false && !isNow ? ink.soft : ink.text);
  words(row.value, 1024 - (leads ? 76 : SIDE + 8), middle + 1, 36, value, "right");
  if (row.share !== undefined) {
    const x = SIDE, w = 1024 - 2 * SIDE, at = y + ROW - 15;
    plate(c, x, at, w, 5, 2, ink.raised); plate(c, x, at, w * row.share, 5, 2, row.tone === "amber" ? ink.amber : ink.green);
  }
  if (leads) stroke(c, ink.faint, 3.5, 1024 - 50, middle - 11, 1024 - 39, middle, 1024 - 50, middle + 11);
}
/** c: a 2D context scaled to 1024 x 768. trace: a list that gets every text with its colour, for tests. */
export function paintTablet(c, view, trace) {
  const ink = view.dark ? NIGHT : DAY, pen = createPen(c), words = printer(c, trace), rows = view.rows.slice(0, ROWS), now = rows.findIndex(row => row.done === false);
  c.fillStyle = ink.body; c.fillRect(0, 0, 1024, 768);
  paintBar(pen, words, ink, view);
  paintHead(c, words, ink, view);
  rows.forEach((row, i) => paintRow(pen, words, ink, row, rowAt(i).y, i === now));
  // Lines between the rows begin at the label, the first one at the edge.
  c.fillStyle = ink.line;
  rows.forEach((row, i) => { const x = !i ? 0 : row.done === undefined && !row.mark ? SIDE : SIDE + 74; c.fillRect(x, rowAt(i).y - 1, 1024 - x, 2); });
  rim(c, ink.edge);
}
/** Asleep: a dim clock and how to go on. */
export function paintAsleep(c, time, trace) {
  const words = printer(c, trace);
  c.fillStyle = "#07090b"; c.fillRect(0, 0, 1024, 768);
  words(time, 512, 330, 150, "#59646b", "center");
  words("點一下開啟", 512, 480, 50, "#7b868d", "center");
}
