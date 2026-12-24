// SPDX-License-Identifier: GPL-2.0-only
// Covers that are opened by hand on the ground: fan cowls, radome, APU doors, the small ones over the connections for the
// ground crew, and the ram air turbine and main gear doors that a mechanic opens for a check. What is wanted and how far each really is; who may open what. Pure rules.
// state.access = {at: {id: 0 to 1}, targets: {id: 0 or 1}}. Shapes and hinges are in access-parts.mjs and service-parts.mjs.
import {apuRunning} from "./apu-cycle-logic.mjs";
import {engineTurning} from "./engine-logic.mjs";
import {moveTowards} from "./rates-logic.mjs";

/** engine: the one it belongs to. apu: in front of the APU. seconds: for the full travel, 示意: no published time was found. */
const COVERS = {
  cowl1L: {name: "1 號引擎左側風扇罩", engine: 0, seconds: 6}, cowl1R: {name: "1 號引擎右側風扇罩", engine: 0, seconds: 6},
  cowl2L: {name: "2 號引擎左側風扇罩", engine: 1, seconds: 6}, cowl2R: {name: "2 號引擎右側風扇罩", engine: 1, seconds: 6},
  oil1: {name: "1 號引擎滑油小門", engine: 0, seconds: 1.5}, oil2: {name: "2 號引擎滑油小門", engine: 1, seconds: 1.5},
  rat: {name: "衝壓空氣渦輪", seconds: 4}, radome: {name: "雷達罩", seconds: 5}, wells: {name: "主起落架艙門", seconds: 5},
  apuL: {name: "APU 左側艙門", seconds: 4, apu: true}, apuR: {name: "APU 右側艙門", seconds: 4, apu: true},
  fuelPanel: {name: "加油控制面板蓋", seconds: 1.5}, fuelPort: {name: "加油接頭蓋", seconds: 1.5},
  airLow: {name: "空調接頭蓋", seconds: 1.5}, airHigh: {name: "高壓氣源接頭蓋", seconds: 1.5},
  water: {name: "清水面板蓋", seconds: 1.5}, toilet: {name: "污水面板蓋", seconds: 1.5}, oxygen: {name: "氧氣補充口蓋", seconds: 1.5},
  hydGreen: {name: "綠液壓面板蓋", seconds: 1.5}, hydYellow: {name: "黃液壓面板蓋", seconds: 1.5}, hydBlue: {name: "藍液壓面板蓋", seconds: 1.5}
};
export const ACCESS = Object.freeze(COVERS);
export const ACCESS_IDS = Object.freeze(Object.keys(ACCESS));
export const isAccess = id => Object.hasOwn(ACCESS, id);

const allClosed = () => Object.fromEntries(ACCESS_IDS.map(id => [id, 0]));
export const initialAccess = () => ({at: allClosed(), targets: allClosed()});

/** Open, or about to open: nothing that needs it closed may begin. */
const notClosed = (s, id) => s.access.at[id] > 0 || s.access.targets[id] > 0;
export const accessClosed = s => !ACCESS_IDS.some(id => notClosed(s, id));
export const accessOpenCount = s => ACCESS_IDS.filter(id => notClosed(s, id)).length;
/**
 * "" or a phrase about the first cover that is not closed; with an engine, only of those on it. The turbine is not a cover:
 * it is let down and taken in, so the verb belongs to the phrase.
 */
const phrase = write => (s, engine) => {
  const id = ACCESS_IDS.find(key => notClosed(s, key) && (engine === undefined || ACCESS[key].engine === engine));
  return id ? write(ACCESS[id].name, id === "rat") : "";
};
export const accessOpenText = phrase((name, rat) => name + (rat ? "還沒收回" : "還沒關上"));
export const accessWaitText = phrase((name, rat) => "等待" + name + (rat ? "收回" : "關上"));
export const accessFoundText = phrase((name, rat) => name + (rat ? "放下了" : "打開了"));
/** What helps, for whoever is refused because of it. */
export const ACCESS_ADVICE = "到機外點它關上，或請地勤「淨空並許可開車」";
/** A fan cowl of this engine is not closed: what the sensors at its latches tell the flight deck. */
export const cowlOpen = (s, i) => s.access.at["cowl" + (i + 1) + "L"] > 0 || s.access.at["cowl" + (i + 1) + "R"] > 0;

/** "" or why the APU must not start: a door in front of it is open. 示意 */
export const apuBlockedBy = s => {
  const id = ACCESS_IDS.find(key => ACCESS[key].apu && notClosed(s, key));
  return id ? ACCESS[id].name + "還沒關上" : "";
};

/** "" or why this cover stays shut. The rules are ours (示意), not those of a maintenance manual. */
export function accessRefusal(s, id) {
  const {name, engine, apu} = ACCESS[id], no = "，還不能" + (id === "rat" ? "放下" : "打開") + (/^\d/.test(name) ? " " : "") + name;
  if (s.motion.phase !== "parked") return "飛機已離開停機位" + no;
  if (apu && apuRunning(s.apu)) return "APU 啟動或運轉中" + no;
  if (apu && s.apuN > 0) return "APU 還在轉" + no;
  const turning = engine === undefined ? [0, 1].find(i => engineTurning(s, i)) : engineTurning(s, engine) ? engine : undefined;
  return turning === undefined ? "" : (turning + 1) + " 號引擎還在轉" + no;
}
/** Opens a closed cover and closes an open one; a moving one turns back. */
export function operateAccess(s, id) {
  const open = s.access.targets[id] === 0, refusal = open ? accessRefusal(s, id) : "";
  if (refusal) return refusal;
  s.access.targets[id] = open ? 1 : 0;
  return ACCESS[id].name + (id === "rat" ? open ? "放下中" : "收回中" : open ? "開啟中" : "關閉中");
}
/** kept(id): true for covers that somebody works at. */
export function closeAccess(s, kept = () => false) {
  for (const id of ACCESS_IDS) if (!kept(id)) s.access.targets[id] = 0;
}

/** Seconds until these covers have gone there, from where they are now or from `from`. */
export const accessSeconds = (s, ids, to, from) => Math.max(0, ...ids.map(id => Math.abs(to - (from ?? s.access.at[id])) * ACCESS[id].seconds));
export const accessChanging = s => ACCESS_IDS.some(id => s.access.at[id] !== s.access.targets[id]);
export function advanceAccess(s, seconds) {
  const told = [], {at, targets} = s.access;
  for (const id of ACCESS_IDS) {
    if (at[id] === targets[id]) continue;
    at[id] = moveTowards(at[id], targets[id], seconds / ACCESS[id].seconds);
    if (at[id] === targets[id]) told.push(ACCESS[id].name + (id === "rat" ? at[id] ? "已放下" : "已收回" : at[id] ? "已打開" : "已關上"));
  }
  return told.join(" · ");
}
