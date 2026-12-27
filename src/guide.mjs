// SPDX-License-Identifier: GPL-2.0-only
// Pure UI logic: the next step of the simplified ground demo, clock texts and the frame-rate verdict.
import {apuBlockedBy} from "./access-logic.mjs";
import {generatorOnline, hasAc, hasDc, ownPower} from "./electrical-logic.mjs";
import {apuStartPercent, apuTooFast} from "./apu-logic.mjs";
import {FOOT} from "./air-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {PURSER_CLOSES, asksToClose} from "./cabin-door-logic.mjs";
import {serviceStatus} from "./ground-panel-logic.mjs";
import {serviceById} from "./ground-services.mjs";
import {controlById} from "./controls.mjs";
import {PUMP_BUTTONS} from "./controls-fuel.mjs";
import {pumpsOff} from "./fuel-logic.mjs";
import {IR_NAV, irSecondsLeft} from "./inertial-logic.mjs";
import {START_CHECKS} from "./start-checks-logic.mjs";
import {dazzlingNow, howOff, isMissing, lightsAt} from "./lights-order-logic.mjs";
import {END_HEIGHT} from "./takeoff-speeds-logic.mjs";
import {countdown} from "./timing-logic.mjs";
import {TASKS, isLoading} from "./load-logic.mjs";
import {PURSER_ASKS, atWork, boardingAfter, fuelToCome, toCall, workingText} from "./turnaround-logic.mjs";
// Button texts come from the control registry.
export {legend, stateText} from "./controls.mjs";

const bothRunning = s => engineRunning(s, 0) && engineRunning(s, 1);
// Preparations count as done once both engines run, although the APU and ground power are then switched off again.
const until = done => s => done(s) || bothRunning(s);

/** How far a crew has got on its way or with its work; unknown while it waits for somebody else. */
const crewShare = (s, id) => { const stay = s.ground.services[id]; return stay && stay.phase !== "waiting" ? stay.progress : null; };

/** The same reason whether it is a step or something to put right on the way, see start-checks-logic.mjs. */
const REASONS = Object.freeze({
  clearance: "門和蓋子都關好、人和車都離開，才能後推。引擎等推出去再啟動。"
});

const CALL_REASONS = Object.freeze({
  stairs: "旅客從這裡上機；靠妥後左前門會打開。",
  fuelling: "先加油再登機；旅客在機上時加油，真實要另外申請。",
  loadForward: "行李分前後兩個貨艙，前面的先叫。",
  loadAft: "行李分前後兩個貨艙，可以同時裝。",
  catering: "餐車從右前門換進來。",
  boarding: "客艙檢查完，機長說可以，旅客才上來。"
});
const callText = (id, left) => id === "boarding" ? PURSER_ASKS + "按「旅客登機」回答可以" : "呼叫地勤：" + serviceById(id).label + "（還有 " + left + " 項）";
/** The number can still be changed; once the crew is called it cannot. */
const choice = (s, id) => TASKS[id] && !isLoading(s, TASKS[id].load) ? "，呼叫前可以先選數量" : "";
const signsLeft = s => lightsAt("push").filter(row => Object.hasOwn(SIGN_REASONS, row.id) && isMissing(row, s));
const SIGN_REASONS = Object.freeze({
  SeatBeltSwtch: "加完油、要推出了，請客艙裡的人坐好。",
  NoSmokingSwtch: "AUTO 會跟著起落架：放下時亮，收起時熄。",
  EmerExtLtSwtch: "平常不亮；萬一斷電，出口的燈會自己亮。"
});

const engineGives = s => generatorOnline(s, 0) || generatorOnline(s, 1);
/** The switch that is missing between a source of the aircraft and the screens. */
const powerSwitch = s => !s.apuAvailable ? {id: "Gen1Btn", text: "打開 GEN 1，讓引擎發電機供電"}
  : !s.apuGenerator ? {id: "APUGenBtn", text: "打開 APU GEN，讓 APU 供電"} : {id: "BusTieBtn", text: "把 BUS TIE 恢復 AUTO，讓 APU 的電送到螢幕"};
/** Nobody has to wait until the crew at the nose has gone. */
const cableGoes = s => {const stay = s.ground.services.power; return !stay || stay.cancel || stay.phase === "leaving" || stay.next === "leaving";};

const AT_NOSE = ["power", "clearance"];
/** Nobody is called to the nose while a light shines there: it goes out first, see noseRefusal() in lights-order-logic.mjs. */
function darkFirst(s, {service}) {
  const row = AT_NOSE.includes(service) && dazzlingNow(s);
  return row ? {id: row.id, position: row.dark, text: "先" + howOff(row) + "，再請地勤過來", why: "地勤要到機頭前工作，燈會照到他們的眼睛。"} : null;
}

const DETOUR_LOOK = "看這個開關：位置或燈號變了";

// id: a cockpit control; service: a ground service instead of a control.
// done(state): this step needs no action. wait(state): "" or what the user has to wait for before this step makes sense.
// position: the wanted position of a control with several; like the text it may depend on the state.
// detour(state): another control to set first, because the user has changed something the step relies on.
// waits: the procedure of procedures-logic.mjs that is waited for; it may depend on the state.
// look: where to look once it is done, and what is to be seen there. many: one step with several buttons, ticked once.
// why: one plain reason for beginners. short: the line in the list of all steps. share(state): 0-1 of what is waited for,
// or null while nobody can say.
// needs(state): all that this step really needs, so it can be done while an earlier one waits. Without it, a step needs
// every earlier one.
export const STEPS = Object.freeze([
  {id: "BatteryBtn1", text: "接通 1 號電池",
    short: "BAT 1", look: "看按鈕：OFF 熄了，代表接通", why: "電池先供電給最基本的設備。", done: s => s.batteries[0]},
  {id: "BatteryBtn2", text: "接通 2 號電池",
    short: "BAT 2", look: "備用儀表也有電了：約 90 秒準備好", why: "兩顆電池互為備援。", done: s => s.batteries[1]},
  {id: "ExtPwrBtn", text: "接上地面電源，螢幕會亮起",
    short: "EXT PWR", look: "看主儀表板：螢幕都亮起來了", why: "改由地面供電，不再消耗電池。", waits: "power", share: s => crewShare(s, "power"), done: hasAc,
    detour: s => !s.busTie ? {id: "BusTieBtn", text: "把 BUS TIE 恢復 AUTO，外部電源才送得進來", why: "它把各組電路接在一起。"}
      : !s.externalConnected && !s.ground.services.power ? {service: "power", text: "請地勤接上外部電源線", why: "電源線已經拔除，EXT PWR 沒有電可用。"} : null,
    wait: s => s.externalConnected || !s.ground.services.power ? "" : serviceStatus(s, "power").text},
  {id: "NavLogoLtSwtch", position: 1, text: "打開航行燈與標誌燈，把 NAV & LOGO 轉到 1",
    short: "NAV & LOGO → 1", look: "從機外看：左翼尖紅、右翼尖綠，尾翼也亮", why: "有電就開，讓別人看得到飛機；地勤在旁邊也可以亮。", needs: hasAc, done: s => s.exteriorLights.navLogo > 0},
  {id: "IR1ModeKnb", position: IR_NAV, text: "把 1 號慣性系統轉到 NAV，開始約 5 分半的校準",
    short: "IR 1 → NAV", look: "看機長的螢幕：約 30 秒後姿態先回來", why: "機長的螢幕靠它顯示姿態與航向。", done: s => s.ir[0] === IR_NAV},
  {id: "IR2ModeKnb", position: IR_NAV, text: "把 2 號慣性系統轉到 NAV",
    short: "IR 2 → NAV", look: "看副駕駛的螢幕：姿態先，航向後", why: "副駕駛的螢幕用這一組。", done: s => s.ir[1] === IR_NAV},
  {id: "IR3ModeKnb", position: IR_NAV, text: "把 3 號慣性系統轉到 NAV，校準時先做別的",
    short: "IR 3 → NAV", look: "三組都在校準，可以轉頭逛逛", why: "第三組是備援。", done: s => s.ir[2] === IR_NAV},
  {service: "stairs", short: "呼叫地勤", many: true, needs: hasAc, done: s => !toCall(s).length, waits: s => boardingAfter(s)?.id || "stairs",
    share: s => crewShare(s, boardingAfter(s)?.id || "stairs"),
    wait: s => boardingAfter(s)?.text || (toCall(s)[0] === "stairs" && s.ground.services.stairs ? "登機梯正要離開，走了再叫一次" : ""), look: "從機外看：車子一輛輛開過來",
    text: "呼叫地勤", detour: s => {const {0: id, length} = toCall(s); return {service: id, text: callText(id, length) + choice(s, id), why: CALL_REASONS[id]};}},
  {service: "boarding", short: "等旅客、行李、餐點與加油", look: "都上機了，車輛準備離開", why: "裝載和登機一起進行，等最慢的那一項。",
    done: s => !atWork(s).length, wait: s => "等待旅客上機與裝載：" + workingText(s), waits: s => atWork(s)[0], share: s => crewShare(s, atWork(s)[0])},
  {id: "APUMasterBtn", text: "打開 APU 主開關",
    short: "APU 主開關", look: "看下方螢幕：進氣門正在打開，約 20 秒", why: "加完油才開。它能供電，也能供氣。", needs: s => hasDc(s) && !fuelToCome(s), done: until(s => s.apuMaster)},
  {id: "APUStartBtn", text: "啟動 APU，約需 1 分鐘",
    short: "啟動 APU", look: "看下方螢幕：轉速和溫度會慢慢上升", why: "啟動引擎要用它的壓縮空氣。", waits: "apu", share: s => apuTooFast(s) ? 1 - s.apuN / 100 : null,
    needs: s => hasDc(s) && !fuelToCome(s) && s.apuMaster, done: until(s => s.apuStarting || s.apuAvailable),
    wait: s => apuTooFast(s) ? "APU 停轉中，轉慢之後才能再啟動" : apuBlockedBy(s) && s.ground.services.clearance ? "地勤淨空中，會一起關上 APU 艙門" : "",
    detour: s => apuBlockedBy(s) ? {service: "clearance", text: "請地勤淨空飛機周圍，並關上 APU 艙門", why: apuBlockedBy(s) + "，不能啟動 APU。"} : null},
  {id: "APUBleedBtn", text: "接通 APU 引氣，提供啟動引擎的壓縮空氣",
    short: "APU 引氣", look: "看按鈕：ON 亮了，空氣送往引擎", why: "起動機靠這股空氣轉動引擎。", waits: "apu", share: s => s.apuStarting ? apuStartPercent(s) / 100 : null,
    done: until(s => s.apuBleed), wait: s => s.apuAvailable ? "" : "APU 啟動中，" + apuStartPercent(s) + "%"},
  {id: PUMP_BUTTONS[0], text: "打開六個燃油泵",
    short: "六個燃油泵", look: "看六顆按鈕：OFF 都熄了", many: true, why: "燃油泵把油從油箱送往引擎。", needs: hasAc, done: until(s => !pumpsOff(s).length),
    detour: s => ({id: PUMP_BUTTONS[pumpsOff(s)[0]], text: "打開六個燃油泵，還有 " + pumpsOff(s).length + " 個"})},
  {id: "alt-sel", text: "把 FCU 高度設得比 3,000 呎高，例如 5,000",
    short: "FCU 高度", look: "看遮光罩：ALT 視窗的數字變了", why: "起飛後先爬到這裡；後推後不能再改（示意）。", needs: hasAc, done: s => s.altitude * FOOT > END_HEIGHT},
  {id: "ExtPwrBtn", text: s => "關閉外部電源，改由" + (engineGives(s) ? "引擎發電機" : " APU ") + "供電",
    short: "關外部電源", look: "看螢幕：照常亮著，飛機自己供電了", why: "飛機有自己的電力後，地面電源就能撤走。", waits: "apu", share: s => s.apuStarting ? apuStartPercent(s) / 100 : null,
    done: s => !s.externalPower, wait: s => !ownPower(s) && s.apuStarting ? "APU 啟動中，" + apuStartPercent(s) + "%" : "",
    detour: s => ownPower(s) ? null : {...powerSwitch(s), why: "現在就關外部電源，會失去這份電力。"}},
  {service: "power", text: "請地勤拔掉外部電源線，讓電源車離開",
    short: "拔外部電源線", look: "從機外看：人員在機頭下方拔線", why: "線還接著，飛機就不能後推。", done: cableGoes},
  {...START_CHECKS[0].fix, text: s => asksToClose(s) ? PURSER_CLOSES + "按「" + serviceById("clearance").label + "」回答可以" : START_CHECKS[0].fix.text,
    short: "關艙門並淨空", look: "從機外看：耳機員正在看飛機四周", why: REASONS.clearance, waits: "clearance", share: s => crewShare(s, "clearance"), done: until(s => s.ground.startClearance),
    wait: s => s.ground.services.clearance ? serviceStatus(s, "clearance").text : ""},
  {id: "SeatBeltSwtch", position: 1, text: "設定三個標示",
    short: "SIGNS 三個標示", look: "看上方螢幕：多了 SEAT BELTS 等字", many: true, done: s => !signsLeft(s).length,
    detour: s => {const [{id, want, label}] = signsLeft(s); return {id, position: want, text: "把 " + label + " 轉到 " + controlById(id).positions[want] + "（標示還有 " + signsLeft(s).length + " 個）", why: SIGN_REASONS[id]};}}
]);

/**
 * Which step is asked for: the first that can be done now, or the first open one, to wait for it. keep: the index of the one
 * that the user is asked for already; it stays while it can be done, although an earlier one has become possible.
 */
function openStep(s, keep) {
  const open = STEPS.map((step, i) => i).filter(i => !STEPS[i].done(s));
  const free = open.filter(i => (i === open[0] || STEPS[i].needs?.(s)) && !STEPS[i].wait?.(s));
  return free.includes(keep) ? keep : free[0] ?? open[0] ?? -1;
}
/**
 * The next thing to do, or null. `id` (with its inside `view` and perhaps a `position`) or `service` says what to press,
 * `label` and `goal` how that and its position are called on the panel; while `waiting`, `text` says what is going on
 * instead, `share` how far that is, 0-1 or null, and `waits` the id of that procedure or "". `why` is a reason for beginners, `look` where to look once it is done, and
 * `many` that the same step goes on with another button. keep: see openStep().
 */
export function nextStep(s, keep = -1) {
  const index = openStep(s, keep);
  if (index < 0) return null;
  const step = STEPS[index], waitText = step.wait?.(s) || "", asked = step.detour?.(s), detour = !waitText && darkFirst(s, asked || step) || asked, {id, service, text, position} = detour || step;
  const control = id && controlById(id), wanted = typeof position === "function" ? position(s) : position;
  return {
    index, total: STEPS.length, id, service, position: wanted, view: control && control.views[0],
    label: control ? control.panelLabel || control.label : serviceById(service).label, goal: control?.positions?.[wanted] || "",
    why: detour?.why || detour && REASONS[id || service] || (typeof step.why === "function" ? step.why(s) : step.why),
    text: waitText || (typeof text === "function" ? text(s) : text), waiting: waitText !== "", share: waitText ? step.share?.(s) ?? null : null,
    waits: waitText && (typeof step.waits === "function" ? step.waits(s) : step.waits) || "", many: !!step.many,
    look: detour && !step.many ? DETOUR_LOOK : step.look
  };
}
/** Is this step behind the user? A cold aircraft already is what later steps ask for, "APU off"; only a step that may be done ahead counts then. */
const isBehind = (s, i, first) => STEPS[i].done(s) && (i < first || !!STEPS[i].needs);
/** Every step for the list, with a tick at what is done. */
export function stepList(s, now = nextStep(s)?.index) {
  const open = STEPS.findIndex(step => !step.done(s)), first = open < 0 ? STEPS.length : open;
  return STEPS.map((step, i) => ({text: step.short, done: isBehind(s, i, first), now: i === now}));
}

/** What goes on by itself when there is no step left, or "". */
export function closingText(s) {
  const left = irSecondsLeft(s);
  return left ? "慣性系統還要校準 " + countdown(left) + "。" : "";
}
export {isDark} from "./lighting-logic.mjs";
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
