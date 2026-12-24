// SPDX-License-Identifier: GPL-2.0-only
// What should be settled before an engine turns, in the order in which it is asked for. ENG MASTER names the first open
// point, the guide sends the user there. Only a crew in the danger area keeps the engine from starting, see
// ground-logic.mjs; these points are the crew's own business. Pure rules.
import {accessOpenText} from "./access-logic.mjs";
import {DOORS, DOOR_IDS} from "./doors-logic.mjs";
import {crewAtStand} from "./ground-logic.mjs";

/** open(s): "" or what is not settled. fix: what to press, in the form of a step of guide.mjs. */
export const START_CHECKS = Object.freeze([
  {
    open: s => {
      const door = DOOR_IDS.find(id => s.doors[id] > 0), crew = crewAtStand(s);
      return door ? DOORS[door].name + "還開著" : accessOpenText(s) ? accessOpenText(s) : crew ? crew + "還在飛機旁" : s.ground.startClearance ? "" : "地勤尚未確認引擎周圍淨空";
    },
    fix: {service: "clearance", text: "請地勤確認引擎周圍淨空，等指揮員許可開車"}
  },
  {open: s => s.beacon ? "" : "防撞燈還沒打開", fix: {id: "BeaconLtSwtch", position: 1, text: "打開防撞燈，提醒地面人員引擎即將啟動"}},
  // In the push-back the tractor holds the aircraft, with the parking brake released.
  {open: s => s.parkingBrake || s.departure?.tug === "attached" ? "" : "停留煞車已放開", fix: {id: "ParkBrk", position: 1, text: "先設定停留煞車，再啟動引擎"}}
]);
/** The first open point, or undefined. */
export const openStartCheck = s => START_CHECKS.find(check => check.open(s));
