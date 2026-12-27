// SPDX-License-Identifier: GPL-2.0-only
// Texts of the ground panel: what a service or a door is doing now and what its button would do. Pure rules, no DOM.
import {ACCESS, isAccess} from "./access-logic.mjs";
import {DOORS} from "./doors-logic.mjs";
import {leavingText, serviceById} from "./ground-services.mjs";
import {PASSENGER_KG, BAG_KG, amountText, bagsAboard, isLoading, leastOf, mostOf} from "./load-logic.mjs";
import {totalFuel} from "./fuel-logic.mjs";
import {PURSER_ASKS, asksToBoard, countText} from "./turnaround-logic.mjs";

/** {text, action, tone} of one service. `action` is "" while a press can change nothing. */
export function serviceStatus(s, id) {
  const service = serviceById(id),
    stay = s.ground.services[id];
  if (id === "clearance" && s.ground.startClearance && !stay) return {text: "飛機四周已淨空", action: "", tone: "green"};
  if (id === "boarding" && !stay && asksToBoard(s)) return {text: PURSER_ASKS, action: "可以登機", tone: "amber"};
  if (!stay) return {text: service.help, action: service.stays && id === "power" ? "接上" : "呼叫", tone: ""};
  if (stay.phase === "waiting") return {text: stay.wait || "準備中", action: stay.next === "leaving" ? "" : "取消", tone: "amber"};
  if (stay.phase === "arriving") return {text: service.texts.arriving, action: "取消", tone: "amber"};
  if (stay.phase === "leaving") return {text: leavingText(service, stay), action: "", tone: "amber"};
  if (id === "power" && s.externalPower) return {text: "外部電源供電中", action: service.sendAway, tone: "green"};
  const share = service.stays ? "" : "（" + (countText(s, id) || Math.floor(stay.progress * 100) + "%") + "）";
  return {text: service.texts.active + share, action: service.sendAway || "提早結束", tone: "green"};
}

/** [what is really on board, a word about it]: never the number that was chosen. */
const AMOUNT_NOTE = {
  passengers: s => ["機上 " + amountText("passengers", s.load.aboard.passengers + SLACK), "每位 " + PASSENGER_KG + " 公斤"],
  bags: s => ["已裝 " + amountText("bags", bagsAboard(s) + SLACK), "每件 " + BAG_KG + " 公斤"],
  trolleys: s => ["已換 " + amountText("trolleys", s.load.aboard.trolleys + SLACK), "重量不計（示意）"],
  fuel: s => ["已加 " + amountText("fuel", s.load.aboard.fuel + SLACK), "油箱現有 " + amountText("fuel", totalFuel(s))]
};
const SLACK = 1e-6; // many small steps
/** {text, value, less, more} of one amount: value is what the user has chosen, text what is there. less, more: whether a press on − or ＋ changes something. */
export function amountStatus(s, id) {
  const now = s.load.wanted[id], busy = isLoading(s, id), [there, note] = AMOUNT_NOTE[id](s);
  return {text: there + "，" + (busy ? "作業中" : note), value: amountText(id, now), less: !busy && now > leastOf(s, id), more: !busy && now < mostOf(s, id)};
}

/** The same for a door or a cover (access-logic.mjs). null for a cover away from the stand: nobody can open it, and the gear moves its own doors. */
export function doorStatus(s, id) {
  const cover = isAccess(id);
  if (cover && s.motion.phase !== "parked") return null;
  const at = (cover ? s.access.at : s.doors)[id], target = (cover ? s.access.targets : s.doorTargets)[id];
  if (id === "rat") return at !== target ? {text: target ? "放下中" : "收回中", action: target ? "收回" : "放下", tone: "amber"} : {text: at ? "已放下" : "收在艙內", action: at ? "收回" : "放下", tone: at ? "green" : ""};
  // The same card shows what lies behind: it is the cover that opens, not the aerial or the APU.
  const lid = !cover || ACCESS[id].engine !== undefined || id === "wells" ? "" : ACCESS[id].apu ? "艙門" : "蓋子";
  if (at !== target) return {text: lid + (target ? "開啟中" : "關閉中"), action: (target ? "關閉" : "開啟") + lid, tone: "amber"};
  return {text: lid + (at ? "已開啟" : "已關閉"), action: (at ? "關閉" : "開啟") + lid, tone: at ? "green" : ""};
}
export const doorName = id => DOORS[id].name;
