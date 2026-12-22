// SPDX-License-Identifier: GPL-2.0-only
// Compressed air: APU bleed, engine bleed, cross-bleed valve and the two air-conditioning packs. Pure rules.
import {moveTowards} from "./rates-logic.mjs";

export const CROSS_BLEED_POSITIONS = Object.freeze(["SHUT", "AUTO", "OPEN"]);
// Duct pressure from the APU or an idling engine. 示意: the Airbus airport document gives 40 psig for a ground air cart.
export const SUPPLY_PSI = 40;
const PSI_PER_SECOND = 40;   // 示意: a duct fills or empties in about a second
const ENGINE_BLEED_N2 = 60;  // 示意: percent N2 from which an engine can supply air
const PACK_MIN_PSI = 10;     // 示意

export const apuBleedOpen = s => s.apuAvailable && s.apuBleed;
/** AUTO follows the APU bleed valve, so the APU can feed both sides. */
export const crossBleedOpen = s => s.crossBleed === 2 || (s.crossBleed === 1 && apuBleedOpen(s));
/** The engine valves stay closed while the APU supplies air. */
export const engineBleedOpen = (s, i) => s.engineBleeds[i] && s.engines[i].n2 >= ENGINE_BLEED_N2 && !apuBleedOpen(s);

// The APU is connected to the left duct.
const sideSupplied = (s, i) => engineBleedOpen(s, i) || (i === 0 && apuBleedOpen(s));
const ductTarget = (s, i) => sideSupplied(s, i) || (crossBleedOpen(s) && sideSupplied(s, 1 - i)) ? SUPPLY_PSI : 0;

const starterInUse = s => s.engines[0].startValve || s.engines[1].startValve;
/** Air flows through a pack. Both close during an engine start, so the starter gets all the air. */
export const packFlowing = (s, i) => s.packs[i] && s.bleedPsi[i] >= PACK_MIN_PSI && !starterInUse(s);

export function toggleEngineBleed(s, index) {
  s.engineBleeds[index] = !s.engineBleeds[index];
  return "ENG " + (index + 1) + " BLEED → " + (s.engineBleeds[index] ? "ON" : "OFF");
}

export function togglePack(s, index) {
  s.packs[index] = !s.packs[index];
  const dry = s.packs[index] && s.bleedPsi[index] < PACK_MIN_PSI;
  return "PACK " + (index + 1) + " → " + (s.packs[index] ? "ON" : "OFF") + (dry ? "（目前沒有引氣）" : "");
}

export function selectCrossBleed(s, position) {
  s.crossBleed = position;
  return "X BLEED → " + CROSS_BLEED_POSITIONS[position];
}

export const bleedChanging = s => s.bleedPsi[0] !== ductTarget(s, 0) || s.bleedPsi[1] !== ductTarget(s, 1);

export function advanceBleed(s, seconds) {
  const left = ductTarget(s, 0), right = ductTarget(s, 1);
  s.bleedPsi[0] = moveTowards(s.bleedPsi[0], left, PSI_PER_SECOND * seconds);
  s.bleedPsi[1] = moveTowards(s.bleedPsi[1], right, PSI_PER_SECOND * seconds);
}
