// SPDX-License-Identifier: GPL-2.0-only
// Pure UI logic: the next step of the simplified ground demo, clock texts and the frame-rate verdict.
import {apuBlockedBy} from "./access-logic.mjs";
import {generatorOnline, hasAc} from "./electrical-logic.mjs";
import {apuStartPercent, apuTooFast} from "./apu-logic.mjs";
import {START_ORDER, engineRunning, engineStarting, faultText, starterRefusal} from "./engine-logic.mjs";
import {serviceStatus} from "./ground-panel-logic.mjs";
import {serviceById} from "./ground-services.mjs";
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
const startProgress = (s, i) => engineRunning(s, i) ? "" : (i + 1) + " 號引擎啟動中，N2 " + Math.floor(s.engines[i].n2) + "%，約 " + STABLE_N2 + "% 穩定";
const STABLE_N2 = 70;
const engineShare = (s, i) => engineStarting(s, i) ? s.engines[i].n2 / STABLE_N2 : null;
/** How far a crew has got on its way or with its work; unknown while it waits for somebody else. */
const crewShare = (s, id) => { const stay = s.ground.services[id]; return stay && stay.phase !== "waiting" ? stay.progress : null; };
const [FIRST, SECOND] = START_ORDER;
const startEngine = (i, wait) => ({
  short: "MASTER " + (i + 1) + " → ON", why: s => s.engines[i].fault ? "" : i === FIRST ? "慣例先啟動 " + (i + 1) + " 號；供油與點火會自動進行。" : "做法和 " + (FIRST + 1) + " 號相同。",
  share: s => i === SECOND ? engineShare(s, FIRST) : null,
  id: ["Lcutoff", "Rcutoff"][i], position: s => s.engineMasters[i] ? 1 : 0, text: s => masterAdvice(s, i), // ON is in front
  detour: s => s.engineMasters[i] ? null : s.crossBleed === 0 ? {id: "XbleedKnb", position: 1, text: "把 X BLEED 轉到 AUTO，讓空氣送到兩側", why: "關著時，APU 的空氣到不了 2 號引擎。"} : openStartCheck(s)?.fix,
  done: until(s => startUnderWay(s, i) || engineRunning(s, i)),
  wait: s => wait(s) || (s.engineMasters[i] ? "" : starterRefusal(s, i))
});

/** The same reason whether it is a step or something to put right on the way, see start-checks-logic.mjs. */
const REASONS = Object.freeze({
  clearance: "運轉的引擎會吸入、也會吹倒附近的人和物。",
  BeaconLtSwtch: "紅色閃光警告附近的人不要靠近。",
  ParkBrk: "引擎運轉時，飛機才不會移動。"
});

// id: a cockpit control; service: a ground service instead of a control.
// done(state): this step needs no action. wait(state): "" or what the user has to wait for before this step makes sense.
// position: the wanted position of a control with several; like the text it may depend on the state.
// detour(state): another control to set first, because the user has changed something the step relies on.
// waits: the procedure of procedures-logic.mjs that is waited for, if the user can let time run faster meanwhile.
// why: one plain reason for beginners. short: the line in the list of all steps. share(state): 0-1 of what is waited for,
// or null while nobody can say.
export const STEPS = Object.freeze([
  {id: "BatteryBtn1", text: "接通 1 號電池",
    short: "BAT 1", why: "電池先供電給最基本的設備。", done: s => s.batteries[0]},
  {id: "BatteryBtn2", text: "接通 2 號電池",
    short: "BAT 2", why: "兩顆電池互為備援。", done: s => s.batteries[1]},
  {id: "ExtPwrBtn", text: "接上地面電源，螢幕會亮起",
    short: "EXT PWR", why: "改由地面供電，不再消耗電池。", waits: "power", share: s => crewShare(s, "power"), done: hasAc,
    detour: s => !s.busTie ? {id: "BusTieBtn", text: "把 BUS TIE 恢復 AUTO，外部電源才送得進來", why: "它把各組電路接在一起。"}
      : !s.externalConnected && !s.ground.services.power ? {service: "power", text: "請地勤接上外部電源線", why: "電源線已經拔除，EXT PWR 沒有電可用。"} : null,
    wait: s => s.externalConnected || !s.ground.services.power ? "" : serviceStatus(s, "power").text},
  {id: "IR1ModeKnb", position: IR_NAV, text: "把 1 號慣性系統轉到 NAV，開始約 5 分半的校準",
    short: "IR 1 → NAV", why: "機長的螢幕靠它顯示姿態與航向。", done: s => s.ir[0] === IR_NAV},
  {id: "IR2ModeKnb", position: IR_NAV, text: "把 2 號慣性系統轉到 NAV",
    short: "IR 2 → NAV", why: "副駕駛的螢幕用這一組。", done: s => s.ir[1] === IR_NAV},
  {id: "IR3ModeKnb", position: IR_NAV, text: "把 3 號慣性系統轉到 NAV，校準時先做別的",
    short: "IR 3 → NAV", why: "第三組是備援。", done: s => s.ir[2] === IR_NAV},
  {id: "APUMasterBtn", text: "打開 APU 主開關",
    short: "APU 主開關", why: "APU 是機尾的小渦輪，能供電也能供氣。", done: until(s => s.apuMaster)},
  {id: "APUStartBtn", text: "啟動 APU，約需 1 分鐘",
    short: "啟動 APU", why: "啟動引擎要用它的壓縮空氣。", waits: "apu", share: s => apuTooFast(s) ? 1 - s.apuN / 100 : null,
    done: until(s => s.apuStarting || s.apuAvailable),
    wait: s => apuTooFast(s) ? "APU 停轉中，轉慢之後才能再啟動" : apuBlockedBy(s) && s.ground.services.clearance ? "地勤淨空中，會一起關上 APU 艙門" : "",
    detour: s => apuBlockedBy(s) ? {service: "clearance", text: "請地勤淨空飛機周圍，並關上 APU 艙門", why: apuBlockedBy(s) + "，不能啟動 APU。"} : null},
  {id: "APUBleedBtn", text: "接通 APU 引氣，提供啟動引擎的壓縮空氣",
    short: "APU 引氣", why: "起動機靠這股空氣轉動引擎。", waits: "apu", share: s => s.apuStarting ? apuStartPercent(s) / 100 : null,
    done: until(s => s.apuBleed), wait: s => s.apuAvailable ? "" : "APU 啟動中，" + apuStartPercent(s) + "%"},
  {id: PUMP_BUTTONS[0], text: "打開六個燃油泵",
    short: "六個燃油泵", why: "燃油泵把油從油箱送往引擎。", done: until(s => !pumpsOff(s).length),
    detour: s => ({id: PUMP_BUTTONS[pumpsOff(s)[0]], text: "打開六個燃油泵，還有 " + pumpsOff(s).length + " 個"})},
  {...START_CHECKS[0].fix, short: "淨空並許可開車", why: REASONS.clearance, waits: "clearance", share: s => crewShare(s, "clearance"), done: until(s => s.ground.startClearance),
    wait: s => s.ground.services.clearance ? serviceStatus(s, "clearance").text : ""},
  {...START_CHECKS[1].fix, short: "BEACON → ON", why: REASONS.BeaconLtSwtch, done: s => s.beacon},
  {id: "eng_mode", position: 2, text: "把 ENG MODE 轉到 IGN/START",
    short: "ENG MODE → IGN", why: "告訴系統：接下來要啟動引擎。", done: until(s => s.engineMode === 1)},
  startEngine(FIRST, () => ""),
  startEngine(SECOND, s => startProgress(s, FIRST)),
  {id: "eng_mode", position: 1, text: "兩具引擎都穩定了，把 ENG MODE 轉回 NORM",
    short: "ENG MODE → NORM", why: "啟動完成，回到平常的位置。", share: s => engineShare(s, 0) ?? engineShare(s, 1),
    done: s => bothRunning(s) && s.engineMode === 0, wait: s => startProgress(s, 0) || startProgress(s, 1)},
  {id: "APUBleedBtn", text: "關閉 APU 引氣，改由引擎供氣",
    short: "關 APU 引氣", why: "引擎運轉後自己就能供氣。", done: s => !s.apuBleed},
  {id: "ExtPwrBtn", text: "關閉外部電源，改由引擎發電機供電",
    short: "關外部電源", why: "發電機接手後，地面電源就能撤走。", done: s => !s.externalPower,
    detour: s => generatorOnline(s, 0) || generatorOnline(s, 1) ? null : {id: "Gen1Btn", text: "打開 GEN 1，讓引擎發電機供電", why: "現在就關外部電源，會失去這份電力。"}},
  {id: "APUMasterBtn", text: "關閉 APU",
    short: "關 APU", why: "引擎已經供電也供氣，不再需要它。", done: s => !s.apuMaster},
  {id: "FlapsLever", position: 1, text: "把襟翼手柄放到 1，再到機外看機翼",
    short: "FLAPS → 1", why: "襟翼讓機翼在低速時有更多升力。", done: s => s.flapLever > 0}
]);

/**
 * The next thing to do, or null. `id` (with its inside `view` and perhaps a `position`) or `service` says what to press,
 * `label` and `goal` how that and its position are called on the panel; while `waiting`, `text` says what is going on
 * instead, `share` how far that is, 0-1 or null, and `waits` the id of that procedure or "". `why` is a reason for beginners.
 */
export function nextStep(s) {
  const index = STEPS.findIndex(step => !step.done(s));
  if (index < 0) return null;
  const step = STEPS[index], waitText = step.wait?.(s) || "", detour = step.detour?.(s), {id, service, text, position} = detour || step;
  const control = id && controlById(id), wanted = typeof position === "function" ? position(s) : position;
  return {
    index, total: STEPS.length, id, service, position: wanted, view: control && control.views[0],
    label: control ? control.panelLabel || control.label : serviceById(service).label, goal: control?.positions?.[wanted] || "",
    why: detour?.why || detour && REASONS[id || service] || (typeof step.why === "function" ? step.why(s) : step.why),
    text: waitText || (typeof text === "function" ? text(s) : text), waiting: waitText !== "", share: waitText ? step.share?.(s) ?? null : null,
    waits: waitText && step.waits || ""
  };
}
/** Every step for the list: ticked up to the present one. A cold aircraft already is what later steps ask for, "APU off". */
export function stepList(s) {
  const now = nextStep(s)?.index ?? STEPS.length;
  return STEPS.map((step, i) => ({text: step.short, done: i < now, now: i === now}));
}

/** What goes on by itself when there is no step left, or "". */
export function closingText(s) {
  const left = irSecondsLeft(s);
  return left ? "慣性系統還要校準 " + countdown(left) + "。" : "";
}
/** After dark, when the panel is drawn darker with its names lit. The same hours as isNight() of environment-logic.mjs. */
export const isDark=hours=>hours<5.25||hours>=19;
export function clockText(hours){
  const minutes=((Math.round(hours*60)%1440)+1440)%1440;
  return String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
}
// Songshan local time (UTC+8, no daylight saving) independent of the visitor's own zone.
export function taipeiHours(date){return ((date.getUTCHours()+8)%24)+date.getUTCMinutes()/60;}
/** The hour a button of the scene stands for; "now" is the clock at Songshan, in quarters of an hour as the slider. */
export const hourOf=(name,date=new Date())=>name==="now"?Math.round(taipeiHours(date)*4)/4%24:Number(name);
export function benchmarkVerdict(r){
  if(!r||r.samples<120)return "樣本太少，請重新測試";
  if(r.avgFps>=58&&r.p1Fps>=50)return "穩定 60 幀";
  if(r.avgFps>=55)return "接近 60 幀，偶爾掉幀";
  return "未達 60 幀";
}
