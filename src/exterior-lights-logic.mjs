// SPDX-License-Identifier: GPL-2.0-only
// Exterior light switches, windshield wipers, and which lamps really shine. Pure rules.
import {hasAc, hasDc} from "./electrical-logic.mjs";

// Position names, index = value in the state.
export const NAV_LOGO_POSITIONS = Object.freeze(["OFF", "1", "2"]);
export const STROBE_POSITIONS = Object.freeze(["OFF", "AUTO", "ON"]);
export const LANDING_POSITIONS = Object.freeze(["RETRACT", "OFF", "ON"]);
export const NOSE_POSITIONS = Object.freeze(["OFF", "TAXI", "T.O"]);
export const WIPER_POSITIONS = Object.freeze(["OFF", "SLOW", "FAST"]);
const RETRACT = 0, ON = 2;

const unlit = s => hasAc(s) ? "" : "（沒有交流電，不會點亮）";

export function selectNavLogo(s, position) {
  s.exteriorLights.navLogo = position;
  return "NAV & LOGO → " + NAV_LOGO_POSITIONS[position] + (position ? unlit(s) : "");
}
export function selectStrobe(s, position) {
  s.exteriorLights.strobe = position;
  return "STROBE → " + STROBE_POSITIONS[position] + (position === 1 ? "（在地面不閃，離地才閃）" : position ? unlit(s) : "");
}
export function selectLanding(s, side, position) {
  s.exteriorLights.landing[side] = position;
  return "LAND " + (side ? "R" : "L") + " → " + LANDING_POSITIONS[position] + (position === ON ? unlit(s) : "");
}
export function selectNose(s, position) {
  s.exteriorLights.nose = position;
  return "NOSE → " + NOSE_POSITIONS[position] + (position ? unlit(s) : "");
}
export function toggleExteriorLight(s, field, label) {
  s.exteriorLights[field] = !s.exteriorLights[field];
  return label + " → " + (s.exteriorLights[field] ? "ON" + unlit(s) : "OFF");
}
export function selectWiper(s, side, position) {
  s.wipers[side] = position;
  return "WIPER " + (side ? "R" : "L") + " → " + WIPER_POSITIONS[position] + (position && !hasDc(s) ? "（沒有供電，不會動）" : "");
}

/**
 * The lamps as seen from outside, written into `out`. "Out" is a landing light lowered from the wing.
 * Strobe AUTO needs the aircraft to be airborne, so on this stand it never flashes.
 */
export function exteriorLighting(s, out = {}) {
  const l = s.exteriorLights, ac = hasAc(s);
  out.nav = out.logo = ac && l.navLogo > 0; // logo lights work on the ground (weight on wheels)
  out.beacon = ac && s.beacon;
  out.strobe = ac && l.strobe === ON;
  out.wing = ac && l.wing;
  out.landingLeft = ac && l.landing[0] === ON;
  out.landingRight = ac && l.landing[1] === ON;
  out.landingLeftOut = l.landing[0] !== RETRACT;
  out.landingRightOut = l.landing[1] !== RETRACT;
  out.nose = ac ? l.nose : 0;
  out.turnoff = ac && l.turnoff;
  return out;
}
/** Nose and turn-off lights sit on the nose leg and go dark as soon as it leaves its place; the moment itself is a guess (示意). */
export const noseLegDown = s => (s.airframe?.gear[0] ?? 1) === 1;
export const wiperSpeed = (s, side) => hasDc(s) ? s.wipers[side] : 0;
