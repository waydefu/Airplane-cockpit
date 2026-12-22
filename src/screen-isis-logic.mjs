// SPDX-License-Identifier: GPL-2.0-only
// Standby instrument (ISIS) in the middle of the main panel. On battery power it first prepares itself; the rules for
// that are in standby-logic.mjs. Drawn on a grid of 256 x 240.
import {hasDc} from "./electrical-logic.mjs";
import {COLORS as C, textWidth} from "./displays-pen-logic.mjs";
import {ISIS_INIT_SECONDS, isisReady, isisSecondsLeft} from "./standby-logic.mjs";

const LOWEST_KT = 30; // a parked aircraft reads the lowest value of the scale
const elevation = s => Number.isFinite(s.scene?.elevationFt) ? Math.round(s.scene.elevationFt) : null;
function boxed(p, value, x, y, size) {
  const w = textWidth(value, size) + 14;
  p.box(x - w / 2, y - size, w, size * 2, C.yellow, 2.5, "#000");
  p.text(value, x, y, size, C.yellow, .5);
}

function preparing(p) {
  boxed(p, "SPD", 40, 96, 17);
  boxed(p, "ATT", 124, 96, 21);
  boxed(p, "ALT", 212, 96, 17);
  boxed(p, "INIT " + ISIS_INIT_SECONDS + " S", 124, 168, 19);
}
function horizon(p, cx, cy) {
  const {c, line, poly, box} = p, top = 26, bottom = 194, k = 4.2;
  p.clip(cx - 60, top, 120, bottom - top, () => {
    c.fillStyle = C.sky; c.fillRect(cx - 60, top, 120, cy - top);
    c.fillStyle = C.ground; c.fillRect(cx - 60, cy, 120, bottom - cy);
    line(C.white, 2, cx - 60, cy, cx + 60, cy);
    for (let degrees = 5; degrees <= 20; degrees += 5) for (const side of [-1, 1]) {
      const y = cy + side * degrees * k, w = degrees % 10 ? 9 : 22;
      line(C.white, 2, cx - w, y, cx + w, y);
      if (degrees % 10 === 0) p.text(degrees, cx + w + 5, y, 11, C.white);
    }
  });
  poly([cx, top + 2, cx - 7, top + 14, cx + 7, top + 14], C.yellow);
  for (const side of [-1, 1]) poly([cx + side * 52, cy - 3, cx + side * 26, cy - 3, cx + side * 26, cy + 12, cx + side * 32, cy + 12, cx + side * 32, cy + 3, cx + side * 52, cy + 3], "#000", C.yellow, 2);
  box(cx - 3, cy - 3, 6, 6, C.yellow, 2, "#000");
}
function speed(p, cy) {
  const {line, text, poly} = p, k = 1.75;
  p.clip(0, 26, 62, 168, () => {
    for (let v = LOWEST_KT; v <= LOWEST_KT + 60; v += 10) {
      const y = cy - (v - LOWEST_KT) * k;
      line(C.white, 2, v % 20 ? 49 : 44, y, 56, y);
      if (v % 20 === 0) text(v, 38, y, 14, C.white, 1);
    }
    line(C.white, 2, 56, 26, 56, cy);
  });
  poly([46, cy, 60, cy - 7, 60, cy + 7], C.yellow);
}
function altitude(p, cy, feet) {
  const {line, text} = p, k = .16, x = 192;
  p.clip(x, 26, 64, 168, () => {
    for (let v = Math.ceil((feet - 550) / 100) * 100; v <= feet + 550; v += 100) {
      const y = cy - (v - feet) * k;
      line(C.white, 2, x, y, x + (v % 500 ? 5 : 9), y);
      if (v % 500 === 0 && Math.abs(v - feet) > 90) text(String(Math.abs(v) / 100).padStart(3, "0"), x + 17, y, 13, C.white);
    }
    line(C.white, 2, x, 26, x, 194);
  });
  p.box(x + 5, cy - 15, 58, 30, C.yellow, 2.5, "#000");
  text(Math.round(feet / 20) * 20, x + 58, cy, 18, C.green, 1);
}

export const ISIS = {
  id: "isis", on: true, name: "備用儀表（ISIS）", size: [256, 240],
  // The model has its own dark glass 1.1 mm in front of this node.
  places: [{part: "iesi_screen", lift: .0018, corners: [[-.5579, .2297, .1679], [-.5579, .2297, .1053], [-.5412, .1735, .1053], [-.5412, .1735, .1679]]}],
  lit: hasDc,
  fields: [["ready", isisReady], ["elevation", elevation]],
  paint(p, m) {
    if (!m.ready) { preparing(p); return; }
    horizon(p, 124, 110); speed(p, 110);
    if (m.elevation !== null) altitude(p, 110, m.elevation); else boxed(p, "ALT", 212, 110, 17);
    // Neither the pressure setting nor the Mach number is simulated.
    p.text("XX", 124, 216, 16, C.amber, .5);
  },
  tell: s => !isisReady(s) ? "初始化中，還要 " + isisSecondsLeft(s) + " 秒"
    : "姿態水平，速度低於 30 節，高度 " + (elevation(s) ?? "未知") + " 呎。氣壓設定尚未實作，以琥珀色 XX 表示"
};
