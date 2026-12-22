// SPDX-License-Identifier: GPL-2.0-only
// The three inertial reference selectors and what their units deliver. Pure rules. Simplified: a unit answers at once,
// there is no alignment. The heading that ATT needs from the crew cannot be entered here, so it stays flagged.
import {hasAc} from "./electrical-logic.mjs";

export const IR_POSITIONS = Object.freeze(["OFF", "NAV", "ATT"]);
export const IR_NAV = 1;
const NOTES = ["", "（示意）", "：只有姿態；航向要由人員輸入，尚未實作"];

/** s.ir holds the selector positions. They stay where they are without power; the unit then counts as OFF. */
export const irMode = (s, index) => hasAc(s) ? IR_POSITIONS[s.ir[index]] : "OFF";
/** Attitude, and the air data of the same unit: both modes. */
export const irAttitude = (s, index) => irMode(s, index) !== "OFF";
/** Heading, position and ground speed: NAV only. */
export const irNavigates = (s, index) => irMode(s, index) === "NAV";

export function selectInertial(s, index, position) {
  s.ir[index] = position;
  return "ADIRS " + (index + 1) + " → " + IR_POSITIONS[position] + (position && !hasAc(s) ? "（無 AC 電源，尚未運作）" : NOTES[position]);
}

/** Text for the status row. A unit in ATT is never counted as navigating. */
export function irReadout(s) {
  const count = mode => s.ir.filter((_, i) => irMode(s, i) === mode).length, nav = count("NAV"), att = count("ATT");
  if (!nav && !att) return "OFF";
  return (nav && att ? nav + " NAV " + att + " ATT" : nav ? nav + "/3 NAV" : att + "/3 ATT") + "（示意）";
}
