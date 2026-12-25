// SPDX-License-Identifier: GPL-2.0-only
// Tablet page 檢查單: this demonstration's own simplified list, not a real one. A box is ticked by what the aircraft is
// doing now and by nothing else, so it opens again when a system is switched off. A touch on a row leads to the control.
import {accessClosed} from "./access-logic.mjs";
import {batteryVolts, busSource, generatorOnline, hasAc, hasDc} from "./electrical-logic.mjs";
import {doorsClosed} from "./doors-logic.mjs";
import {startStep} from "./engine-help-logic.mjs";
import {engineRunning, engineTurning} from "./engine-logic.mjs";
import {SUPPLY_PSI} from "./bleed-logic.mjs";
import {FLAP_POSITIONS, flapsInPlace, flapsWaitFor, slatsInPlace} from "./flight-controls-logic.mjs";
import {pumpsOff} from "./fuel-logic.mjs";
import {yellowPumpRunning} from "./hydraulic-logic.mjs";
import {IR_NAV, irNavigates, irSecondsLeft} from "./inertial-logic.mjs";
import {NOSE_POSITIONS, STROBE_POSITIONS} from "./exterior-lights-logic.mjs";
import {lightsDue} from "./departure-logic.mjs";
import {crewNear, howOff, isLit, isMissing, lightsAt, waitsForFuel} from "./lights-order-logic.mjs";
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

/** What the next engine needs, as the guide of the departure has it: ENG MASTER only while a press there does not end a start. */
const engineNeeds = s => startStep(s, engineRunning(s, 1) ? 0 : 1);
const START_WAITS = {runningDown: "引擎停轉", apuStarting: "APU 啟動", apuTooFast: "APU 停轉", air: "引氣壓力"};
/** What the start waits for by itself, or "". */
const startWaits = s => {const {id, number, control} = engineNeeds(s); return both(engineRunning)(s) || control ? "" : START_WAITS[id] || number + " 號引擎啟動";};

const mastersOff = s => !s.engineMasters.some(Boolean);
/**
 * What the flaps need to go in, with the engines off: {go, todo} for what the user can do, {wait} for what goes on by itself.
 * The yellow electric pump is the only one that turns then; the slats get its pressure through the PTU.
 */
function flapsIn(s) {
  if (s.flapLever !== 0 || flapsInPlace(s) && slatsInPlace(s)) return {go: {id: "FlapsLever"}};
  if (!flapsWaitFor(s).length) return {wait: "襟翼收回中"};
  const ask = (go, what) => ({go, todo: "襟翼沒液壓，" + what});
  if (!s.externalConnected && s.ground.services.power) return {wait: "接上外部電源線"};
  if (!hasAc(s)) return !s.externalConnected ? ask({service: true}, "請地勤接電源") : s.externalPower ? ask({id: "BusTieBtn"}, "打開 BUS TIE") : ask({id: "ExtPwrBtn"}, "打開 EXT PWR");
  if (!yellowPumpRunning(s)) return ask({id: "YellowElecPump"}, "打開 ELEC 黃");
  return s.hydraulics.ptu ? {wait: "液壓建立中"} : ask({id: "PTU2"}, "打開 PTU");
}
const flapsNow = s => flapsInPlace(s) && slatsInPlace(s) ? "已到位" : s.flapLever !== 0 || !flapsWaitFor(s).length ? "尚未到位" : "沒有液壓";

const CLEARANCE = {runway: "進跑道許可", takeoff: "起飛許可"};
const tooEarly = s => s.departure.stage === "parked" || crewNear(s);
/**
 * A row for the lights of one moment, as the departure asks for them. What dazzles the crew waits until they have walked away;
 * when it is on before, it has to go out first. The last ones wait for their clearance.
 */
function lightRow(label, moment, now, rowsOf = () => lightsAt(moment)) {
  const early = s => tooEarly(s) ? rowsOf(s).find(row => !row.beside && isLit(row, s)) : undefined;
  const missing = s => rowsOf(s).filter(row => isMissing(row, s)), next = s => missing(s).find(row => !waitsForFuel(row, s));
  const waitsFor = s => tooEarly(s) && !rowsOf(s)[0].beside ? "地勤走開" : lightsDue(s, moment) ? "" : CLEARANCE[moment];
  return {
    label, now: s => now(s) + (early(s) ? "，先" + howOff(early(s), true) : ""),
    done: s => !missing(s).length && !waitsFor(s), go: s => ({id: (early(s) || next(s) || rowsOf(s)[0]).id}),
    wait: s => early(s) ? "" : waitsFor(s) || (missing(s).length && !next(s) ? "加油完成" : ""),
    todo: s => early(s) ? howOff(early(s)) : undefined
  };
}
const signs = () => lightsAt("push");

/**
 * label; done(s): what is ticked; now(s): the state at present in words; go(s): the control or service to go to.
 * wait(s): what goes on by itself, so that there is nothing to press; todo(s): what to do when the label does not say it.
 */
const PARTS = [
  {title: "供電與慣性", items: [
    {label: "電池 1、2", done: s => s.batteries.every(Boolean), now: s => s.batteries.map((on, i) => (on ? "AUTO " : "OFF ") + batteryVolts(s, i).toFixed(1) + " V").join("　"),
      go: s => ({id: s.batteries[0] ? "BatteryBtn2" : "BatteryBtn1"})},
    {label: "備用儀表", done: isisReady, now: s => isisReady(s) ? "正常" : isisStarting(s) ? "初始化，約 " + Math.ceil(isisSecondsLeft(s) / 10) * 10 + " 秒" : "沒有電力", go: () => ({view: "main"})},
    {label: "交流電", done: hasAc, now: s => SOURCE[busSource(s, 0) || busSource(s, 1)] || "沒有電力", go: () => ({id: "ExtPwrBtn"})},
    {id: "inertial", label: "慣性系統", done: s => [0, 1, 2].every(i => irNavigates(s, i)), now: inertialNow,
      go: s => ({id: "IR" + (Math.max(0, s.ir.findIndex(position => position !== IR_NAV)) + 1) + "ModeKnb"})},
    {id: "brake", label: "停留煞車", done: s => s.parkingBrake, now: s => s.parkingBrake ? "已設定" : "已放開", go: () => ({id: "ParkBrk"})}
  ]},
  {title: "啟動引擎之前", items: [
    {id: "pumps", label: "燃油泵", done: s => !pumpsOff(s).length, now: s => (PUMPS - pumpsOff(s).length) + "／" + PUMPS + " 開啟", go: s => ({id: PUMP_BUTTONS[pumpsOff(s)[0] ?? 0]})},
    {label: "啟動用空氣", done: s => s.bleedPsi.every(psi => psi === SUPPLY_PSI), now: s => s.bleedPsi.map(Math.round).join("／") + " PSI", wait: s => s.apuStarting ? "APU 啟動" : "",
      go: s => ({id: s.apuAvailable ? "APUBleedBtn" : s.apuMaster ? "APUStartBtn" : "APUMasterBtn"})},
    {id: "doors", label: "艙門", done: s => doorsClosed(s) && accessClosed(s), now: s => !doorsClosed(s) ? "有艙門未關" : accessClosed(s) ? "全部關閉" : "有蓋子未關", go: () => ({service: true})},
    {label: "引擎周圍", done: s => s.ground.startClearance, now: s => s.ground.startClearance ? "已許可啟動" : "尚未許可", go: () => ({service: true})},
    {label: "防撞燈", done: s => s.beacon, now: s => onOff(s.beacon), wait: s => s.beacon || lightsDue(s, "clear") ? "" : "地面淨空", go: () => ({id: "BeaconLtSwtch"})}
  ]},
  {title: "啟動引擎之後", items: [
    {id: "engines", label: "引擎 1、2", done: both(engineRunning), now: s => running(s) + "／2 慢車",
      wait: startWaits, go: s => ({id: both(engineRunning)(s) ? "Lcutoff" : engineNeeds(s).control})},
    {id: "mode", label: "ENG MODE", done: s => both(engineRunning)(s) && s.engineMode === 0, now: s => ["CRANK", "NORM", "IGN/START"][s.engineMode + 1], go: () => ({id: "eng_mode"})},
    {id: "generators", label: "引擎發電機", done: both(generatorOnline), now: s => [0, 1].filter(i => generatorOnline(s, i)).length + "／2 供電", go: s => ({id: generatorOnline(s, 0) && !generatorOnline(s, 1) ? "Gen2Btn" : "Gen1Btn"})},
    {id: "external", label: "外部電源", done: s => both(generatorOnline)(s) && !s.externalPower, now: s => onOff(s.externalPower), go: () => ({id: "ExtPwrBtn"})},
    {id: "apu", label: "APU", done: s => both(engineRunning)(s) && !s.apuMaster && !s.apuBleed, now: s => s.apuAvailable ? "運轉中" : s.apuMaster ? "主開關開" : "關", go: s => ({id: s.apuBleed ? "APUBleedBtn" : "APUMasterBtn"})}
  ]},
  {title: "停妥之後", items: [
    {label: "停留煞車", done: s => s.parkingBrake, now: s => s.parkingBrake ? "已設定" : "已放開", go: () => ({id: "ParkBrk"})},
    {label: "引擎 1、2", done: s => !either(engineTurning)(s), now: s => either(engineTurning)(s) ? "仍在轉動" : "已停止",
      wait: s => either(engineTurning)(s) && mastersOff(s) ? "引擎停轉" : "", go: s => ({id: s.engineMasters[0] ? "Lcutoff" : "Rcutoff"})},
    {label: "防撞燈", done: s => !s.beacon && !either(engineTurning)(s), now: s => onOff(s.beacon),
      wait: s => !s.beacon && either(engineTurning)(s) ? "引擎停轉" : "", go: () => ({id: "BeaconLtSwtch"})},
    {label: "燃油泵", done: s => pumpsOff(s).length === PUMPS, now: s => (PUMPS - pumpsOff(s).length) + "／" + PUMPS + " 開啟",
      go: s => ({id: PUMP_BUTTONS[Math.max(0, s.fuel.pumps.indexOf(true))]})},
    {label: "襟翼", done: s => s.flapLever === 0 && flapsInPlace(s) && slatsInPlace(s),
      now: s => "手柄 " + FLAP_POSITIONS[s.flapLever] + "，" + flapsNow(s), wait: s => flapsIn(s).wait, todo: s => flapsIn(s).todo, go: s => flapsIn(s).go}
  ]},
  {title: "燈光與標示", items: [
    lightRow("航行燈、標誌燈", "stand", s => onOff(s.exteriorLights.navLogo > 0)),
    {id: "signs", ...lightRow("三個標示", "push", s => signs().filter(row => !isMissing(row, s)).length + "／" + signs().length + " 已設定")},
    lightRow("滑行燈", "taxi", s => "NOSE " + NOSE_POSITIONS[s.exteriorLights.nose] + "，TURN OFF " + (s.exteriorLights.turnoff ? "ON" : "OFF")),
    lightRow("頻閃燈", "runway", s => STROBE_POSITIONS[s.exteriorLights.strobe]),
    lightRow("落地燈、起飛燈", "takeoff", s => s.exteriorLights.landing.filter(position => position === 2).length + "／2，NOSE " + NOSE_POSITIONS[s.exteriorLights.nose])
  ]}
];

/** The same item for the lists that are read aloud, see checklist-read-logic.mjs: {label, done, now, go}. */
export const checkItem = id => PARTS.flatMap(({items}) => items).find(item => item.id === id);

export const CHECKLIST_PAGE = {
  id: "checklist", on: true, title: "檢查單", parts: PARTS.map(part => part.title),
  note: "簡化示範，非真實檢查單。點一列帶你過去",
  rows: (s, part) => PARTS[part].items.map(({label, done, now, go, wait, todo}) => {
    const ok = !!done(s), waiting = wait?.(s) || "";
    return {label, value: now(s), done: ok, tone: ok ? "green" : "", go: waiting ? undefined : go(s), wait: waiting, todo: todo?.(s) || label};
  })
};
export const partDone = (s, part) => PARTS[part].items.every(item => item.done(s));
