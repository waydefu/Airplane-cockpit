// SPDX-License-Identifier: GPL-2.0-only
// Tablet page 地勤: what stands at the aircraft and what it is doing at this moment. A touch opens the ground panel, which
// is the place to call a service; the tablet itself orders nothing.
import {accessClosed, accessOpenCount} from "./access-logic.mjs";
import {doorName, doorStatus, serviceStatus} from "./ground-panel-logic.mjs";
import {serviceById} from "./ground-services.mjs";
import {DOOR_IDS, doorsClosed} from "./doors-logic.mjs";
import {totalFuel} from "./fuel-logic.mjs";
import {tons} from "./tablet-kit-logic.mjs";

const go = {service: true};
const door = (s, id) => { const {text, tone} = doorStatus(s, id); return {label: doorName(id), value: text, tone, go}; };
function service(s, id) {
  const stay = s.ground.services[id], {text, tone} = serviceStatus(s, id);
  return {label: serviceById(id).label, value: stay || tone === "green" ? text : "尚未呼叫", tone, go};
}
const allClosed = s => doorsClosed(s) && accessClosed(s);
const isCargo = id => id.startsWith("cargo");
const PARTS = [
  {title: "飛機狀態", rows: s => [
    {label: "外部電源", value: s.externalPower ? "使用中" : s.externalConnected ? "已接上，未使用" : "未接上", tone: s.externalPower ? "green" : "", go},
    {label: "艙門", value: allClosed(s) ? "全部關閉" : DOOR_IDS.filter(id => s.doors[id] > 0).length + accessOpenCount(s) + " 個未關", tone: allClosed(s) ? "" : "amber", go},
    {label: "燃油", value: tons(totalFuel(s)) + " 公噸（示意）", tone: "", go},
    {label: "啟動許可", value: s.ground.startClearance ? "已許可" : "尚未許可", tone: s.ground.startClearance ? "green" : "", go}
  ]},
  {title: "登機門與服務門", rows: s => [...DOOR_IDS.filter(id => !isCargo(id)).map(id => door(s, id)), service(s, "boarding")]},
  {title: "貨艙", rows: s => [...DOOR_IDS.filter(isCargo).map(id => door(s, id)), service(s, "loadForward"), service(s, "loadAft")]},
  {title: "車輛與人員", rows: s => ["power", "stairs", "fuelling", "catering", "clearance"].map(id => service(s, id))}
];

export const GROUND_PAGE = {
  id: "ground", on: true, title: "地勤", parts: PARTS.map(part => part.title),
  note: "目前的實際狀態。點一列開啟「地勤」面板",
  rows: (s, part) => PARTS[part].rows(s)
};
