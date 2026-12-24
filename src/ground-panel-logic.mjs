// SPDX-License-Identifier: GPL-2.0-only
// Texts of the ground panel: what a service or a door is doing now and what its button would do. Pure rules, no DOM.
import {ACCESS, isAccess} from "./access-logic.mjs";
import {DOORS} from "./doors-logic.mjs";
import {serviceById} from "./ground-services.mjs";

/** {text, action, tone} of one service. `action` is "" while a press can change nothing. */
export function serviceStatus(s, id) {
  const service = serviceById(id),
    stay = s.ground.services[id];
  if (id === "clearance" && s.ground.startClearance && !stay) return {text: "已許可啟動引擎", action: "", tone: "green"};
  if (!stay) return {text: service.help, action: service.stays && id === "power" ? "接上" : "呼叫", tone: ""};
  if (stay.phase === "waiting") return {text: stay.wait || "等待中", action: stay.next === "leaving" ? "" : "取消", tone: "amber"};
  if (stay.phase === "arriving") return {text: service.texts.arriving, action: "取消", tone: "amber"};
  if (stay.phase === "leaving") return {text: service.texts.leaving, action: "", tone: "amber"};
  if (id === "power" && s.externalPower) return {text: "外部電源供電中", action: service.sendAway, tone: "green"};
  const share = service.stays ? "" : "（" + Math.floor(stay.progress * 100) + "%）";
  return {text: service.texts.active + share, action: service.sendAway || "提早結束", tone: "green"};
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
