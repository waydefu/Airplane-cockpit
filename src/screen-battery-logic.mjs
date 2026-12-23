// SPDX-License-Identifier: GPL-2.0-only
// The two battery voltage windows of the overhead panel. They are wired to the batteries themselves and can be read with
// both buttons OFF.
import {batteryVolts} from "./electrical-logic.mjs";
import {COLORS as C} from "./displays-pen-logic.mjs";

const windowOf = (i, part, corners) => ({
  id: "battery" + (i + 1), on: true, name: "BAT " + (i + 1) + " 電壓", size: [112, 48],
  places: [{part, lift: .001, corners}],
  lit: () => true,
  fields: [["volts", s => batteryVolts(s, i)]],
  paint(p, m) { p.segments(m.volts.toFixed(1), 46, 24, 25, C.green); p.text("V", 90, 29.5, 13.5, C.green); },
  tell: s => batteryVolts(s, i).toFixed(1) + " V（示意數值）。直接量電池，按鍵在 OFF 也看得到；真機正常為 25 到 31 V"
});

export const BATTERY_WINDOWS = [
  windowOf(0, "batt_voltage.canvas.L", [[.1211, 1.0077, .0707], [.1211, 1.0077, .0375], [.1079, 1.0025, .0375], [.1079, 1.0026, .0707]]),
  windowOf(1, "batt_voltage.canvas.R", [[.1211, 1.0077, -.0174], [.1211, 1.0078, -.0506], [.1079, 1.0026, -.0506], [.1079, 1.0026, -.0174]])
];
