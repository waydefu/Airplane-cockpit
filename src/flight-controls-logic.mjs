// SPDX-License-Identifier: GPL-2.0-only
// Slats, flaps, spoilers and the sag of the unpowered control surfaces. Pure rules.
// The lever is what the pilot selects; slats, flaps and spoilers hold how far the surfaces really are. s.groundSpoilers is only
// the request (0 or 1) to raise all panels after a rejected take-off; nobody but this module moves a panel.
import {hasDc} from "./electrical-logic.mjs";
import {anyPressure, usablePressure} from "./hydraulic-logic.mjs";
import {moveTowards} from "./rates-logic.mjs";
import {TIMES} from "./timing-logic.mjs";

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
export const GROUND_SPOILERS = 50;              // degrees of every panel, accident report of an older A320
const SPOILER_RATE = GROUND_SPOILERS / TIMES.spoilerTravel.value; // degrees per second
const SAG_SECONDS = 20, RISE_SECONDS = 3;       // 示意: surfaces sink slowly without pressure and rise quickly with it

/** The hydraulic systems whose motors drive them, each with half the speed. */
const SLAT_SYSTEMS = Object.freeze(["green", "blue"]), FLAP_SYSTEMS = Object.freeze(["green", "yellow"]);
/** Speeds in degrees per second. The computers need DC. */
const rate = (s, systems, each) => hasDc(s) ? each * systems.filter(colour => usablePressure(s, colour)).length : 0;
const slatRate = s => rate(s, SLAT_SYSTEMS, SLAT_RATE), flapRate = s => rate(s, FLAP_SYSTEMS, FLAP_RATE);

export const slatsInPlace = s => s.slats === SLAT_DEGREES[s.flapLever];
export const flapsInPlace = s => s.flaps === FLAP_DEGREES[s.flapLever];
export const slatsMoving = s => !slatsInPlace(s) && slatRate(s) > 0;
export const flapsMoving = s => !flapsInPlace(s) && flapRate(s) > 0;

/** Panel i can move now; without pressure in its own system it stays where it is. */
export const spoilerPowered = (s, i) => hasDc(s) && usablePressure(s, SPOILERS[i].system);
const spoilerTarget = (s, i) => Math.max(SPOILERS[i].speedBrake * s.speedBrakeLever, s.groundSpoilers ? GROUND_SPOILERS : 0);
/** How far the panels really are out, 0 to 1: the average of all. */
export const spoilersOut = s => s.spoilers.reduce((sum, degrees) => sum + degrees, 0) / GROUND_SPOILERS / SPOILERS.length;
const spoilerStuck = s => SPOILERS.some((_, i) => s.spoilers[i] !== spoilerTarget(s, i) && !spoilerPowered(s, i));
const spoilerMoving = (s, i) => s.spoilers[i] !== spoilerTarget(s, i) && spoilerPowered(s, i);
/** The hydraulic systems, any of which would let slats and flaps go where the lever wants them; [] when nothing is stuck. */
export const flapsWaitFor = s => !slatsInPlace(s) && !slatRate(s) ? SLAT_SYSTEMS : !flapsInPlace(s) && !flapRate(s) ? FLAP_SYSTEMS : [];
/** The hydraulic systems that a stuck spoiler panel waits for. */
export const spoilersWaitFor = s => SPOILERS.filter((_, i) => s.spoilers[i] !== spoilerTarget(s, i) && !spoilerPowered(s, i)).map(({system}) => system);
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

/** Slats, flaps or a spoiler panel are moved by this hydraulic system and take its pressure. */
export const takesPressure = (s, colour) => slatsMoving(s) && SLAT_SYSTEMS.includes(colour) || flapsMoving(s) && FLAP_SYSTEMS.includes(colour) ||
  SPOILERS.some(({system}, i) => system === colour && spoilerMoving(s, i));
export const flightControlsChanging = s => slatsMoving(s) || flapsMoving(s) || SPOILERS.some((_, i) => spoilerMoving(s, i)) || s.aileronDroop !== aileronSag(s) || s.elevatorDroop !== elevatorSag(s);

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

/** After the aircraft was put somewhere else: the ground spoilers go in and every surface is where its lever wants it. */
export function settleSurfaces(s) {
  s.groundSpoilers = 0;
  s.slats = SLAT_DEGREES[s.flapLever];
  s.flaps = FLAP_DEGREES[s.flapLever];
  s.spoilers = SPOILERS.map((_, i) => spoilerTarget(s, i));
}
