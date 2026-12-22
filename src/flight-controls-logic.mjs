// SPDX-License-Identifier: GPL-2.0-only
// Slats, flaps, spoilers and the sag of the unpowered control surfaces. Pure rules.
// The lever is what the pilot selects; slats, flaps and spoilers hold how far the surfaces really are.
import {hasDc} from "./electrical-logic.mjs";
import {anyPressure, usablePressure} from "./hydraulic-logic.mjs";
import {moveTowards} from "./rates-logic.mjs";

export const FLAP_POSITIONS = Object.freeze(["0", "1", "2", "3", "FULL"]);
// Degrees for each lever position. EASA type certificate data sheet A.064; on the ground position 1 is 1+F.
export const SLAT_DEGREES = Object.freeze([0, 18, 22, 22, 27]);
export const FLAP_DEGREES = Object.freeze([0, 10, 15, 20, 40]);
// Degrees per second for each pressurised system. FlightGear A320-family, a320-fcs.xml.
const SLAT_RATE = .675, FLAP_RATE = .5833;

export const SPEED_BRAKE_POSITIONS = Object.freeze(["RET", "1/2", "FULL"]);
/**
 * The five spoiler panels of each wing, from the fuselage outwards: the hydraulic system that moves the panel and its
 * angle in degrees at full speed brake (0: this panel only helps after landing). FlightGear A320-family, a320-fcs.xml.
 */
export const SPOILERS = Object.freeze([
  {system: "green", speedBrake: 0}, {system: "yellow", speedBrake: 20}, {system: "blue", speedBrake: 40},
  {system: "yellow", speedBrake: 40}, {system: "green", speedBrake: 0}
].map(Object.freeze));
const SPOILER_RATE = 20;                        // degrees per second, 示意
const SAG_SECONDS = 20, RISE_SECONDS = 3;       // 示意: surfaces sink slowly without pressure and rise quickly with it

const count = (a, b) => (a ? 1 : 0) + (b ? 1 : 0);
/** Speeds in degrees per second: slats use blue and green, flaps green and yellow. The computers need DC. */
const slatRate = s => hasDc(s) ? SLAT_RATE * count(usablePressure(s, "blue"), usablePressure(s, "green")) : 0;
const flapRate = s => hasDc(s) ? FLAP_RATE * count(usablePressure(s, "green"), usablePressure(s, "yellow")) : 0;

export const slatsInPlace = s => s.slats === SLAT_DEGREES[s.flapLever];
export const flapsInPlace = s => s.flaps === FLAP_DEGREES[s.flapLever];
export const slatsMoving = s => !slatsInPlace(s) && slatRate(s) > 0;
export const flapsMoving = s => !flapsInPlace(s) && flapRate(s) > 0;

/** Panel i can move now; without pressure in its own system it stays where it is. */
export const spoilerPowered = (s, i) => hasDc(s) && usablePressure(s, SPOILERS[i].system);
const spoilerTarget = (s, i) => SPOILERS[i].speedBrake * s.speedBrakeLever;
const spoilerStuck = s => SPOILERS.some((_, i) => s.spoilers[i] !== spoilerTarget(s, i) && !spoilerPowered(s, i));
const spoilersMoving = s => SPOILERS.some((_, i) => s.spoilers[i] !== spoilerTarget(s, i) && spoilerPowered(s, i));
// Ailerons are driven by green and blue, elevators by all three systems (FlightGear A320-family).
const aileronSag = s => usablePressure(s, "green") || usablePressure(s, "blue") ? 0 : 1;
const elevatorSag = s => anyPressure(s) ? 0 : 1;

export function selectFlaps(s, position) {
  s.flapLever = position;
  const stuck = !slatsInPlace(s) && !slatRate(s) || !flapsInPlace(s) && !flapRate(s);
  return "FLAPS → " + FLAP_POSITIONS[position] + (position === 1 ? "（地面為 1+F）" : "") + (stuck ? "；液壓不足，襟翼或縫翼不會動" : "");
}

export function selectSpeedBrake(s, position) {
  s.speedBrakeLever = position / (SPEED_BRAKE_POSITIONS.length - 1);
  return "SPEED BRK → " + SPEED_BRAKE_POSITIONS[position] + (spoilerStuck(s) ? "；液壓不足，有擾流板不會動" : "");
}

export const flightControlsChanging = s => slatsMoving(s) || flapsMoving(s) ||
  spoilersMoving(s) || s.aileronDroop !== aileronSag(s) || s.elevatorDroop !== elevatorSag(s);

const sag = (value, target, seconds) => moveTowards(value, target, seconds / (target ? SAG_SECONDS : RISE_SECONDS));

export function advanceFlightControls(s, seconds) {
  const travelling = slatsMoving(s) || flapsMoving(s);
  s.slats = moveTowards(s.slats, SLAT_DEGREES[s.flapLever], slatRate(s) * seconds);
  s.flaps = moveTowards(s.flaps, FLAP_DEGREES[s.flapLever], flapRate(s) * seconds);
  for (let i = 0; i < SPOILERS.length; i++)
    if (spoilerPowered(s, i)) s.spoilers[i] = moveTowards(s.spoilers[i], spoilerTarget(s, i), SPOILER_RATE * seconds);
  s.aileronDroop = sag(s.aileronDroop, aileronSag(s), seconds);
  s.elevatorDroop = sag(s.elevatorDroop, elevatorSag(s), seconds);
  return travelling && slatsInPlace(s) && flapsInPlace(s) ? "縫翼與襟翼已到位：" + FLAP_POSITIONS[s.flapLever] : "";
}
