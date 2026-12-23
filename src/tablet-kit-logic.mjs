// SPDX-License-Identifier: GPL-2.0-only
// The look of the tablet: one layout for every page, so that pages are nothing but lists of rows. Laid out on 1024 x 768.
// What is painted and what can be touched come from the same numbers. No three.js, no DOM.
//
// view: {tabs: [{id, title, current}], title, note, part, parts, dark, rows: [{label, value, tone, done, go}]}
//   done   true ticked, false open, undefined no box          tone   green | amber | "" colour of the value
//   go     what a touch on the row asks for, or nothing

export const TABLET = Object.freeze([1024, 768]);
// Tabs, heading and rows are nearly equal in height, so that a finger finds the smallest of them as easily as the others.
const BAR = 110, HEAD = 108, ROW = 110, TAB = 186, SIDE = 30, ARROW = 180, RIM = 7;
export const ROWS = 5;
/** Size of the note's letters; it has to fit between the arrows. */
export const NOTE = 32, NOTE_ROOM = TABLET[0] - 2 * ARROW;
// Quiet colours of one family; each has one meaning. After dark the app changes to its night colours, as such apps do.
export const DAY = {body: "#11171b", bar: "#1b2328", raised: "#263037", now: "#182127", line: "#2f3a42", text: "#e3e7e8", soft: "#acb8bf", faint: "#7b8992",
  green: "#8ccfa3", ticked: "#2f4c3e", amber: "#dcab62", accent: "#82b4cc", edge: "#05070a"};
export const NIGHT = {...DAY, body: "#0d1215", bar: "#151b1f", raised: "#1e272c", now: "#131a1f", line: "#263036", text: "#d3d8d9", soft: "#9ba7ae"};
const CLOSE = {x: 1024 - 148, y: 0, w: 148, h: BAR}, BACK = {x: 0, y: BAR, w: ARROW, h: HEAD}, NEXT = {x: 1024 - ARROW, y: BAR, w: ARROW, h: HEAD};
const tabAt = i => ({x: i * TAB, y: 0, w: TAB, h: BAR});
const rowAt = i => ({x: 0, y: BAR + HEAD + i * ROW, w: 1024, h: ROW});
const inside = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** What a touch at (x, y) asks for: a touch of tablet-rules-logic.mjs, {go}, or null. */
export function touchAt(view, x, y) {
  if (inside(CLOSE, x, y)) return {sleep: true};
  const tab = view.tabs.find((_, i) => inside(tabAt(i), x, y));
  if (tab) return {page: tab.id, title: tab.title};
  for (const [place, step] of [[BACK, -1], [NEXT, 1]]) {
    const part = view.part + step;
    if (view.titles[part] !== undefined && inside(place, x, y)) return {part, title: view.titles[part]};
  }
  const row = view.rows.slice(0, ROWS).find((_, i) => inside(rowAt(i), x, y));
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

function paintBar(c, words, ink, view) {
  c.fillStyle = ink.bar; c.fillRect(0, 0, 1024, BAR);
  c.fillStyle = ink.line; c.fillRect(0, BAR - 2, 1024, 2);
  view.tabs.forEach(({title, current}, i) => {
    const middle = i * TAB + TAB / 2, wide = [...title].length * 40;
    words(title, middle, BAR / 2 + 3, 40, current ? ink.text : ink.soft, "center", current ? 700 : 400);
    if (current) plate(c, middle - wide / 2, BAR - 7, wide, 5, 2, ink.accent); // as wide as the word
  });
  words(view.time, (view.tabs.length * TAB + CLOSE.x) / 2 + 2, BAR / 2 + 4, 34, ink.soft, "center");
  plate(c, CLOSE.x + 10, 24, CLOSE.w - 34, BAR - 50, 9, ink.raised);
  words("關閉", CLOSE.x + CLOSE.w / 2 - 7, BAR / 2 + 1, 34, ink.text, "center");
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
function paintRow(c, words, ink, row, y, isNow) {
  const middle = y + ROW / 2, boxed = row.done !== undefined, from = boxed ? SIDE + 74 : SIDE;
  // On a list the first thing that is still open stands out and what is done steps back; elsewhere the value matters.
  if (isNow) { c.fillStyle = ink.now; c.fillRect(0, y, 1024, ROW); plate(c, 7, y + 22, 5, ROW - 44, 2, ink.accent); }
  if (boxed) tick(c, ink, SIDE + 28, middle, row.done);
  words(row.label, from, middle + 1, 40, row.done === false ? ink.text : ink.soft, "left", isNow ? 700 : 400);
  const value = row.done ? ink.soft : {green: ink.green, amber: ink.amber}[row.tone] || (boxed && !isNow ? ink.soft : ink.text);
  words(row.value, 1024 - (row.go ? 76 : SIDE + 8), middle + 1, 36, value, "right");
  if (row.go) stroke(c, ink.faint, 3.5, 1024 - 50, middle - 11, 1024 - 39, middle, 1024 - 50, middle + 11);
}
/** c: a 2D context scaled to 1024 x 768. trace: a list that gets every text with its colour, for tests. */
export function paintTablet(c, view, trace) {
  const ink = view.dark ? NIGHT : DAY, words = printer(c, trace), rows = view.rows.slice(0, ROWS), now = rows.findIndex(row => row.done === false);
  c.fillStyle = ink.body; c.fillRect(0, 0, 1024, 768);
  paintBar(c, words, ink, view);
  paintHead(c, words, ink, view);
  rows.forEach((row, i) => paintRow(c, words, ink, row, rowAt(i).y, i === now));
  // Lines between the rows begin at the label, the first one at the edge.
  c.fillStyle = ink.line;
  rows.forEach((row, i) => { const x = !i ? 0 : row.done === undefined ? SIDE : SIDE + 74; c.fillRect(x, rowAt(i).y - 1, 1024 - x, 2); });
  rim(c, ink.edge);
}
/** Asleep: a dim clock and how to go on. */
export function paintAsleep(c, time, trace) {
  const words = printer(c, trace);
  c.fillStyle = "#07090b"; c.fillRect(0, 0, 1024, 768);
  words(time, 512, 330, 150, "#59646b", "center");
  words("點一下開啟", 512, 480, 50, "#7b868d", "center");
}
