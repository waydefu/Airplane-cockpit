// SPDX-License-Identifier: GPL-2.0-only
// The auxiliary power unit of the aircraft: connects the one of apu-cycle-logic.mjs, s.apu, to the buttons and the power.
// Pure rules, no three.js and no DOM. Durations are in timing-logic.mjs, nearly all 示意.
//
// apuMaster, apuStarting, apuAvailable, apuSeconds, apuN and apuBleed say the same as s.apu in the words that the other
// modules read. Nobody but this module may write them. New code reads s.apu.
import {apuBusy, apuPossible, apuProcesses, apuRunning, canStartApu, newApu, pressApuStart, setApuBleed, setApuMaster, stepApu} from "./apu-cycle-logic.mjs";
import {hasDc} from "./electrical-logic.mjs";
import {ACCESS_ADVICE, apuBlockedBy} from "./access-logic.mjs";
import {TIMES, countdown} from "./timing-logic.mjs";

/** The longest start, from the START button to AVAIL: the intake flap still has to open. */
export const APU_START_SECONDS = TIMES.apuFlapOpen.value + TIMES.apuStartToAvail.value;

const processOf = (apu, id) => apuProcesses(apu).find(process => process.id === id);
const isStarting = apu => apu.phase === "waiting" || apu.phase === "starting";

function fieldsOf(apu) {
  const available = apu.phase === "available";
  return {
    apu, apuMaster: apu.master, apuStarting: isStarting(apu), apuAvailable: available,
    apuSeconds: available ? apu.startTotal : isStarting(apu) ? apu.startTotal - processOf(apu, "start").remaining : 0, // since START
    apuN: apu.n, apuBleed: apu.bleed
  };
}
export const initialApu = () => fieldsOf(newApu());
const put = (s, apu) => Object.assign(s, fieldsOf(apu));

/** It still turns, but is of no use any more: cooling down after bleed use, then running down. */
export const apuSpoolingDown = s => s.apuN > 0 && !s.apuStarting && !s.apuAvailable;
/** After bleed use the APU runs on without load. Seconds until it stops, 0 when it is not cooling down. */
export const apuCoolingLeft = s => processOf(s.apu, "cooldown")?.remaining || 0;
/** MASTER may be on again, but START has to wait: the APU still turns too fast. */
export const apuTooFast = s => s.apu.phase === "stopping" && s.apu.n >= TIMES.apuFlapCloseN.value;
/** How much of the time of the start is over. */
export const apuStartPercent = s => s.apu.startTotal ? Math.floor(s.apuSeconds / s.apu.startTotal * 100 + 1e-6) : 0;

export function toggleApuMaster(s) {
  if (!hasDc(s) && !s.apuMaster) return "請先接通電池或外部電源";
  put(s, setApuMaster(s.apu, !s.apuMaster, hasDc(s)));
  const cooling = apuCoolingLeft(s);
  return "APU MASTER → " + (s.apuMaster ? "ON" : "OFF") +
    (cooling ? "（用過引氣，先冷卻運轉 " + countdown(cooling) + "，示意）" : apuSpoolingDown(s) ? "（停轉中，示意）" : "");
}

export function startApu(s) {
  if (!s.apuMaster || !hasDc(s)) return "需要 APU MASTER 與 DC 供電";
  if (s.apuStarting || s.apuAvailable) return "APU 已在啟動或可用狀態";
  if (apuBlockedBy(s)) return "不能啟動 APU：" + apuBlockedBy(s) + "。" + ACCESS_ADVICE;
  if (!canStartApu(s.apu, true)) return "APU 仍在停轉（" + Math.round(s.apuN) + "%，示意），請稍候再啟動";
  put(s, pressApuStart(s.apu, true));
  return "APU START：約 " + countdown(processOf(s.apu, "start").remaining) + " 後可用（示意）";
}

export function toggleApuBleed(s) {
  if (!s.apuAvailable && !s.apuBleed) return "APU 尚未就緒";
  put(s, setApuBleed(s.apu, !s.apuBleed));
  return "APU BLEED → " + (s.apuBleed ? "ON" : "OFF");
}

/** After any control or supply change. Returns what the user must be told, or "". */
export function settleApu(s) {
  const powered = hasDc(s), before = s.apu;
  if (powered === before.powered) return "";
  put(s, stepApu(before, 0, powered));
  if (powered || !apuRunning(before)) return "";
  return isStarting(before) ? "APU 啟動因斷電中止" : "APU 因失去 DC 供電自動停車（示意）";
}

/** Time still changes something: the flap, the speed, or how long the cool-down after bleed use has to be. */
export const apuChanging = s => apuBusy(s.apu) || s.apu.powered !== hasDc(s);

/** Moves the APU on by `seconds`. Returns what the user should hear about, or "". */
export function advanceApu(s, seconds) {
  if (!apuChanging(s)) return "";
  const before = s.apu;
  put(s, stepApu(before, seconds, hasDc(s)));
  if (isStarting(before) && s.apuAvailable) return "APU AVAIL（時間為示意）";
  return before.phase === "stopping" && s.apu.phase === "off" ? "APU 已停轉（示意）" : "";
}

// Older saves know only the fields. They tell enough of an APU that ran, or that was being started.
function fromFields({apuMaster, apuStarting, apuAvailable, apuBleed}) {
  if (apuMaster !== true) return newApu();
  let apu = setApuMaster(newApu(), true, true);
  if (apuStarting === true || apuAvailable === true) apu = pressApuStart(apu, true);
  return apuAvailable === true ? setApuBleed(stepApu(apu, APU_START_SECONDS + 1, true), apuBleed === true) : apu;
}
/** For a saved flight, once the electrical parts are in `s`: what cannot be is dropped, and the APU is off. */
export function restoreApu(s, raw, dropped = []) {
  const old = raw.apu === undefined;
  if (!old && !apuPossible(raw.apu)) dropped.push(".apu");
  put(s, old ? fromFields(raw) : apuPossible(raw.apu) ? Object.freeze({...raw.apu}) : newApu());
}
