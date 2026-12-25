// SPDX-License-Identifier: GPL-2.0-only
// The plan of the demonstration flight: number, places, people, fuel and times. All of it is invented or an estimate, 示意,
// and has to be shown as 計畫值. Nothing here is read by the simulation; what is really on board is in the state.
// Grounds of the numbers: docs/REFERENCES.zh-TW.md, 13. Pure functions.
import {STAND} from "./environment-logic.mjs";
import {BAG_KG, LOADS, PASSENGER_KG} from "./load-logic.mjs";

/** The call sign is the one of the radio demonstration, atc.mjs; no airline has it. */
export const FLIGHT = Object.freeze({
  callsign: "DEMOAIR 320", type: "A320neo",
  from: Object.freeze({name: "松山", icao: STAND.icao}), to: Object.freeze({name: "台東", icao: "RCFN"})
});

/** As many as come without a choice of the user, see load-logic.mjs. */
export const PEOPLE = Object.freeze({passengers: LOADS.passengers.usual, crew: 6});
export const PASSENGER_WITH_BAGS = PASSENGER_KG + BAG_KG;

/** kg, 示意: about 140 nautical miles, then to another airport and half an hour in reserve. */
export const FUEL_PLAN = Object.freeze({taxi: 200, trip: 1700, contingency: 200, alternate: 1300, reserve: 1100});
export const plannedFuel = Object.values(FUEL_PLAN).reduce((sum, kg) => sum + kg, 0);

const DAY = 1440, PREPARE = 45, EVERY = 30;     // minutes: from now to the push-back at least; push-backs on the full and half hour
const TAXI_OUT = 10, BLOCK = 60;               // minutes from the push-back to the take-off, and to the stand in Taitung
const clock = minutes => [Math.floor(minutes / 60) % 24, minutes % 60].map(n => String(n).padStart(2, "0")).join(":");
/**
 * The planned times for a local time "hh:mm", as texts: {offBlock, takeoff, arrival}; null when the time is not known. The user
 * sets the hour of the scene and it stands still, so the flight is the next one of the day that can still be made ready.
 */
export function plannedTimes(localText) {
  const [, hours, minutes] = /^(\d\d):(\d\d)$/.exec(localText || "") || [];
  if (hours === undefined) return null;
  const offBlock = Math.ceil((Number(hours) * 60 + Number(minutes) + PREPARE) / EVERY) * EVERY;
  return {offBlock: clock(offBlock % DAY), takeoff: clock((offBlock + TAXI_OUT) % DAY), arrival: clock((offBlock + BLOCK) % DAY)};
}
