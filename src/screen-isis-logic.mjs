// SPDX-License-Identifier: GPL-2.0-only
// Standby instrument (ISIS) in the middle of the main panel. On battery power it first prepares itself; the rules for
// that are in standby-logic.mjs. Drawn on a grid of 256 x 240.
// Speed, height and attitude are those of the movement, as on the main displays.
import {hasDc} from "./electrical-logic.mjs";
import {flightData} from "./flight-data-logic.mjs";
import {COLORS as C, textWidth} from "./displays-pen-logic.mjs";
import {ISIS_INIT_SECONDS, isisReady, isisSecondsLeft} from "./standby-logic.mjs";

const LOWEST_KT = 30; // a parked aircraft reads the lowest value of the scale
const data = {};
/** Rounded, so that not every step of the movement asks for a new picture; null for what is no number. */
const reading = (name, size) => s => {
  const value = flightData(s, data)[name];
  return Number.isFinite(value) ? Math.round(value / size) * size || 0 : null;
};
const airspeed = reading("ias", 1), feet = reading("alt", 10), pitch = reading("pitch", .5), roll = reading("roll", .5);
const shownSpeed = s => airspeed(s) === null ? null : Math.max(LOWEST_KT, airspeed(s));
function boxed(p, value, x, y, size) {
  const w = textWidth(value, size) + 14;
  p.box(x - w / 2, y - size, w, size * 2, C.yellow, 2, C.well);
  p.text(value, x, y, size, C.yellow, .5);
}

function preparing(p) {
  boxed(p, "SPD", 40, 96, 17);
  boxed(p, "ATT", 124, 96, 21);
  boxed(p, "ALT", 212, 96, 17);
  boxed(p, "INIT " + ISIS_INIT_SECONDS + " S", 124, 168, 19);
}
function horizon(p, cx, cy, m) {
  const {c, line, marks, poly, box} = p, top = 26, bottom = 194, k = 4.2;
  p.clip(cx - 60, top, 120, bottom - top, () => {
    c.translate(cx, cy); c.rotate(-m.roll * Math.PI / 180); c.translate(0, m.pitch * k);
    p.half(C.sky, -160, 320, -134); p.half(C.ground, -160, 320, 134);
    line(C.white, 2, -160, 0, 160, 0);
    const long = [], short = [];
    for (let degrees = 5; degrees <= 30; degrees += 5) for (const side of [-1, 1]) {
      const y = side * degrees * k, w = degrees % 10 ? 9 : 22;
      (degrees % 10 ? short : long).push([-w, y, w, y]);
      if (degrees % 10 === 0) p.text(degrees, w + 5, y, 11.5, C.white, 0, .18);
    }
    marks(C.white, 1.4, short); marks(C.white, 1.8, long);
  });
  poly([cx, top + 2, cx - 7, top + 14, cx + 7, top + 14], C.yellow);
  for (const side of [-1, 1]) poly([cx + side * 52, cy - 3, cx + side * 26, cy - 3, cx + side * 26, cy + 12, cx + side * 32, cy + 12, cx + side * 32, cy + 3, cx + side * 52, cy + 3], C.well, C.yellow, 2);
  box(cx - 3, cy - 3, 6, 6, C.yellow, 2, C.well);
}
function speed(p, cy, knots) {
  const {marks, text, poly} = p, k = 1.75, long = [], short = [];
  p.clip(0, 26, 62, 168, () => {
    for (let v = Math.max(LOWEST_KT, Math.floor(knots / 10) * 10 - 60); v <= knots + 60; v += 10) {
      const y = cy - (v - knots) * k;
      (v % 20 ? short : long).push([v % 20 ? 49 : 44, y, 56, y]);
      if (v % 20 === 0) text(v, 38, y, 14, C.white, 1);
    }
    long.push([56, 26, 56, cy + (knots - LOWEST_KT) * k]);
    marks(C.scale, 1.4, short); marks(C.scale, 1.8, long);
  });
  poly([46, cy, 60, cy - 7, 60, cy + 7], C.yellow);
}
function altitude(p, cy, feet) {
  const {marks, text} = p, k = .16, x = 192, long = [[x, 26, x, 194]], short = [];
  p.clip(x, 26, 64, 168, () => {
    for (let v = Math.ceil((feet - 550) / 100) * 100; v <= feet + 550; v += 100) {
      const y = cy - (v - feet) * k;
      (v % 500 ? short : long).push([x, y, x + (v % 500 ? 5 : 9), y]);
      if (v % 500 === 0 && Math.abs(v - feet) > 90) text(String(Math.abs(v) / 100).padStart(3, "0"), x + 17, y, 13, C.white);
    }
    marks(C.scale, 1.4, short); marks(C.scale, 1.8, long);
  });
  p.box(x + 5, cy - 15, 58, 30, C.yellow, 2, C.well);
  const value = Math.round(feet / 20) * 20;
  text(value, x + 58, cy, Math.abs(value) < 1000 ? 18 : 13.8, C.green, 1);
}

export const ISIS = {
  id: "isis", on: true, name: "備用儀表（ISIS）", size: [256, 240],
  // The model has its own dark glass 1.1 mm in front of this node.
  places: [{part: "iesi_screen", lift: .0018, corners: [[-.5579, .2297, .1679], [-.5579, .2297, .1053], [-.5412, .1735, .1053], [-.5412, .1735, .1679]]}],
  lit: hasDc,
  fields: [["ready", isisReady], ["speed", shownSpeed], ["altitude", feet], ["pitch", pitch], ["roll", roll]],
  paint(p, m) {
    if (!m.ready) { preparing(p); return; }
    if (m.pitch !== null && m.roll !== null) horizon(p, 124, 110, m); else boxed(p, "ATT", 124, 110, 21);
    if (m.speed !== null) speed(p, 110, m.speed); else boxed(p, "SPD", 40, 110, 17);
    if (m.altitude !== null) altitude(p, 110, m.altitude); else boxed(p, "ALT", 212, 110, 17);
    // Neither the pressure setting nor the Mach number is simulated.
    p.text("XX", 124, 216, 16, C.amber, .5);
  },
  tell: s => !isisReady(s) ? "初始化中，還要 " + isisSecondsLeft(s) + " 秒"
    : (pitch(s) ? "機頭向上 " + pitch(s) + " 度" : "姿態水平") + "，速度" + (shownSpeed(s) > LOWEST_KT ? " " + shownSpeed(s) + " 節" : "低於 30 節") +
      "，高度 " + (feet(s) ?? "未知") + " 呎。氣壓設定尚未實作，以琥珀色 XX 表示"
};
