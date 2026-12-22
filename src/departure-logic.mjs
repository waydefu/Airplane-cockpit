// SPDX-License-Identifier: GPL-2.0-only
// The way from the stand into the climb as one table of stages: what has to be ready, who does what, what is said on the
// radio, how long it takes and what comes next. Pure rules. motion-logic.mjs moves the aircraft, this module only tells it
// how far it may go. The user presses twice: startDeparture() and startTakeoff(); everything between runs by itself.
//
// s.departure = {stage, seconds in this stage, chocks, tug: "away" | "coming" | "attached" | "leaving", stoppedByUser, conditions}
// Times are those of filmed turnrounds of the A319 and 737 (HAW Hamburg, T. Rico, tables A.4 to A.23), unless marked 示意.
import {DOORS, DOOR_IDS, doorsClosed} from "./doors-logic.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {advancePower} from "./engine-power-logic.mjs";
import {FLAP_DEGREES, SLAT_DEGREES, flapsInPlace, slatsInPlace} from "./flight-controls-logic.mjs";
import {requestService} from "./ground-logic.mjs";
import {arrivedAt, beginTakeoff, haltTow, initialMotion, placeOnRunway, stopTakeoff, towTo, underTow} from "./motion-logic.mjs";
import {TAKEOFF_FLAPS, aircraftMass, takeoffPlan} from "./takeoff-speeds-logic.mjs";

export const initialDeparture = () => ({stage: "parked", seconds: 0, chocks: true, tug: "away", stoppedByUser: false, conditions: {}});

/** To be shown beside the buttons and in the manual. */
export const NOTES = Object.freeze({
  tow: "簡化示意：真實航班後推後會脫離拖車，再用自己的引擎滑行。",
  takeoff: "自動示範：推力、停留煞車與起落架由示範程式操作，不是自動駕駛。數值為示意，不是 Airbus 性能資料。",
  path: "航跡為示意，不是公布的離場程序。"
});

// What is needed: open(s) says whether it is missing; text and control (with its position) say what the user can do about it.
const need = (open, text, control, position) => Object.freeze({open, text, control, position});
const NEEDS = {
  power: need(s => !hasAc(s) || s.externalPower && !s.apuAvailable && !engineRunning(s, 0) && !engineRunning(s, 1),
    "飛機還沒有自己的電力，請先啟動 APU", "APUMasterBtn"),
  external: need(s => s.externalPower, "還在使用外部電源，請關閉 EXT PWR", "ExtPwrBtn"),
  // All three units have to be aligned before the aircraft moves. So far the state only knows their selectors.
  irs: [1, 2, 3].map(n => need(s => !s.ir[n - 1], n + " 號慣性系統還沒有轉到 NAV", "IR" + n + "ModeKnb")),
  beacon: need(s => !s.beacon, "防撞燈還沒打開", "BeaconLtSwtch"),
  engines: [1, 0].map(i => need(s => !engineRunning(s, i), i + 1 + " 號引擎還沒有穩定運轉", i ? "Rcutoff" : "Lcutoff")),
  flaps: need(s => !TAKEOFF_FLAPS.includes(s.flapLever), "襟翼手柄不在起飛位置（1 到 3）", "FlapsLever", 1),
  flapsMoving: need(s => !flapsInPlace(s) || !slatsInPlace(s), "縫翼與襟翼還沒有到位", "FlapsLever"),
  speedBrake: need(s => s.speedBrakeLever !== 0 || s.spoilers.some(degrees => degrees > 0), "減速板還沒有收好", "SpdBrk", 0),
  doors: need(s => !doorsClosed(s), "艙門還沒有全部關閉")
};
const TO_LEAVE = [NEEDS.power, NEEDS.external, ...NEEDS.irs, NEEDS.beacon];
const TO_FLY = [...NEEDS.engines, NEEDS.flaps, NEEDS.flapsMoving, NEEDS.speedBrake, NEEDS.doors, NEEDS.beacon];
const missing = (s, list) => list.filter(item => item.open(s)).map(({text, control, position}) => ({text, control, position}));

const REPLY_SECONDS = 10;                      // 示意: until the tower has answered and the crew has read back
const COUPLE_SECONDS = 31 + 103, UNCOUPLE_SECONDS = 83; // tractor drives up and is coupled; is uncoupled and drives off
const REVERSE_SECONDS = 5;                     // between pushing and pulling, 示意

/**
 * One row for each stage. text: what is going on; seconds: how long it takes at least; enter(s): what happens at its
 * beginning; ready(s): whether the next stage may follow; needs: what the user has to see to first; radio: the exchange
 * that belongs to it; button: the stage waits for the user. moves: the tractor or the aircraft moves in it.
 */
export const STAGES = Object.freeze([
  {id: "parked", text: "停在 88 號停機位", button: "開始後推與牽引", needs: TO_LEAVE},
  {
    id: "clearing", text: "地勤撤離車輛、關閉艙門、拔除電源線",
    enter: s => {
      if (s.ground.services.power) requestService(s, "power");
      if (!s.ground.startClearance && !s.ground.services.clearance) requestService(s, "clearance");
    },
    ready: s => doorsClosed(s) && !s.ground.services.power && !s.externalConnected && s.ground.startClearance
  },
  {id: "askPushback", text: "等待塔台許可後推", radio: "pushback", seconds: REPLY_SECONDS},
  {id: "coupling", text: "拖車接上鼻輪，移開輪擋", seconds: COUPLE_SECONDS, enter: s => {s.departure.tug = "coming";}},
  {
    id: "pushback", text: "後推中", moves: true,
    enter: s => {
      Object.assign(s.departure, {tug: "attached", chocks: false});
      s.parkingBrake = false;
      towTo(s, "pushEnd");
    },
    ready: s => arrivedAt(s, "pushEnd")
  },
  {id: "reversing", text: "後推完成，拖車準備向前", seconds: REVERSE_SECONDS},
  {id: "towing", text: "牽引到跑道 10 前的等待點", moves: true, enter: s => towTo(s, "hold"), ready: s => arrivedAt(s, "hold")},
  {id: "holding", text: "在等待點停下", needs: TO_FLY},
  {id: "askLineUp", text: "等待塔台許可進入跑道", radio: "lineUp", seconds: REPLY_SECONDS, needs: TO_FLY},
  {id: "liningUp", text: "進入跑道 10", moves: true, enter: s => towTo(s, "lineUp"), ready: s => arrivedAt(s, "lineUp")},
  {
    id: "uncoupling", text: "設定停留煞車，拖車脫離", seconds: UNCOUPLE_SECONDS,
    enter: s => {
      s.parkingBrake = true;
      s.departure.tug = "leaving";
    }
  },
  {id: "lineUp", text: "已對正跑道 10", button: "開始起飛", needs: TO_FLY, enter: s => {s.departure.tug = "away";}},
  {id: "askTakeoff", text: "等待塔台許可起飛", radio: "takeoff", seconds: REPLY_SECONDS, needs: TO_FLY},
  {
    id: "takeoff", text: "起飛中", moves: true,
    enter: s => {
      s.parkingBrake = false;
      beginTakeoff(s, takeoffPlan(aircraftMass(s), s.flapLever, s.departure.conditions));
    },
    ready: s => s.motion.phase === "ended" || s.motion.phase === "stopped"
  },
  {id: "over", text: "示範結束", button: ""}
].map(Object.freeze));
const indexOf = id => STAGES.findIndex(stage => stage.id === id);
export const stageOf = s => STAGES[indexOf(s.departure.stage)];
/** What the user still has to do before this stage can end: [{text, control, position}]. */
export const openNeeds = s => missing(s, stageOf(s).needs || []);

function enter(s, id) {
  const stage = STAGES[indexOf(id)];
  Object.assign(s.departure, {stage: id, seconds: 0});
  stage.enter?.(s);
  return stage.text;
}
const following = stage => STAGES[indexOf(stage.id) + 1].id;

// Each of these returns the sentence shown to the user.
function press(s, id) {
  const stage = stageOf(s);
  if (stage.id !== id) return stage.text;
  const open = openNeeds(s);
  return open.length ? "還不能" + stage.button.replace("開始", "") + "：" + open[0].text : enter(s, following(stage));
}
export const startDeparture = s => press(s, "parked");
/** `conditions` = {wet, ceiling in metres, weather}, all optional, see takeoffPlan(). */
export function startTakeoff(s, conditions = {}) {
  s.departure.conditions = conditions;
  return press(s, "lineUp");
}
/** Stops the tractor smoothly, or lets it go on. */
export function toggleTow(s) {
  if (!["pushback", "towing", "liningUp"].includes(s.departure.stage)) return "拖車現在沒有在移動飛機";
  s.departure.stoppedByUser = !s.departure.stoppedByUser;
  return s.departure.stoppedByUser ? "請拖車停下" : "請拖車繼續";
}
export const rejectTakeoff = s => stopTakeoff(s) ? "放棄起飛，收油門並煞車" : "現在不能放棄起飛：已達 V1，或還沒開始滑行";

const enginesToIdle = s => [0, 1].forEach(i => advancePower(s, i, 0, 60));
/** Back to the stand at once, from anywhere. The switches in the cockpit stay as they are. */
export function returnToStand(s) {
  enginesToIdle(s);
  s.motion = initialMotion();
  s.departure = initialDeparture();
  s.parkingBrake = true;
  return "回到 88 號停機位";
}
/** Back to the beginning of the runway, ready for another take-off. */
export function takeoffAgain(s) {
  if (s.departure.stage !== "over") return stageOf(s).text;
  const {flaps} = s.motion.plan;
  enginesToIdle(s);
  placeOnRunway(s);
  s.flapLever = flaps;
  s.flaps = FLAP_DEGREES[flaps];
  s.slats = SLAT_DEGREES[flaps];
  s.parkingBrake = true;
  return enter(s, "lineUp");
}

/** "" or why the tractor has to stand still, although it may go on. */
export function towStop(s) {
  if (!["pushback", "towing", "liningUp"].includes(s.departure.stage)) return "";
  const door = DOOR_IDS.find(id => s.doors[id] > 0);
  return door ? DOORS[door].name + "打開了，拖車停下" : s.parkingBrake ? "停留煞車已設定，拖車停下" : s.departure.stoppedByUser ? "拖車已停下，可以繼續或回到停機位" : "";
}

/** Lets time pass in the steps of the systems. Returns the sentence that belongs to a new stage, or "". */
export function advanceDeparture(s, seconds) {
  const d = s.departure, stage = stageOf(s);
  if (stage.button !== undefined) return "";
  haltTow(s, towStop(s) !== "");
  d.seconds += seconds;
  if (d.seconds < (stage.seconds || 0) || stage.ready && !stage.ready(s) || openNeeds(s).length) return "";
  return enter(s, following(stage));
}

const TURNING = .07;                           // rad of the nose wheel
/** The fastest time that is allowed now: only on the long way behind the tractor with both engines running, less in turns. */
export function fastestTime(s) {
  if (s.departure.stage !== "towing" || !underTow(s) || !engineRunning(s, 0) || !engineRunning(s, 1)) return 1;
  return Math.abs(s.motion.noseWheel) > TURNING ? 2 : 4;
}
