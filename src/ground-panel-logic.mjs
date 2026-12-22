// SPDX-License-Identifier: GPL-2.0-only
// Texts of the ground panel: what a service or a door is doing now and what its button would do. Pure rules, no DOM.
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

export function doorStatus(s, id) {
  const at = s.doors[id],
    target = s.doorTargets[id];
  if (at !== target) return {text: target ? "開啟中" : "關閉中", action: target ? "關閉" : "開啟", tone: "amber"};
  return {text: at ? "已開啟" : "已關閉", action: at ? "關閉" : "開啟", tone: at ? "green" : ""};
}
export const doorName = id => DOORS[id].name;
