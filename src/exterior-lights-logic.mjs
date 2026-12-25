// SPDX-License-Identifier: GPL-2.0-only
// Exterior light switches, windshield wipers, and which lamps really shine. Pure rules.
import {hasAc, hasDc} from "./electrical-logic.mjs";
import {lightHint, lightRefusal} from "./lights-order-logic.mjs";

// Position names, index = value in the state.
export const NAV_LOGO_POSITIONS = Object.freeze(["OFF", "1", "2"]);
export const STROBE_POSITIONS = Object.freeze(["OFF", "AUTO", "ON"]);
export const LANDING_POSITIONS = Object.freeze(["RETRACT", "OFF", "ON"]);
export const NOSE_POSITIONS = Object.freeze(["OFF", "TAXI", "T.O"]);
export const WIPER_POSITIONS = Object.freeze(["OFF", "SLOW", "FAST"]);
const RETRACT = 0, AUTO = 1, ON = 2;

const unlit = s => hasAc(s) ? "" : "（沒有交流電，不會點亮）";
/** Actual: the wheels carry the aircraft no more. */
const airborne = s => (s.motion?.height ?? 0) > 0;
/** Sets a light that may dazzle the ground crew, or says why not: see lights-order-logic.mjs. */
const careful = (id, label, set) => (s, position, text) => lightRefusal(s, id, position) || (set(s, position), label + " → " + text + lightHint(s, id, position));
const strobe = careful("StrobeLtSwtch", "STROBE", (s, position) => {s.exteriorLights.strobe = position;});
const land = [["LandingLtSwtch", "LAND L"], ["LandingLtRSwtch", "LAND R"]].map(([id, label], side) => careful(id, label, (s, position) => {s.exteriorLights.landing[side] = position;}));
const nose = careful("NoseLtSwtch", "NOSE", (s, position) => {s.exteriorLights.nose = position;});
const turnoff = careful("TurnoffLtSwtch", "RWY TURN OFF", (s, position) => {s.exteriorLights.turnoff = position === 1;});

export function selectNavLogo(s, position) {
  s.exteriorLights.navLogo = position;
  return "NAV & LOGO → " + NAV_LOGO_POSITIONS[position] + (position ? unlit(s) : "");
}
export const selectStrobe = (s, position) =>
  strobe(s, position, STROBE_POSITIONS[position] + (position === AUTO && !airborne(s) ? "（在地面不閃，離地才閃）" : position ? unlit(s) : ""));
export const selectLanding = (s, side, position) => land[side](s, position, LANDING_POSITIONS[position] + (position === ON ? unlit(s) : ""));
export const selectNose = (s, position) => nose(s, position, NOSE_POSITIONS[position] + (position ? unlit(s) : ""));
export const toggleTurnoff = s => s.exteriorLights.turnoff ? turnoff(s, 0, "OFF") : turnoff(s, 1, "ON" + unlit(s));
export function toggleWing(s) {
  s.exteriorLights.wing = !s.exteriorLights.wing;
  return "WING → " + (s.exteriorLights.wing ? "ON" + unlit(s) : "OFF");
}
export function selectWiper(s, side, position) {
  s.wipers[side] = position;
  return "WIPER " + (side ? "R" : "L") + " → " + WIPER_POSITIONS[position] + (position && !hasDc(s) ? "（沒有供電，不會動）" : "");
}

/**
 * The lamps as seen from outside, written into `out`. "Out" is a landing light lowered from the wing.
 * Strobe AUTO flashes in the air only. The logo lights need the main wheels on the ground or the slats out.
 */
export function exteriorLighting(s, out = {}) {
  const l = s.exteriorLights, ac = hasAc(s);
  out.nav = ac && l.navLogo > 0;
  out.logo = out.nav && (!airborne(s) || s.slats > 0);
  out.beacon = ac && s.beacon;
  out.strobe = ac && (l.strobe === ON || l.strobe === AUTO && airborne(s));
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
