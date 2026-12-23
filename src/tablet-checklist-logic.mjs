// SPDX-License-Identifier: GPL-2.0-only
// Tablet page 檢查單: this demonstration's own simplified list, not a real one. A box is ticked by what the aircraft is
// doing now and by nothing else, so it opens again when a system is switched off. A touch on a row leads to the control.
import {batteryVolts, busSource, generatorOnline, hasAc, hasDc} from "./electrical-logic.mjs";
import {doorsClosed} from "./doors-logic.mjs";
import {engineRunning, engineTurning} from "./engine-logic.mjs";
import {SUPPLY_PSI} from "./bleed-logic.mjs";
import {FLAP_POSITIONS, flapsInPlace, slatsInPlace} from "./flight-controls-logic.mjs";
import {pumpsOff} from "./fuel-logic.mjs";
import {IR_NAV, irNavigates, irSecondsLeft} from "./inertial-logic.mjs";
import {isisReady, isisSecondsLeft, isisStarting} from "./standby-logic.mjs";
import {PUMP_BUTTONS} from "./controls-fuel.mjs";

const both = test => s => test(s, 0) && test(s, 1), either = test => s => test(s, 0) || test(s, 1);
const SOURCE = {EXT: "外部電源", APU: "APU 發電機", GEN1: "引擎發電機", GEN2: "引擎發電機"};
const PUMPS = PUMP_BUTTONS.length;
const inertialOn = s => s.ir.filter(position => position === IR_NAV).length;
/** In whole minutes, then steps of ten seconds: a countdown would paint the tablet afresh every second. */
const roughly = seconds => seconds > 60 ? Math.ceil(seconds / 60) + " 分鐘" : Math.ceil(seconds / 10) * 10 + " 秒";
function inertialNow(s) {
  if (inertialOn(s) < 3) return inertialOn(s) + "／3 在 NAV" + (inertialOn(s) && !hasDc(s) ? "，等待供電" : "");
  return !hasDc(s) ? "等待供電" : irSecondsLeft(s) ? "校準中，約 " + roughly(irSecondsLeft(s)) : "3／3 已校準";
}
const running = s => [0, 1].filter(i => engineRunning(s, i)).length;
const onOff = on => on ? "開" : "關";

/** label; done(s): what is ticked; now(s): the state at present in words; go(s): the control or service to go to. */
const PARTS = [
  {title: "供電與慣性", items: [
    {label: "電池 1、2", done: s => s.batteries.every(Boolean), now: s => s.batteries.map((on, i) => (on ? "AUTO " : "OFF ") + batteryVolts(s, i).toFixed(1) + " V").join("　"),
      go: s => ({id: s.batteries[0] ? "BatteryBtn2" : "BatteryBtn1"})},
    {label: "備用儀表", done: isisReady, now: s => isisReady(s) ? "正常" : isisStarting(s) ? "初始化，約 " + Math.ceil(isisSecondsLeft(s) / 10) * 10 + " 秒" : "沒有電力", go: () => ({view: "main"})},
    {label: "交流電", done: hasAc, now: s => SOURCE[busSource(s, 0) || busSource(s, 1)] || "沒有電力", go: () => ({id: "ExtPwrBtn"})},
    {label: "慣性系統", done: s => [0, 1, 2].every(i => irNavigates(s, i)), now: inertialNow,
      go: s => ({id: "IR" + (Math.max(0, s.ir.findIndex(position => position !== IR_NAV)) + 1) + "ModeKnb"})},
    {label: "停留煞車", done: s => s.parkingBrake, now: s => s.parkingBrake ? "已設定" : "已放開", go: () => ({id: "ParkBrk"})}
  ]},
  {title: "啟動引擎之前", items: [
    {label: "燃油泵", done: s => !pumpsOff(s).length, now: s => (PUMPS - pumpsOff(s).length) + "／" + PUMPS + " 開啟", go: s => ({id: PUMP_BUTTONS[pumpsOff(s)[0] ?? 0]})},
    {label: "啟動用空氣", done: s => s.bleedPsi.every(psi => psi === SUPPLY_PSI), now: s => s.bleedPsi.map(Math.round).join("／") + " PSI",
      go: s => ({id: s.apuAvailable ? "APUBleedBtn" : s.apuMaster ? "APUStartBtn" : "APUMasterBtn"})},
    {label: "艙門", done: doorsClosed, now: s => doorsClosed(s) ? "全部關閉" : "有艙門未關", go: () => ({service: true})},
    {label: "引擎周圍", done: s => s.ground.startClearance, now: s => s.ground.startClearance ? "已許可啟動" : "尚未許可", go: () => ({service: true})},
    {label: "防撞燈", done: s => s.beacon, now: s => onOff(s.beacon), go: () => ({id: "BeaconLtSwtch"})}
  ]},
  {title: "啟動引擎之後", items: [
    {label: "引擎 1、2", done: both(engineRunning), now: s => running(s) + "／2 慢車", go: s => ({id: engineRunning(s, 1) ? "Lcutoff" : "Rcutoff"})},
    {label: "ENG MODE", done: s => both(engineRunning)(s) && s.engineMode === 0, now: s => ["CRANK", "NORM", "IGN/START"][s.engineMode + 1], go: () => ({id: "eng_mode"})},
    {label: "引擎發電機", done: both(generatorOnline), now: s => [0, 1].filter(i => generatorOnline(s, i)).length + "／2 供電", go: () => ({id: "Gen1Btn"})},
    {label: "外部電源", done: s => both(generatorOnline)(s) && !s.externalPower, now: s => onOff(s.externalPower), go: () => ({id: "ExtPwrBtn"})},
    {label: "APU", done: s => both(engineRunning)(s) && !s.apuMaster && !s.apuBleed, now: s => s.apuAvailable ? "運轉中" : s.apuMaster ? "主開關開" : "關", go: s => ({id: s.apuBleed ? "APUBleedBtn" : "APUMasterBtn"})}
  ]},
  {title: "停妥之後", items: [
    {label: "停留煞車", done: s => s.parkingBrake, now: s => s.parkingBrake ? "已設定" : "已放開", go: () => ({id: "ParkBrk"})},
    {label: "引擎 1、2", done: s => !either(engineTurning)(s), now: s => either(engineTurning)(s) ? "仍在轉動" : "已停止", go: s => ({id: s.engineMasters[0] ? "Lcutoff" : "Rcutoff"})},
    {label: "防撞燈", done: s => !s.beacon && !either(engineTurning)(s), now: s => onOff(s.beacon), go: () => ({id: "BeaconLtSwtch"})},
    {label: "燃油泵", done: s => pumpsOff(s).length === PUMPS, now: s => (PUMPS - pumpsOff(s).length) + "／" + PUMPS + " 開啟",
      go: s => ({id: PUMP_BUTTONS[Math.max(0, s.fuel.pumps.indexOf(true))]})},
    {label: "襟翼", done: s => s.flapLever === 0 && flapsInPlace(s) && slatsInPlace(s),
      now: s => "手柄 " + FLAP_POSITIONS[s.flapLever] + (flapsInPlace(s) && slatsInPlace(s) ? "，已到位" : "，尚未到位"), go: () => ({id: "FlapsLever"})}
  ]}
];

export const CHECKLIST_PAGE = {
  id: "checklist", on: true, title: "檢查單", parts: PARTS.map(part => part.title),
  note: "簡化示範，非真實檢查單。點一列帶你過去",
  rows: (s, part) => PARTS[part].items.map(({label, done, now, go}) => {
    const ok = !!done(s);
    return {label, value: now(s), done: ok, tone: ok ? "green" : "", go: go(s)};
  })
};
