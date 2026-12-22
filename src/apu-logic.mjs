// SPDX-License-Identifier: GPL-2.0-only
// Auxiliary power unit: start, running, spool-down and bleed switch. Pure rules, no three.js and no DOM.
import {hasDc} from "./electrical-logic.mjs";

// 啟動、停轉時間與重新啟動門檻是簡化示意值，不是手冊數據。
export const APU_START_SECONDS = 8;
export const APU_SPOOL_DOWN_SECONDS = 16;
const APU_RESTART_MAX_N = 7;

// APU 轉速（示意）仍在下降，尚未停止。
export function apuSpoolingDown(s) {
  return !!(s.apuN > 0 && !s.apuStarting && !s.apuAvailable);
}

export const apuStartPercent = s => Math.floor(s.apuSeconds / APU_START_SECONDS * 100);

export function stopApu(s) {
  s.apuStarting = false;
  s.apuAvailable = false;
  s.apuSeconds = 0;
  s.apuBleed = false;
}

export function toggleApuMaster(s) {
  if (!hasDc(s) && !s.apuMaster) return "請先接通電池或外部電源";
  s.apuMaster = !s.apuMaster;
  if (!s.apuMaster) stopApu(s);
  return "APU MASTER → " + (s.apuMaster ? "ON" : "OFF") + (apuSpoolingDown(s) ? "（停轉中，示意）" : "");
}

export function startApu(s) {
  if (!s.apuMaster || !hasDc(s)) return "需要 APU MASTER 與 DC 供電";
  if (s.apuStarting || s.apuAvailable) return "APU 已在啟動或可用狀態";
  if (s.apuN >= APU_RESTART_MAX_N) return "APU 仍在停轉（" + Math.round(s.apuN) + "%，示意），請稍候再啟動";
  s.apuStarting = true;
  s.apuSeconds = 0;
  s.apuN = 0;
  return "APU START：模擬啟動程序";
}

export function toggleApuBleed(s) {
  if (!s.apuAvailable && !s.apuBleed) return "APU 尚未就緒";
  s.apuBleed = !s.apuBleed;
  return "APU BLEED → " + (s.apuBleed ? "ON" : "OFF");
}

/** After any control or supply change. Returns what the user must be told, or "". */
export function settleApu(s) {
  if (hasDc(s) || !(s.apuStarting || s.apuAvailable)) return "";
  const starting = s.apuStarting;
  stopApu(s);
  return starting ? "APU 啟動因斷電中止" : "APU 因失去 DC 供電自動停車（示意）";
}

/** Moves the APU on by `seconds`. Returns what the user should hear about, or "". */
export function advanceApu(s, seconds) {
  if (s.apuStarting && (!s.apuMaster || !hasDc(s))) {
    stopApu(s);
    return "APU 啟動中止";
  }
  if (s.apuStarting) {
    s.apuSeconds += seconds;
    s.apuN = Math.min(100, s.apuSeconds / APU_START_SECONDS * 100);
    if (s.apuSeconds < APU_START_SECONDS) return "";
    s.apuSeconds = APU_START_SECONDS;
    s.apuStarting = false;
    s.apuAvailable = true;
    return "APU AVAIL（簡化啟動模擬）";
  }
  if (!apuSpoolingDown(s)) return "";
  s.apuN = Math.max(0, s.apuN - seconds * 100 / APU_SPOOL_DOWN_SECONDS);
  return s.apuN > 0 ? "" : "APU 已停轉（示意）";
}
