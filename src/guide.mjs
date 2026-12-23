// SPDX-License-Identifier: GPL-2.0-only
// Pure UI logic: the next step of the simplified ground demo, clock texts and the frame-rate verdict.
import {generatorOnline, hasAc} from "./electrical-logic.mjs";
import {apuStartPercent, apuTooFast} from "./apu-logic.mjs";
import {START_ORDER, engineRunning, engineStarting, faultText, starterRefusal} from "./engine-logic.mjs";
import {serviceStatus} from "./ground-panel-logic.mjs";
import {controlById} from "./controls.mjs";
import {PUMP_BUTTONS} from "./controls-fuel.mjs";
import {pumpsOff} from "./fuel-logic.mjs";
import {IR_NAV, irSecondsLeft} from "./inertial-logic.mjs";
import {START_CHECKS, openStartCheck} from "./start-checks-logic.mjs";
import {countdown} from "./timing-logic.mjs";
// Button texts come from the control registry.
export {legend, stateText} from "./controls.mjs";

const bothRunning = s => engineRunning(s, 0) && engineRunning(s, 1);
// Preparations count as done once both engines run, although the APU and ground power are then switched off again.
const until = done => s => done(s) || bothRunning(s);

/** What to do about ENG MASTER; explains why a start did not work. */
function masterAdvice(s, i) {
  const name = "ENG MASTER " + (i + 1), fault = s.engines[i].fault;
  if (fault === "NO_AIR" || fault === "AIR_LOST") return faultText(fault) + "。確認 APU BLEED 與 X BLEED，再關閉 " + name;
  if (fault) return faultText(fault) + "。請先關閉 " + name;
  if (s.engineMasters[i]) return "先關閉 " + name + "，再重新打開";
  return "打開 " + name + "，啟動 " + (i + 1) + " 號引擎，約需 1 分鐘";
}
/** On the way to idle. A dry crank turns too, but it never gets there. */
const startUnderWay = (s, i) => s.engineMasters[i] && engineStarting(s, i) && (s.engines[i].fuelArmed || s.engines[i].phase === "lit");
const startProgress = (s, i) => engineRunning(s, i) ? "" : (i + 1) + " 號引擎啟動中，N2 " + Math.floor(s.engines[i].n2) + "%，約 70% 穩定";
const [FIRST, SECOND] = START_ORDER;
const startEngine = (i, wait) => ({
  id: ["Lcutoff", "Rcutoff"][i], position: s => s.engineMasters[i] ? 1 : 0, text: s => masterAdvice(s, i), // ON is in front
  detour: s => s.engineMasters[i] ? null : s.crossBleed === 0 ? {id: "XbleedKnb", position: 1, text: "把 X BLEED 轉到 AUTO，讓空氣送到兩側"} : openStartCheck(s)?.fix,
  done: until(s => startUnderWay(s, i) || engineRunning(s, i)),
  wait: s => wait(s) || (s.engineMasters[i] ? "" : starterRefusal(s, i))
});

// id: a cockpit control; service: a ground service instead of a control.
// done(state): this step needs no action. wait(state): "" or what the user has to wait for before this step makes sense.
// position: the wanted position of a control with several; like the text it may depend on the state.
// detour(state): another control to set first, because the user has changed something the step relies on.
export const STEPS = Object.freeze([
  {id: "BatteryBtn1", text: "接通 1 號電池", done: s => s.batteries[0]},
  {id: "BatteryBtn2", text: "接通 2 號電池", done: s => s.batteries[1]},
  {id: "ExtPwrBtn", text: "接上地面電源，螢幕會亮起", done: hasAc,
    detour: s => !s.busTie ? {id: "BusTieBtn", text: "把 BUS TIE 恢復 AUTO，外部電源才送得進來"}
      : !s.externalConnected && !s.ground.services.power ? {service: "power", text: "請地勤接上外部電源線"} : null,
    wait: s => s.externalConnected || !s.ground.services.power ? "" : serviceStatus(s, "power").text},
  {id: "IR1ModeKnb", position: IR_NAV, text: "把 1 號慣性系統轉到 NAV，開始校準", done: s => s.ir[0] === IR_NAV},
  {id: "IR2ModeKnb", position: IR_NAV, text: "把 2 號慣性系統轉到 NAV", done: s => s.ir[1] === IR_NAV},
  // The alignment takes minutes and goes on by itself, so no step waits for it.
  {id: "IR3ModeKnb", position: IR_NAV, text: "把 3 號慣性系統轉到 NAV，校準時先做別的", done: s => s.ir[2] === IR_NAV},
  {id: "APUMasterBtn", text: "打開 APU 主開關", done: until(s => s.apuMaster)},
  {id: "APUStartBtn", text: "啟動 APU，約需 1 分鐘", done: until(s => s.apuStarting || s.apuAvailable), wait: s => apuTooFast(s) ? "APU 停轉中，轉慢之後才能再啟動" : ""},
  {id: "APUBleedBtn", text: "接通 APU 引氣，提供啟動引擎的壓縮空氣", done: until(s => s.apuBleed), wait: s => s.apuAvailable ? "" : "APU 啟動中，" + apuStartPercent(s) + "%"},
  {id: PUMP_BUTTONS[0], text: "打開六個燃油泵", done: until(s => !pumpsOff(s).length),
    detour: s => ({id: PUMP_BUTTONS[pumpsOff(s)[0]], text: "打開六個燃油泵，還有 " + pumpsOff(s).length + " 個"})},
  {...START_CHECKS[0].fix, done: until(s => s.ground.startClearance),
    wait: s => s.ground.services.clearance ? serviceStatus(s, "clearance").text : ""},
  {...START_CHECKS[1].fix, done: s => s.beacon},
  {id: "eng_mode", position: 2, text: "把 ENG MODE 轉到 IGN/START", done: until(s => s.engineMode === 1)},
  startEngine(FIRST, () => ""),
  startEngine(SECOND, s => startProgress(s, FIRST)),
  {id: "eng_mode", position: 1, text: "兩具引擎都穩定了，把 ENG MODE 轉回 NORM", done: s => bothRunning(s) && s.engineMode === 0, wait: s => startProgress(s, 0) || startProgress(s, 1)},
  {id: "APUBleedBtn", text: "關閉 APU 引氣，改由引擎供氣", done: s => !s.apuBleed},
  {id: "ExtPwrBtn", text: "關閉外部電源，改由引擎發電機供電", done: s => !s.externalPower,
    detour: s => generatorOnline(s, 0) || generatorOnline(s, 1) ? null : {id: "Gen1Btn", text: "打開 GEN 1，讓引擎發電機供電"}},
  {id: "APUMasterBtn", text: "關閉 APU", done: s => !s.apuMaster},
  {id: "FlapsLever", position: 1, text: "把襟翼手柄放到 1，再到機外看機翼", done: s => s.flapLever > 0}
]);

/**
 * The next thing to do, or null. `id` (with its inside `view` and perhaps a `position`) or `service` says what to press;
 * while `waiting`, `text` says what is going on instead.
 */
export function nextStep(s) {
  const index = STEPS.findIndex(step => !step.done(s));
  if (index < 0) return null;
  const step = STEPS[index], waitText = step.wait?.(s) || "", {id, service, text, position} = step.detour?.(s) || step;
  return {
    index, total: STEPS.length, id, service, position: typeof position === "function" ? position(s) : position, view: id && controlById(id).views[0],
    text: waitText || (typeof text === "function" ? text(s) : text), waiting: waitText !== ""
  };
}

/** Said once there is no step left. */
export function closingText(s) {
  const left = irSecondsLeft(s);
  return "逐步引導完成。" + (left ? "慣性系統還要校準 " + countdown(left) + "。" : "") + "可以到機外看看，或重設為冷艙再走一次";
}

export function clockText(hours){
  const minutes=((Math.round(hours*60)%1440)+1440)%1440;
  return String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
}
// Songshan local time (UTC+8, no daylight saving) independent of the visitor's own zone.
export function taipeiHours(date){return ((date.getUTCHours()+8)%24)+date.getUTCMinutes()/60;}
export function benchmarkVerdict(r){
  if(!r||r.samples<120)return "樣本太少，請重新測試";
  if(r.avgFps>=58&&r.p1Fps>=50)return "穩定 60 幀";
  if(r.avgFps>=55)return "接近 60 幀，偶爾掉幀";
  return "未達 60 幀";
}
