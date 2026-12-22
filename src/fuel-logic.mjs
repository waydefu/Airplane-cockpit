// SPDX-License-Identifier: GPL-2.0-only
// Fuel: quantity in the three tanks, the six pumps, cross-feed and what each engine draws from where. Pure rules.
import {hasAc} from "./electrical-logic.mjs";

// Usable fuel, EASA type certificate data sheet A.064 issue 63: both wings 12,427.8 kg, centre tank 6,623.1 kg.
export const TANK_CAPACITY_KG = Object.freeze([6213.9, 6623.1, 6213.9]); // left, centre, right
const LEFT = 0, CENTRE = 1, RIGHT = 2;
const SECONDS_PER_HOUR = 3600;
// In AUTO the centre pumps stop when the slats are out. FlightGear A320-family, a320-fuel.xml: 16 degrees.
const CENTRE_STOP_SLATS = 16;

/** Tank of each entry in fuel.pumps: L TK 1, 2, CTR TK 1, 2, R TK 1, 2. */
export const PUMP_TANK = Object.freeze([LEFT, LEFT, CENTRE, CENTRE, RIGHT, RIGHT]);
const PUMP_LABEL = ["L TK PUMP 1", "L TK PUMP 2", "CTR TK PUMP 1", "CTR TK PUMP 2", "R TK PUMP 1", "R TK PUMP 2"];

const centreAllowed = s => s.fuel.centreManual || s.slats < CENTRE_STOP_SLATS;
export function pumpRunning(s, pump) {
  return s.fuel.pumps[pump] && hasAc(s) && s.fuel.kg[PUMP_TANK[pump]] > 0 && (PUMP_TANK[pump] !== CENTRE || centreAllowed(s));
}
const wingPumped = (s, side) => pumpRunning(s, side * 4) || pumpRunning(s, side * 4 + 1);
export const totalFuel = s => s.fuel.kg[LEFT] + s.fuel.kg[CENTRE] + s.fuel.kg[RIGHT];

/**
 * The tank engine `i` draws from. Without pumps it still draws from its own wing by suction, which is enough
 * on the ground; cross-feed helps only when the other side has a pump running.
 */
export function feedTank(s, i) {
  if (pumpRunning(s, 2 + i)) return CENTRE;
  const own = i ? RIGHT : LEFT, other = i ? LEFT : RIGHT;
  if (s.fuel.crossfeed && wingPumped(s, 1 - i) && !wingPumped(s, i)) return other;
  return own;
}
export const fuelAvailable = (s, i) => s.fuel.kg[feedTank(s, i)] > 0;

/** Numbers of the pump buttons that are off. */
export const pumpsOff = s => [...s.fuel.pumps.keys()].filter(pump => !s.fuel.pumps[pump]);

export function toggleFuelPump(s, pump) {
  s.fuel.pumps[pump] = !s.fuel.pumps[pump];
  const idle = s.fuel.pumps[pump] && !pumpRunning(s, pump);
  const why = !hasAc(s) ? "（沒有交流電，泵不會轉）" : "（油箱沒有油或自動停止，泵沒有運轉）";
  return PUMP_LABEL[pump] + " → " + (s.fuel.pumps[pump] ? "ON" : "OFF") + (idle ? why : "");
}

export function toggleCrossfeed(s) {
  s.fuel.crossfeed = !s.fuel.crossfeed;
  return "FUEL X FEED → " + (s.fuel.crossfeed ? "ON" : "OFF");
}

export function toggleCentreMode(s) {
  s.fuel.centreManual = !s.fuel.centreManual;
  return "FUEL MODE SEL → " + (s.fuel.centreManual ? "MAN" : "AUTO");
}

/** Adds fuel, wings first, and returns how much went in (kg). Used by the refuelling service. */
export function addFuel(s, kg) {
  let left = Math.max(0, kg);
  const fill = (tank, amount) => {
    const added = Math.min(amount, left, TANK_CAPACITY_KG[tank] - s.fuel.kg[tank]);
    s.fuel.kg[tank] += added;
    left -= added;
  };
  // Level the wings first, then share, so that neither side stays heavier than it was.
  const difference = s.fuel.kg[LEFT] - s.fuel.kg[RIGHT];
  fill(difference > 0 ? RIGHT : LEFT, Math.abs(difference));
  const half = left / 2;
  fill(LEFT, half);
  fill(RIGHT, half);
  fill(CENTRE, left);
  return kg - left;
}

export function advanceFuel(s, seconds) {
  for (let i = 0; i < 2; i++) {
    const flow = s.engines[i].ff;
    if (!flow) continue;
    const tank = feedTank(s, i), burned = Math.min(s.fuel.kg[tank], flow * seconds / SECONDS_PER_HOUR);
    s.fuel.kg[tank] -= burned;
    s.fuel.used[i] += burned;
  }
}
