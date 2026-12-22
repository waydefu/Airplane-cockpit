// SPDX-License-Identifier: GPL-2.0-only
// Engine and warning display (upper ECAM screen): engine values, fuel on board, slats and flaps, memos and warnings.
import {engineStarting, fadecPowered, faultText} from "./engine-logic.mjs";
import {FLAP_POSITIONS, FLAP_DEGREES, SLAT_DEGREES, flapsInPlace, slatsInPlace} from "./flight-controls-logic.mjs";
import {totalFuel} from "./fuel-logic.mjs";
import {COLORS as C, gauge, perEngine, readFields} from "./displays-pen-logic.mjs";

const X = Object.freeze({1: 132, 2: 316}), MIDDLE = 224; // columns of the two engines
const LINE_Y = 342;                  // between engine values and memos
const MAX_N1 = 110, MAX_EGT = 1100;  // ends of the gauges
// Red line values: EASA type certificate data sheet E.110 (LEAP-1A26): N1 101 %, EGT 1060 °C.
const RED_N1 = 101 / MAX_N1, RED_EGT = 1060 / MAX_EGT;

const step = (value, size) => Math.round(value / size) * size;
const known = read => (s, i) => fadecPowered(s, i) ? read(s.engines[i]) : null;

export const EWD_FIELDS = Object.freeze([
  ...perEngine("n1", known(e => step(e.n1, .1))), ...perEngine("n2", known(e => step(e.n2, .1))),
  ...perEngine("egt", known(e => step(e.egt, 5))), ...perEngine("ff", known(e => step(e.ff, 10))),
  ...perEngine("starting", engineStarting), ...perEngine("fault", (s, i) => s.engines[i].fault),
  ["fuel", s => step(totalFuel(s), 20)],
  ["slats", s => step(s.slats, .5)], ["flaps", s => step(s.flaps, .5)],
  ["flapLever", s => s.flapLever], ["flapsInPlace", s => slatsInPlace(s) && flapsInPlace(s)],
  ["seatbelts", s => !!s.seatbelts], ["ignition", s => s.engineMode === 1],
  ["parkingBrake", s => !!s.parkingBrake], ["ptu", s => s.hydraulics.ptuRunning], ["speedBrake", s => s.spoilers.some(degrees => degrees > 1)],
  ["crossfeed", s => s.fuel.crossfeed], ["landingLight", s => s.exteriorLights.landing[0] === 2 || s.exteriorLights.landing[1] === 2],
  ["apuAvailable", s => !!s.apuAvailable], ["apuBleed", s => !!s.apuBleed]
]);

export function ewdModel(s) {
  const m = readFields(EWD_FIELDS, s);
  m.memoLeft = [m.seatbelts && "SEAT BELTS", m.ignition && "IGNITION"].filter(Boolean);
  m.memo = [m.parkingBrake && "PARK BRK", m.ptu && "HYD PTU", m.speedBrake && "SPEED BRK", m.crossfeed && "FUEL X FEED",
    m.landingLight && "LDG LT", m.apuAvailable && (m.apuBleed ? "APU BLEED" : "APU AVAIL")].filter(Boolean);
  return m;
}

function engineValues(p, m) {
  const {line, text, box} = p;
  for (const i of [1, 2]) {
    const n1 = m["n1" + i], n2 = m["n2" + i], egt = m["egt" + i], ff = m["ff" + i];
    gauge(p, X[i], 62, 43, n1 === null ? null : n1.toFixed(1), n1 / MAX_N1, RED_N1);
    gauge(p, X[i], 162, 34, egt, egt / MAX_EGT, RED_EGT);
    if (m["starting" + i] && n2 !== null) box(X[i] - 32, 211, 64, 22, null, 0, C.grey); // grey while the engine starts
    text(n2 === null ? "XX" : n2.toFixed(1), X[i], 222, 17, n2 === null ? C.amber : C.green, .5);
    text(ff === null ? "XX" : ff, X[i], 260, 17, ff === null ? C.amber : C.green, .5);
  }
  for (const [name, unit, y, size, side] of [["N1", "%", 62, 15, 0], ["EGT", "°C", 160, 15, 0], ["N2", "%", 222, 14, 1], ["FF", "KG/H", 260, 14, 1]]) {
    text(name, MIDDLE, y - 7, size, C.white, .5);
    text(unit, MIDDLE, y + 11, side ? 9.5 : 11, C.cyan, .5);
    if (side) for (const s of [-1, 1]) line(C.white, 2, MIDDLE + s * 36, y - 4, MIDDLE + s * 54, y + 3);
  }
}

/** Dots mark the lever positions on both scales; the triangles show where the surfaces really are. */
function slatsAndFlaps(p, m) {
  const {text, poly, line} = p, color = m.flapsInPlace ? C.green : C.cyan, y = 292;
  const slatX = degrees => 356 - degrees * 1.5, flapX = degrees => 392 + degrees * 1.9;
  text("S", 306, 284, 12, C.white);
  text("F", 480, 284, 12, C.white);
  poly([358, y - 8, 390, y - 8, 398, y + 6, 350, y + 6], C.grey);
  for (const degrees of new Set(SLAT_DEGREES)) if (degrees) line(C.white, 3, slatX(degrees) - 1, y + 14, slatX(degrees) + 1, y + 14);
  for (const degrees of FLAP_DEGREES) if (degrees) line(C.white, 3, flapX(degrees) - 1, y + 14, flapX(degrees) + 1, y + 14);
  const slat = slatX(m.slats), flap = flapX(m.flaps);
  if (m.slats) line(C.green, 2.4, 350, y + 4, slat, y + 4);
  if (m.flaps) line(C.green, 2.4, 398, y + 4, flap, y + 4);
  poly([slat - 5, y - 4, slat + 5, y - 4, slat, y + 6], C.green);
  poly([flap - 5, y - 4, flap + 5, y - 4, flap, y + 6], C.green);
  if (m.flapLever || !m.flapsInPlace) {
    text("FLAP", 418, 323, 11, C.white);
    text(FLAP_POSITIONS[m.flapLever] + (m.flapLever === 1 ? "+F" : ""), 374, 323, 15, color, .5);
  }
}

function messages(p, m) {
  const {line, text, zh} = p;
  line(C.white, 2.6, 14, LINE_Y, 290, LINE_Y);
  line(C.white, 2.6, 342, LINE_Y, 498, LINE_Y);
  line(C.white, 2.6, 330, 354, 330, 476);
  let y = 366;
  for (const i of [1, 2]) if (m["fault" + i]) {
    text("ENG " + i + " START FAULT", 20, y, 14.5, C.amber);
    zh(faultText(m["fault" + i]), 20, y + 22, 15, C.amber);
    text("-ENG MASTER " + i + "...OFF", 20, y + 44, 11.5, C.cyan);
    y += 66;
  }
  if (y === 366) {
    for (const memo of m.memoLeft) { text(memo, 20, y, 14.5, C.green); y += 25; }
    if (m.n11 === null && m.n12 === null) {
      zh("XX：引擎電腦沒有通電", 20, 440, 16, C.dim);
      zh("ENG MODE 轉到 IGN/START 後顯示", 20, 464, 14, C.dim);
    }
  }
  m.memo.forEach((memo, i) => text(memo, 344, 364 + i * 22, 14, C.green));
}

export function paintEwd(p, m) {
  engineValues(p, m);
  p.zh("推力限制", 430, 52, 17, C.dim, "center");
  p.zh("未實作", 430, 78, 19, C.amber, "center");
  p.text("FOB", 24, 306, 15, C.white);
  p.text(m.fuel, 146, 306, 17, C.green, 1);
  p.text("KG", 156, 306, 11, C.cyan);
  slatsAndFlaps(p, m);
  messages(p, m);
  p.mark();
}
