// SPDX-License-Identifier: GPL-2.0-only
// Clock on the main panel. The glass of the model is printed "UTC", so UTC it is; it agrees with the system display.
// The stopwatch and the elapsed time are not simulated: their windows stay empty, as on a clock at rest.
import {hasDc} from "./electrical-logic.mjs";
import {COLORS as C} from "./displays-pen-logic.mjs";

const AT = [.18, .49, .80]; // hours, minutes, seconds: above the letters printed on the glass

export const CLOCK = {
  id: "clock", on: true, name: "時鐘", size: [176, 216],
  places: [{part: "clock_display", lift: .001, corners: [[-.5574, .2243, -.1359], [-.5574, .2244, -.1843], [-.5404, .1675, -.1843], [-.5404, .1675, -.136]]}],
  lit: hasDc, back: "#020303", // as black as the print around the windows
  fields: [["utc", s => s.scene?.timeText || ""]],
  paint(p, m) {
    if (!m.utc) return;
    [...m.utc.split(":"), "00"].forEach((digits, i) => p.segments(digits, AT[i] * 176, 112, i === 2 ? 21 : 28, C.clock));
    p.text(":", .335 * 176, 112, 16, C.clock, .5);
  },
  tell: s => "世界協調時間（UTC）" + (s.scene?.timeText || "未知") + "，台北時間要加 8 小時。跟著「場景」的時間，不會自己走動；碼表 CHR 與 ET 尚未實作"
};
