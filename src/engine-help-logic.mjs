// SPDX-License-Identifier: GPL-2.0-only
// What an engine that does not run needs next: which control in which position, or only time. The bar of the departure leads
// there. A switch whose next move would end a start that goes well is never named. Pure rules; the words are in departure-texts.mjs.
import {apuTooFast} from "./apu-logic.mjs";
import {hasDc} from "./electrical-logic.mjs";
import {STARTER_MIN_PSI, engineStarting, starterRefusal} from "./engine-logic.mjs";

const ON = 0, OFF = 1, X_BLEED_AUTO = 1, IGN_START = 2; // positions of ENG MASTER, X BLEED and ENG MODE
/** On the way to idle. The starter alone never gets there. */
const underWay = (s, i) => engineStarting(s, i) && (s.engines[i].fuelArmed || s.engines[i].phase === "lit");

/** Why the starter of engine i has no air: a step, or null when it has. */
function airStep(s, i) {
  if (s.bleedPsi[i] >= STARTER_MIN_PSI) return null;
  if (!s.apuAvailable) {
    if (!s.apuMaster) return {id: "apuMaster", control: "APUMasterBtn"};
    return s.apuStarting ? {id: "apuStarting"} : apuTooFast(s) ? {id: "apuTooFast"} : {id: "apuStart", control: "APUStartBtn"};
  }
  if (!s.apuBleed) return {id: "bleed", control: "APUBleedBtn"};
  return s.crossBleed === 0 && i === 1 ? {id: "crossBleed", control: "XbleedKnb", position: X_BLEED_AUTO} : {id: "air"};
}

/** {id: key of NEED_TEXT.start, number: of the engine it is about, control, position}; without a control there is only waiting. */
export function startStep(s, i) {
  const starting = [i, 1 - i].find(k => underWay(s, k)), control = i ? "Rcutoff" : "Lcutoff", number = i + 1;
  if (starting !== undefined) return {id: "starting", number: starting + 1};
  if (s.engineMasters[i]) return {id: "masterOff", number, control, position: OFF};
  if (starterRefusal(s, i)) return {id: "runningDown", number};
  if (!hasDc(s)) return {id: "battery", control: "BatteryBtn1"};
  return airStep(s, i) || (s.engineMode === 1 ? {id: "master", number, control, position: ON} : {id: "mode", control: "eng_mode", position: IGN_START});
}
