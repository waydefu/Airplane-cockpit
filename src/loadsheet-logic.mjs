// SPDX-License-Identifier: GPL-2.0-only
// The last load sheet: a paper with the numbers of what was really on board and in the tanks at the moment it was written. Pure rules.
// It comes once nothing that weighs is still to come and the holds are shut, while the last passengers sit down: so the captain has it before the
// doors are shut, see REFERENCES 18. Nobody has to accept it: who goes on without has heard the numbers on the radio (示意).
//
// s.loadsheet = {out, by, edition, passengers, bagsForward, bagsAft, fuel}
//   out      there is one that still holds good; without it the numbers below mean nothing
//   by       "" nobody has taken it yet, "captain" accepted on the tablet, "radio" heard instead
//   edition  1 the first, 2 after the load has changed; it stays when a sheet is withdrawn
//   fuel     kg in the tanks at that moment; what the engines burn later does not change the paper
import {doorsShut} from "./doors-logic.mjs";
import {engineTurning} from "./engine-logic.mjs";
import {totalFuel} from "./fuel-logic.mjs";
import {EMPTY_KG, LOADS, TASKS, payloadOf} from "./load-logic.mjs";

const HOLDS = ["cargoFwd", "cargoAft", "cargoBulk"];
const LESS_THAN_ONE = 1; // kg: the paper has whole ones
const LOADED = ["passengers", "bagsForward", "bagsAft"];

export const initialLoadsheet = () => ({out: false, by: "", edition: 0, seen: 0, passengers: 0, bagsForward: 0, bagsAft: 0, fuel: 0});

/** Everything that this choice brings is there: nothing more is to come, and nobody brings any. */
const allThere = (s, load) => Object.keys(TASKS).filter(id => TASKS[id].load === load).every(id => {
  const stay = s.ground.services[id], goes = !stay || stay.phase === "leaving" || stay.next === "leaving";
  return goes && !s.load.again[id] && (!!s.load.ended[id] || TASKS[id].open(s) <= 0);
});
export const holdsShut = s => doorsShut(s, HOLDS);
/** What the sheet waits for, one by one: true once it is there. */
export const sheetNeeds = s => ({passengers: allThere(s, "passengers"), bags: allThere(s, "bags"), holds: holdsShut(s), fuel: allThere(s, "fuel")});
const isReady = s => Object.values(sheetNeeds(s)).every(Boolean);

/** Nothing comes on board any more, whatever has been asked for. */
const isFinal = s => s.ground.startClearance || s.departure.stage !== "parked";
/** The captain has said that the doors may be shut, or is further on: nobody brings a paper now. */
const goesOn = s => !!s.ground.services.clearance || engineTurning(s, 0) || engineTurning(s, 1) || isFinal(s);
const stillTrue = s => LOADED.every(place => s.load.aboard[place] === s.loadsheet[place]) && totalFuel(s) <= s.loadsheet.fuel + LESS_THAN_ONE;

/** What follows from a change of the aircraft. Returns what the user is told, or "". */
export function settleLoadsheet(s) {
  const sheet = s.loadsheet;
  if (sheet.out && !stillTrue(s)) Object.assign(sheet, {out: false, by: ""});
  const comes = !sheet.out && (isReady(s) || isFinal(s));
  if (comes) {
    Object.assign(sheet, {out: true, by: "", edition: sheet.edition + 1, fuel: Math.round(totalFuel(s))});
    for (const place of LOADED) sheet[place] = s.load.aboard[place];
  }
  if (sheet.out && !sheet.by && goesOn(s)) sheet.by = "radio";
  return !comes || sheet.by ? "" : sheet.edition > 1 ? "載重變了，新的載重表送到平板" : "最後載重表送到平板了";
}
/** It is there, and nobody has taken it yet. */
export const sheetWaits = s => s.loadsheet.out && !s.loadsheet.by;
/** The page that shows it is in front of the user. That is no acceptance. */
export function lookAtSheet(s) {
  if (s.loadsheet.out) s.loadsheet.seen = s.loadsheet.edition;
}
/** Nobody has looked at this edition yet: worth a small button. */
export const sheetIsOffered = s => sheetWaits(s) && s.loadsheet.seen !== s.loadsheet.edition;
/** It belongs to what is being prepared now: no engine has burned anything since it was written. */
export const sheetIsNew = s => s.loadsheet.out && totalFuel(s) >= s.loadsheet.fuel - LESS_THAN_ONE;
/** The captain accepts what is on the tablet. Returns the sentence shown to the user. */
export function acceptLoadsheet(s) {
  if (!s.loadsheet.out) return "載重變了，等新的載重表";
  if (sheetWaits(s)) s.loadsheet.by = "captain";
  return "機長接受載重表";
}
/** kg, as the paper says: without fuel, and with what was in the tanks. */
export function sheetWeights({passengers, bagsForward, bagsAft, fuel}) {
  const zeroFuel = EMPTY_KG + payloadOf(passengers, bagsForward + bagsAft);
  return {zeroFuel, all: zeroFuel + fuel};
}
export const EACH_KG = Object.freeze({passenger: LOADS.passengers.kg, bag: LOADS.bags.kg});
