// SPDX-License-Identifier: GPL-2.0-only
// The three inertial reference units of the aircraft: s.ir holds the selectors, s.inertial what each unit has got to since.
// Pure rules; the alignment itself is in inertial-cycle-logic.mjs, its durations, all 示意, in timing-logic.mjs.
// The heading that ATT needs from the crew cannot be entered here, so it stays flagged.
import {hasDc} from "./electrical-logic.mjs";
import {INERTIAL_KNOB, airDataValid, attitudeValid, headingValid, inertialBusy, inertialLeft, inertialPhase, inertialPossible,
  navigationValid, newInertial, stepInertial, turnInertialKnob} from "./inertial-cycle-logic.mjs";

export const IR_POSITIONS = Object.freeze(["OFF", "NAV", "ATT"]);
export const IR_NAV = 1;
/** Degrees north, Songshan. It decides how long a full alignment takes: 331 seconds. */
export const LATITUDE = 25.07;
const PHASES = ["off", "aligning", "nav", "att-wait", "att"]; // see inertialPhase()

export const initialInertial = () => [newInertial(), newInertial(), newInertial()];

export const irPhase = (s, index) => inertialPhase(s.inertial[index]);
/** What the unit works as. The selector stays where it is without power; the unit then counts as OFF. */
export const irMode = (s, index) => irPhase(s, index) === "off" ? "OFF" : IR_POSITIONS[s.ir[index]];
export const irAligning = (s, index) => irPhase(s, index) === "aligning";
/** Speed, altitude and vertical speed: in both modes after 3 seconds. */
export const irAir = (s, index) => airDataValid(s.inertial[index]);
/** In both modes after 30 seconds. */
export const irAttitude = (s, index) => attitudeValid(s.inertial[index]);
/** NAV only, before the alignment is over. */
export const irHeading = (s, index) => headingValid(s.inertial[index]);
/** Position and ground speed: NAV only, with the finished alignment. */
export const irNavigates = (s, index) => navigationValid(s.inertial[index]);
/** One number for all that the displays show of a unit: two units with the same number look the same. */
export const irShown = (s, index) => PHASES.indexOf(irPhase(s, index)) * 16 +
  (irAir(s, index) ? 1 : 0) + (irAttitude(s, index) ? 2 : 0) + (irHeading(s, index) ? 4 : 0) + (irNavigates(s, index) ? 8 : 0);

/** Seconds until the last unit that is under way is ready, 0 when none is. */
export const irSecondsLeft = s => Math.max(...s.inertial.map(inertialLeft));
/** 251.2 → "4:12" */
export function countdown(seconds) {
  const left = Math.ceil(seconds - 1e-6);
  return Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
}

/** After any change: every unit has the knob and the power that the aircraft gives it, so no interruption is missed. */
export function settleInertial(s) {
  const powered = hasDc(s);
  for (const [i, unit] of s.inertial.entries()) {
    const knob = INERTIAL_KNOB[s.ir[i]];
    if (unit.knob !== knob || unit.powered !== powered) s.inertial[i] = stepInertial(turnInertialKnob(unit, knob, LATITUDE), 0, {powered});
  }
}
/** Lets time pass. Returns what the user should hear about, or "". An aircraft without state.motion stands still. */
export function advanceInertial(s, seconds) {
  const inputs = {powered: hasDc(s), moving: s.motion?.groundSpeed > 0}, ready = [], again = [];
  for (const [i, unit] of s.inertial.entries()) {
    const now = s.inertial[i] = stepInertial(unit, seconds, inputs);
    if (inertialPhase(unit) !== "aligning") continue;
    if (navigationValid(now)) ready.push(i + 1);
    else if (inputs.moving && unit.elapsed > 0) again.push(i + 1);
  }
  if (again.length) return "飛機在移動，" + again.join("、") + " 號慣性系統重新校準";
  return ready.length ? ready.join("、") + " 號慣性系統校準完成" : "";
}
export const inertialChanging = s => s.inertial.some((unit, i) => inertialBusy(unit) || unit.knob !== INERTIAL_KNOB[s.ir[i]] || unit.powered !== hasDc(s));

export function selectInertial(s, index, position) {
  s.ir[index] = position;
  settleInertial(s);
  const left = inertialLeft(s.inertial[index]), said = "ADIRS " + (index + 1) + " → " + IR_POSITIONS[position];
  if (!position) return said;
  if (irPhase(s, index) === "off") return said + "（沒有電源，尚未運作）";
  return said + (position === IR_NAV ? "：校準 " + countdown(left) + "（示意），可以先做別的"
    : "：" + Math.ceil(left) + " 秒後（示意）只有姿態；航向要由人員輸入，尚未實作");
}

/** Text on the panel. */
export function irStateText(s, index) {
  const left = countdown(inertialLeft(s.inertial[index]));
  return {off: s.ir[index] ? "等待供電" : "關閉", aligning: "校準 " + left, nav: "導航", "att-wait": "姿態 " + left, att: "只有姿態"}[irPhase(s, index)];
}
/** Text for the status row. While a unit is under way it counts down; a unit in ATT is never counted as navigating. */
export function irReadout(s) {
  const left = irSecondsLeft(s);
  if (left > 0) return "校準 " + countdown(left) + "（示意）";
  const count = mode => s.ir.filter((_, i) => irMode(s, i) === mode).length, nav = count("NAV"), att = count("ATT");
  if (!nav && !att) return "OFF";
  return (nav && att ? nav + " NAV " + att + " ATT" : nav ? nav + "/3 NAV" : att + "/3 ATT") + "（示意）";
}

/**
 * The units out of a saved flight, `raw` being whatever was read. A unit that cannot be, or that does not fit its selector
 * in s.ir, begins its alignment again. `dropped` gets the paths of those; an older save has no units, which is no loss.
 */
export function restoreInertial(s, raw, dropped = []) {
  s.inertial = initialInertial();
  for (const i of s.inertial.keys()) {
    const unit = raw?.[i];
    if (inertialPossible(unit, INERTIAL_KNOB[s.ir[i]], LATITUDE)) s.inertial[i] = Object.freeze({...unit});
    else if (raw !== undefined) dropped.push(".inertial." + i);
  }
  settleInertial(s);
}
