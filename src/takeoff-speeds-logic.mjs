// SPDX-License-Identifier: GPL-2.0-only
// Weight, speeds and thrust for the take-off of our demonstration. The MCDU page and the take-off itself read the same
// numbers from here. Pure functions.
// 示意: no Airbus performance data. The speeds follow from an assumed greatest lift and the margins of CS-25.107.
import {FOOT, KNOT, REPORTED, speedForLift} from "./air-logic.mjs";
import {FLAP_DEGREES, FLAP_POSITIONS, SLAT_DEGREES} from "./flight-controls-logic.mjs";
import {totalFuel} from "./fuel-logic.mjs";
import {EMPTY_KG, USUAL_PAYLOAD_KG, payloadKg} from "./load-logic.mjs";
import {interpolate} from "./rates-logic.mjs";

export const WING_AREA = 122.6;                // m², Airbus
/** With as many people and bags as usual, without fuel, kg. 示意 */
export const MASS_WITHOUT_FUEL = EMPTY_KG + USUAL_PAYLOAD_KG;
/** What is really on board: people, bags and fuel. */
export const aircraftMass = s => EMPTY_KG + payloadKg(s) + totalFuel(s);

/** Positions of the flap lever that are made for a take-off. */
export const TAKEOFF_FLAPS = Object.freeze([1, 2, 3]);
// Lift coefficients. 示意, chosen so that the lift-off speeds lie where ADS-B statistics of the A320 put them (WRAP, TU Delft).
const GREATEST_LIFT = {0: 1.6, 1: 2, 2: 2.15, 3: 2.25};
const ROTATE_MARGIN = 1.1, SAFETY_MARGIN = 1.15; // times the stall speed, 示意; V2 has to be at least 1.13 times
const DECIDE_BEFORE_ROTATE = 3, WET_EARLIER = 12; // kt, 示意: wet brakes need more room, so the decision comes earlier

// The same for surfaces on their way between two positions: [degrees of slats and flaps together, lift coefficient].
const GREATEST_BY_DEGREES = [0, ...TAKEOFF_FLAPS].map(lever => [SLAT_DEGREES[lever] + FLAP_DEGREES[lever], GREATEST_LIFT[lever]]);
export const greatestLift = ({slats, flaps}) => interpolate(GREATEST_BY_DEGREES, slats + flaps);

const stallSpeed = (mass, flaps) => speedForLift(mass, WING_AREA, GREATEST_LIFT[flaps]) / KNOT;
/** Indicated speeds in whole knots. */
export function takeoffSpeeds(mass, flaps = 1, wet = false) {
  const stall = stallSpeed(mass, flaps), vr = Math.round(stall * ROTATE_MARGIN);
  return {
    v1: vr - (wet ? WET_EARLIER : DECIDE_BEFORE_ROTATE), vr, v2: Math.max(vr + 1, Math.round(stall * SAFETY_MARGIN)),
    retract: [Math.round(stallSpeed(mass, 0) * 1.22), Math.round(stall * 1.22)] // flaps from 1 to 0, from 2 or 3 to 1
  };
}

const REDUCED = .78;                           // of the rated thrust, 示意
const CLIMB = .75;                             // 示意
/** Above this weight and on a wet runway the take-off uses full thrust, so that a stop just below V1 still ends on the runway. */
export const FULL_THRUST_ABOVE = 72000;        // kg, 示意

export const END_HEIGHT = 3000 * FOOT;         // above the runway: here the demonstration ends without a cloud

/** The rating that a plan sets out with: full or reduced thrust. */
export const ratingOf = plan => plan.thrust === 1 ? "TOGA" : "FLX";

/**
 * Everything the take-off demonstration sets out with; plain data that is kept in the state. ceiling: metres, null for none
 * (Infinity would not survive saving). The weather is always the reported one: the speeds, the thrust and the runway were
 * only checked with that, so there is no way to ask for another.
 */
export function takeoffPlan(mass, flaps = 1, {wet = false, ceiling = null} = {}) {
  return {
    ...takeoffSpeeds(mass, flaps, wet), flaps, flapsText: FLAP_POSITIONS[flaps] + (flaps === 1 ? "+F" : ""),
    thrust: wet || mass > FULL_THRUST_ABOVE ? 1 : REDUCED, climbThrust: CLIMB,
    accelerateAt: 1500 * FOOT,                 // where the thrust is reduced and the flaps come in
    endAt: Math.min(END_HEIGHT, ceiling ?? Infinity),      // the demonstration ends here, or in the cloud
    wet, weather: {...REPORTED}
  };
}
