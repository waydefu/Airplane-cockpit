// SPDX-License-Identifier: GPL-2.0-only
// System display pages ELEC, APU and BLEED.
import {busSource, generatorOnline} from "./electrical-logic.mjs";
import {apuBleedOpen, crossBleedOpen, engineBleedOpen, packFlowing} from "./bleed-logic.mjs";
import {COLORS as C, LINES, gauge, perEngine, valueBox, valve} from "./displays-pen-logic.mjs";

const LIVE = C.green, WIRE = 2.8;

// The APU speed is shown in steps, so a start or a run-down causes 50 small repaints at most.
const APU_SPEED_STEP = 2;
export function apuN(s) {
  return Math.floor(s.apuN / APU_SPEED_STEP) * APU_SPEED_STEP;
}
const roundedPsi = (value, size) => Math.round(value / size) * size;

const APU_FIELDS = [
  ["master", s => s.apuMaster], ["phase", s => s.apu.phase], ["available", s => s.apuAvailable], ["flap", s => s.apu.flap === 1],
  ["generator", s => !!s.apuGenerator], ["speed", apuN], ["feeding", s => busSource(s, 0) === "APU" || busSource(s, 1) === "APU"]
];
/** Volt and hertz are nominal values; the load is not simulated. */
function supplyRows(live, load = true) {
  const rows = live ? [["115", "V"], ["400", "HZ"]] : [["0", "V", C.amber], ["0", "HZ", C.amber]];
  return load ? [["XX", "%", C.amber], ...rows] : rows;
}

function paintElec(p, m) {
  const {line, text, box} = p, left = 72, right = 440, centre = 256, tie = 290;
  const live1 = m.ac1 !== "", live2 = m.ac2 !== "";
  const wire = (...points) => line(LIVE, WIRE, ...points);
  const bus = (name, x, y, w, live = true) => {
    box(x - w / 2, y - 10, w, 20, null, 0, C.plate);
    text(name, x, y, 14, live ? C.green : C.amber, .5);
  };
  // Wires first, the boxes cover their ends. DC of a dead side comes from the other one through DC BAT.
  if (live1) wire(left, 210, left, 120);
  if (live2) wire(right, 210, right, 120);
  wire(left + 36, 110, 180, 110, 180, 66, 212, 66);
  if (!live1 || !live2) wire(right - 36, 110, 332, 110, 332, 66, 300, 66);
  wire(centre, 68, centre, 100);
  if (live1) wire(left + 36, 220, 212, 220);
  else wire(right - 36, 220, 300, 220);
  if (m.ac1 === "GEN1") wire(left, 306, left, 230);
  else if (live1) wire(left, tie, left, 230);
  if (m.ac2 === "GEN2") wire(right, 306, right, 230);
  else if (live2) wire(right, tie, right, 230);
  const onTie = source => m.ac1 === source || m.ac2 === source;
  const origin = {EXT: 318, APU: 194, GEN1: left, GEN2: right};
  for (const [source, x] of Object.entries(origin)) {
    const crossing = source === "GEN1" ? m.ac2 === "GEN1" : source === "GEN2" ? m.ac1 === "GEN2" : onTie(source);
    if (!crossing) continue;
    if (source === "EXT" || source === "APU") wire(x, tie, x, 306);
    wire(m.ac1 === source ? left : x, tie, m.ac2 === source ? right : x, tie);
  }
  // Batteries in AUTO rest while the transformers feed DC BAT, so no wire is drawn.
  for (const [on, x, name] of [[m.battery1, 128, "BAT 1"], [m.battery2, 384, "BAT 2"]]) {
    valueBox(p, x - 34, 14, 68, name, on ? [["28", "V"], ["XX", "A", C.amber]] : []);
    if (!on) text("OFF", x, 40, 13, C.white, .5);
  }
  bus("DC BAT", centre, 58, 88);
  bus("DC 1", left, 110, 72);
  bus("DC ESS", centre, 110, 88);
  bus("DC 2", right, 110, 72);
  const transformer = (x, name, live) => valueBox(p, x - 38, 136, 76, name,
    live ? [["28", "V"], ["XX", "A", C.amber]] : [["0", "V", C.amber], ["0", "A", C.amber]], live ? C.white : C.amber);
  transformer(left, "TR 1", live1);
  transformer(right, "TR 2", live2);
  text("ESS TR", 206, 156, 12, C.white, .5);
  text("EMER GEN", 306, 156, 12, C.white, .5);
  bus("AC 1", left, 220, 72, live1);
  bus("AC ESS", centre, 220, 88);
  bus("AC 2", right, 220, 72, live2);
  for (const [i, x] of [[1, left], [2, right]]) {
    const on = m["generator" + i], online = m["online" + i];
    valueBox(p, x - 38, 306, 76, "GEN " + i, on ? supplyRows(online) : [], online ? C.white : C.amber);
    if (!on) text("OFF", x, 336, 13, C.white, .5);
    text("IDG " + i, x, 402, 12.5, C.white, .5);
    text("XX", x - 2, 421, 13, C.amber, 1);
    text("°C", x + 6, 421, 10.5, C.cyan);
  }
  const off = m.master && !m.generator;
  valueBox(p, 156, 306, 76, "APU GEN", !m.master || off ? [] : supplyRows(m.available), m.master && (off || !m.available) ? C.amber : C.white);
  if (off) text("OFF", 194, 336, 13, C.white, .5);
  if (m.external) valueBox(p, 280, 306, 76, "EXT PWR", supplyRows(true, false));
  if (!m.busTie) text("BUS TIE OFF", centre, 278, 11, C.white, .5);
  p.zh("V/HZ 為標稱值", centre, 398, 13, C.dim, "center");
  p.zh("XX 未模擬", centre, 416, 13, C.dim, "center");
}
export const ELEC_PAGE = Object.freeze({
  fields: [
    ["ac1", s => busSource(s, 0)], ["ac2", s => busSource(s, 1)], ["busTie", s => s.busTie],
    ["battery1", s => !!s.batteries[0]], ["battery2", s => !!s.batteries[1]],
    ["external", s => !!(s.externalConnected || s.externalPower)],
    ...perEngine("generator", (s, i) => s.generators[i]), ...perEngine("online", generatorOnline), ...APU_FIELDS
  ],
  paint: paintElec
});

function apuNote(m) {
  if (m.phase === "off") return !m.master ? "APU 關閉" : m.flap ? "尚未按下 START" : "進氣門打開中，尚未按下 START";
  return {waiting: "進氣門打開中，還沒轉動", starting: "啟動中", available: "運轉中", cooling: "冷卻運轉中", stopping: "停轉中"}[m.phase] + "（簡化模擬）";
}
function paintApu(p, m) {
  const {line, text, poly, zh} = p, bleedX = 392;
  if (m.available) text("AVAIL", 256, 30, 17, C.green, .5);
  if (m.feeding) {
    line(LIVE, WIRE, 106, 76, 106, 58);
    poly([106, 46, 99, 58, 113, 58], null, LIVE, 2.5);
  }
  valueBox(p, 62, 76, 88, "APU GEN", m.generator ? supplyRows(m.available) : [], m.generator && m.available ? C.white : C.amber);
  if (!m.generator) text("OFF", 106, 108, 13, C.white, .5);
  valueBox(p, bleedX - 44, 96, 88, "BLEED", [[m.psi, "PSI", m.bleed ? C.green : C.amber]]);
  line(LIVE, WIRE, bleedX, 96, bleedX, 85);
  valve(p, bleedX, 72, m.bleed);
  if (m.bleed) {
    line(LIVE, WIRE, bleedX, 60, bleedX, 46);
    poly([bleedX, 34, bleedX - 7, 46, bleedX + 7, 46], null, LIVE, 2.5);
  }
  line(C.scale, LINES.frame, 40, 192, 40, 176, 472, 176, 472, 192);
  gauge(p, 150, 252, 46, m.speed, m.speed / 120, .89);
  gauge(p, 150, 362, 46, null, 0);
  for (const [name, unit, y] of [["N", "%", 252], ["EGT", "°C", 362]]) {
    text(name, 226, y - 14, 15, C.white);
    text(unit, 226, y + 8, 12, C.cyan);
  }
  if (m.flap) text("FLAP OPEN", 330, 262, 15, C.green);
  zh(apuNote(m), 330, 300, 15, C.amber);
  zh("時間為示意，非實機數據", 330, 324, 14, C.dim);
  zh("XX = 未模擬的數值", 330, 362, 14, C.dim);
}
export const APU_PAGE = Object.freeze({
  fields: [...APU_FIELDS, ["bleed", apuBleedOpen], ["psi", s => apuBleedOpen(s) ? roundedPsi(s.bleedPsi[0], 2) : 0]],
  paint: paintApu
});

function paintBleed(p, m) {
  const {line, text, poly, zh} = p, ductY = 262, x = {1: 128, 2: 384}, apuX = 210;
  const supplied = i => m["psi" + i] >= 4;
  const pipe = (i, ...points) => line(supplied(i) ? LIVE : C.frame, WIRE, ...points);
  text("PACK 1", x[1], 58, 13, C.white, .5);
  text("PACK 2", x[2], 58, 13, C.white, .5);
  for (const i of [1, 2]) {
    const flowing = m["pack" + i], at = x[i];
    // Pack with its flow valve; the outlet temperature is not simulated.
    p.box(at - 44, 72, 88, 62, flowing ? C.green : C.frame, LINES.scale);
    text("XX", at - 4, 92, 14, C.amber, 1);
    text("°C", at + 4, 92, 11, C.cyan);
    zh(flowing ? "送風中" : "停止", at, 118, 14, flowing ? C.green : C.amber, "center");
    pipe(i, at, 134, at, 152);
    valve(p, at, 164, flowing, flowing ? C.green : C.amber);
    pipe(i, at, 176, at, ductY);
    // Duct pressure and the engine valve below it.
    pipe(i, at, ductY, at, 296);
    valueBox(p, at - 44, 286, 88, "BLEED", [[m["psi" + i], "PSI", supplied(i) ? C.green : C.amber]]);
    valve(p, at, 346, m["engine" + i], m["engine" + i] || m["button" + i] ? C.green : C.amber);
    line(m["engine" + i] ? LIVE : C.frame, WIRE, at, 358, at, 382);
    text("ENG " + i, at, 398, 15, m["turning" + i] ? C.white : C.amber, .5);
  }
  // Left duct, cross-bleed valve, right duct.
  pipe(1, x[1], ductY, 282, ductY);
  pipe(2, 306, ductY, x[2], ductY);
  valve(p, 294, ductY, m.cross, C.green, "horizontal");
  text("X BLEED", 294, 236, 11, C.white, .5);
  line(m.apu ? LIVE : C.frame, WIRE, apuX, ductY, apuX, 306);
  valve(p, apuX, 318, m.apu);
  line(m.apu ? LIVE : C.frame, WIRE, apuX, 330, apuX, 350);
  text("APU", apuX, 366, 14, C.white, .5);
  poly([246, ductY, 238, ductY + 14, 254, ductY + 14], null, C.green, 2.2);
  text("GND", 246, ductY + 26, 10.5, C.white, .5);
  zh("40 PSI 為示意", 256, 398, 13, C.dim, "center");
  zh("XX 未模擬", 256, 416, 13, C.dim, "center");
}
export const BLEED_PAGE = Object.freeze({
  fields: [
    ...perEngine("psi", (s, i) => roundedPsi(s.bleedPsi[i], 2)), ...perEngine("pack", packFlowing), ...perEngine("engine", engineBleedOpen),
    ...perEngine("button", (s, i) => s.engineBleeds[i]), ...perEngine("turning", (s, i) => s.engines[i].phase === "idle"),
    ["cross", crossBleedOpen], ["apu", apuBleedOpen]
  ],
  paint: paintBleed
});
