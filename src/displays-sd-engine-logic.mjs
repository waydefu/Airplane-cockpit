// SPDX-License-Identifier: GPL-2.0-only
// System display pages ENG, HYD and FUEL.
import {engineTurning, fadecPowered} from "./engine-logic.mjs";
import {WORKING_PSI, bluePumpRunning, yellowPumpRunning} from "./hydraulic-logic.mjs";
import {pumpRunning, totalFuel} from "./fuel-logic.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {COLORS as C, LINES, perEngine, pump, valve} from "./displays-pen-logic.mjs";

const X = Object.freeze({1: 150, 2: 362}), MIDDLE = 256;
const step = (value, size) => Math.round(value / size) * size;
const line3 = 2.8;

function paintEngine(p, m) {
  const {line, text, box, zh} = p;
  const row = (y, name, unit, values, size = 17) => {
    text(name, MIDDLE, y, 13, C.white, .5);
    if (unit) text(unit, MIDDLE, y + 18, 10.5, C.cyan, .5);
    values.forEach((value, i) => text(value ?? "XX", X[i + 1], y + 4, size, value === null ? C.amber : C.green, .5));
  };
  row(70, "F.USED", "KG", [m.used1, m.used2]);
  text("OIL", MIDDLE, 112, 15, C.white, .5);
  row(138, "QTY", "QT", [null, null]);
  row(182, "PRESS", "PSI", [m.oilPsi1, m.oilPsi2]);
  row(226, "TEMP", "°C", [m.oilTemp1, m.oilTemp2]);
  row(270, "VIB N1", "", [null, null], 14);
  row(292, "VIB N2", "", [null, null], 14);
  line(C.frame, LINES.frame, 60, 314, 452, 314);
  // Start valve, igniters and the air pressure in front of the starter.
  text("IGN", MIDDLE, 332, 13, C.white, .5);
  for (const i of [1, 2]) {
    const open = m["startValve" + i], psi = m["psi" + i];
    if (m["igniter" + i]) text(m["igniter" + i], X[i], 332, 17, C.green, .5);
    line(open ? C.green : C.frame, line3, X[i], 344, X[i], 350);
    valve(p, X[i], 362, open);
    line(psi >= 4 ? C.green : C.frame, line3, X[i], 374, X[i], 388);
    text(psi, X[i] - 4, 402, 16, psi >= 20 ? C.green : C.amber, 1);
    text("PSI", X[i] + 6, 402, 11, C.cyan);
  }
  box(MIDDLE - 58, 350, 116, 24, C.frame, LINES.frame);
  text(m.mode === 1 ? "IGN/START" : m.mode === -1 ? "CRANK" : "NORM", MIDDLE, 362, 12.5, C.white, .5);
  zh("XX 未模擬 · 滑油數值為示意", MIDDLE, 424, 13, C.dim, "center");
}
export const ENGINE_PAGE = Object.freeze({
  fields: [
    ["mode", s => s.engineMode], ...perEngine("used", (s, i) => step(s.fuel.used[i], 5)),
    ...perEngine("oilPsi", (s, i) => fadecPowered(s, i) ? step(s.engines[i].oilPsi, 1) : null),
    ...perEngine("oilTemp", (s, i) => fadecPowered(s, i) ? step(s.engines[i].oilTemp, 5) : null),
    ...perEngine("igniter", (s, i) => s.engines[i].igniter), ...perEngine("startValve", (s, i) => s.engines[i].startValve),
    ...perEngine("psi", (s, i) => step(s.bleedPsi[i], 2))
  ],
  paint: paintEngine
});

const pumpMode = (selected, running) => !selected ? "off" : running ? "run" : "low";

function paintHydraulic(p, m) {
  const {line, text, poly, zh, box} = p;
  const x = {green: 96, blue: 256, yellow: 416}, NAMES = {green: "GREEN", blue: "BLUE", yellow: "YELLOW"};
  const enginePumpY = 300, ptuY = 216;
  for (const [colour, at] of Object.entries(x)) {
    const psi = m[colour], good = psi >= WORKING_PSI, tone = good ? C.green : C.amber;
    poly([at, 54, at - 9, 68, at + 9, 68], null, tone, 2.4);
    text(NAMES[colour], at, 84, 15, good ? C.white : C.amber, .5);
    text(psi, at, 110, 20, tone, .5);
    line(tone, line3, at, 124, at, enginePumpY - 13);
    // Reservoir: its level is not simulated.
    line(C.scale, line3, at, enginePumpY + 13, at, 352);
    box(at - 10, 352, 20, 56, C.scale, LINES.scale);
    text("XX", at + 18, 382, 13, C.amber);
  }
  text("PSI", 176, 110, 12, C.cyan, .5);
  text("PSI", 336, 110, 12, C.cyan, .5);
  pump(p, x.green, enginePumpY, m.greenPump, 26);
  pump(p, x.blue, enginePumpY, m.bluePump, 26);
  pump(p, x.yellow, enginePumpY, m.yellowPump, 26);
  text("ENG 1", x.green - 22, enginePumpY + 26, 12, m.engine1 ? C.white : C.amber, 1);
  text("ELEC", x.blue - 22, enginePumpY + 26, 12, C.white, 1);
  text("ENG 2", x.yellow - 22, enginePumpY + 26, 12, m.engine2 ? C.white : C.amber, 1);
  // Yellow electric pump, drawn beside its line.
  const elecY = 252, elecRuns = m.yellowElec === "run";
  const elecColor = elecRuns ? C.green : m.yellowElec === "low" ? C.amber : C.white;
  if (elecRuns) line(C.green, line3, x.yellow, elecY, x.yellow + 26, elecY);
  poly([x.yellow + 28, elecY, x.yellow + 40, elecY - 8, x.yellow + 40, elecY + 8], elecRuns ? C.green : null, elecColor, 2.2);
  text("ELEC", x.yellow + 46, elecY, 11, C.white);
  // Power transfer unit: arrows point both ways when it rests and light up when it runs.
  const ptuColor = m.ptu ? C.green : C.amber, fill = m.ptuRunning ? C.green : null;
  line(ptuColor, 2.4, x.green, ptuY, 156, ptuY);
  line(ptuColor, 2.4, 356, ptuY, x.yellow, ptuY);
  poly([156, ptuY, 172, ptuY - 9, 172, ptuY + 9], fill, ptuColor, 2.4);
  poly([356, ptuY, 340, ptuY - 9, 340, ptuY + 9], fill, ptuColor, 2.4);
  text("PTU", 214, ptuY, 14, m.ptu ? C.white : C.amber, .5);
  if (m.ptuRunning) zh("運轉中", 300, ptuY, 14, C.green, "center");
  zh("油箱油量 XX 未模擬", 256, 424, 13, C.dim, "center");
}
export const HYDRAULIC_PAGE = Object.freeze({
  fields: [
    ...["green", "blue", "yellow"].map(colour => [colour, s => step(s.hydraulics.psi[colour], 50)]),
    ["greenPump", s => pumpMode(s.hydraulics.enginePumps.green, s.engines[0].n2 > 42)],
    ["yellowPump", s => pumpMode(s.hydraulics.enginePumps.yellow, s.engines[1].n2 > 42)],
    ["bluePump", s => pumpMode(s.hydraulics.bluePump, bluePumpRunning(s))],
    ["yellowElec", s => yellowPumpRunning(s) ? "run" : s.hydraulics.yellowElecPump ? "low" : "off"],
    ...perEngine("engine", engineTurning), ["ptu", s => s.hydraulics.ptu], ["ptuRunning", s => s.hydraulics.ptuRunning]
  ],
  paint: paintHydraulic
});

const TANK_BOXES = [["left", 28, 128], ["centre", 184, 144], ["right", 356, 128]]; // name, x, width
const PUMP_X = [66, 118, 230, 282, 394, 446];

function paintFuel(p, m) {
  const {line, text, box, zh} = p, tankTop = 226, manifoldY = 160;
  for (const i of [1, 2]) {
    const at = i === 1 ? 92 : 420;
    text("ENG " + i, at, 62, 13, m["master" + i] ? C.white : C.amber, .5);
    text("F.USED", at + (i === 1 ? 76 : -76), 62, 11, C.white, .5);
    text(m["used" + i], at + (i === 1 ? 76 : -76), 82, 15, C.green, .5);
    line(m["master" + i] ? C.green : C.amber, line3, at, 74, at, 86);
    valve(p, at, 98, m["master" + i], m["master" + i] ? C.green : C.amber);
    line(C.green, line3, at, 110, at, manifoldY);
  }
  text("FOB", 214, 114, 13, C.white, .5);
  text(m.total, 268, 114, 15, C.green, .5);
  text("KG", 316, 114, 11, C.cyan, .5);
  line(C.green, line3, 66, manifoldY, 230, manifoldY);
  line(C.green, line3, 282, manifoldY, 446, manifoldY);
  valve(p, MIDDLE, manifoldY, m.crossfeed, C.green, "horizontal");
  line(m.crossfeed ? C.green : C.frame, line3, 230, manifoldY, 244, manifoldY);
  line(m.crossfeed ? C.green : C.frame, line3, 268, manifoldY, 282, manifoldY);
  text("X FEED", MIDDLE, 136, 10.5, C.white, .5);
  PUMP_X.forEach((x, i) => {
    line(m["pump" + i] === "run" ? C.green : C.frame, line3, x, manifoldY, x, tankTop - 26);
    pump(p, x, tankTop - 14, m["pump" + i]);
  });
  for (const [name, x, width] of TANK_BOXES) {
    box(x, tankTop, width, 120, C.scale, LINES.scale);
    text(m[name], x + width / 2, 296, 18, m[name] || name === "centre" ? C.green : C.amber, .5);
    text("KG", x + width / 2, 322, 11, C.cyan, .5);
  }
  if (!m.centreManual) text("AUTO", MIDDLE, 262, 11, C.white, .5);
  else text("MAN", MIDDLE, 262, 11, C.white, .5);
  text("XX", 92, 372, 14, C.amber, .5);
  text("XX", 420, 372, 14, C.amber, .5);
  text("°C", 116, 372, 11, C.cyan);
  text("°C", 444, 372, 11, C.cyan);
  zh("油溫 XX 未模擬 · APU 用油未計算", MIDDLE, 408, 13, C.dim, "center");
}
export const FUEL_PAGE = Object.freeze({
  fields: [
    ["left", s => step(s.fuel.kg[0], 10)], ["centre", s => step(s.fuel.kg[1], 10)], ["right", s => step(s.fuel.kg[2], 10)],
    ["total", s => step(totalFuel(s), 20)], ["crossfeed", s => s.fuel.crossfeed], ["centreManual", s => s.fuel.centreManual],
    ...perEngine("used", (s, i) => step(s.fuel.used[i], 10)), ...perEngine("master", (s, i) => s.engineMasters[i]),
    ...PUMP_X.map((x, i) => ["pump" + i, s => pumpMode(s.fuel.pumps[i] && hasAc(s), pumpRunning(s, i))])
  ],
  paint: paintFuel
});
