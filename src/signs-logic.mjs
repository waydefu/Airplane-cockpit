// SPDX-License-Identifier: GPL-2.0-only
// The three switches SIGNS of the overhead panel: what is selected, and what is really lit in the cabin. Pure rules.
// Sources in REFERENCES, section 15. Simplified: one source of power for each sign; the batteries of the emergency lights never run down.
import {busSource, hasAc, hasDc} from "./electrical-logic.mjs";

// Position names, index = value in the state.
export const NO_SMOKING_POSITIONS = Object.freeze(["OFF", "AUTO", "ON"]);
export const EMERGENCY_POSITIONS = Object.freeze(["OFF", "ARM", "ON"]);
const OFF = 0, AUTO = 1, ARM = 1, ON = 2;

const gearDown = s => (s.motion?.gear ?? 1) > 0; // actual; until it is all the way up
export const seatBeltSign = s => hasDc(s) && s.seatbelts;
export const noSmokingSign = s => hasDc(s) && (s.noSmoking === ON || s.noSmoking === AUTO && gearDown(s));
/** They have batteries of their own: armed, they come on when AC BUS 1 is dead. */
export const emergencyExitLights = s => s.emergencyLights === ON || s.emergencyLights === ARM && !busSource(s, 0);
/** The EXIT signs in the cabin go with NO SMOKING. By EMER EXIT LT: ON, or armed when all mains power is gone. Not drawn yet. */
export const exitSigns = s => noSmokingSign(s) || s.emergencyLights === ON || s.emergencyLights === ARM && !hasAc(s);
/** What SIGNS in the memo before the take-off asks for. */
export const signsSet = s => s.seatbelts && s.noSmoking !== OFF;

const unlit = s => hasDc(s) ? "" : "（沒有電，不會亮）";
export function toggleSeatBelts(s) {
  s.seatbelts = !s.seatbelts;
  return "SEAT BELTS → " + (s.seatbelts ? "ON" + unlit(s) + (s.ground.services.fuelling ? "（實際上要等加油完成才開）" : "") : "OFF");
}
export function selectNoSmoking(s, position) {
  s.noSmoking = position;
  return "NO SMOKING → " + NO_SMOKING_POSITIONS[position] + (position === AUTO && hasDc(s) ? gearDown(s) ? "（起落架放下，標示亮）" : "（起落架收起，標示熄）" : "") + (position ? unlit(s) : "");
}
export function selectEmergencyLights(s, position) {
  s.emergencyLights = position;
  return "EMER EXIT LT → " + EMERGENCY_POSITIONS[position] + (position === ARM ? emergencyExitLights(s) ? "（AC BUS 1 沒有電，已經亮起）" : "（待命，斷電時自動亮）" : "");
}
/** The amber lamp beside the switch. */
export const emergencyOffLamp = s => hasDc(s) && s.emergencyLights === OFF;

const lit = on => on ? "標示亮" : "標示熄";
export const noSmokingText = s => NO_SMOKING_POSITIONS[s.noSmoking] + "，" + lit(noSmokingSign(s));
export const emergencyText = s => s.emergencyLights === OFF ? "關閉" : emergencyExitLights(s) ? "亮起" : "待命";
