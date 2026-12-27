// SPDX-License-Identifier: GPL-2.0-only
// Cabin and cargo doors: what is wanted and how far each door really is. Pure rules.
// There is no cockpit switch for a door: they are operated from the ground panel or by tapping them from outside.
import {hasAc} from "./electrical-logic.mjs";
import {engineTurning} from "./engine-logic.mjs";
import {moveTowards} from "./rates-logic.mjs";

export const DOORS = Object.freeze({
  L1: {name: "左前登機門"}, R1: {name: "右前服務門"}, L4: {name: "左後登機門"}, R4: {name: "右後服務門"},
  cargoFwd: {name: "前貨艙門", hydraulic: true}, cargoAft: {name: "後貨艙門", hydraulic: true}, cargoBulk: {name: "散裝貨艙門"}
});
export const DOOR_IDS = Object.freeze(Object.keys(DOORS));
const HAND_SECONDS = 5, HYDRAULIC_SECONDS = 20; // full travel, 示意: no published time was found
const MIN_PSI = 1500;                           // same working pressure as the flaps, FlightGear A320-family

/** The two big cargo doors are moved by the yellow system, whose electric pump starts by itself for them. */
export const cargoPumpNeeded = s =>
  s.doors.cargoFwd !== s.doorTargets.cargoFwd || s.doors.cargoAft !== s.doorTargets.cargoAft;
export const doorsClosed = s => DOOR_IDS.every(id => s.doors[id] === 0);
/** These are shut, and nobody opens them. */
export const doorsShut = (s, ids) => ids.every(id => s.doors[id] === 0 && s.doorTargets[id] === 0);
const doorMoving = (s, id) => s.doors[id] !== s.doorTargets[id] && (!DOORS[id].hydraulic || s.hydraulics.psi.yellow >= MIN_PSI);

/** "" or why this door stays shut. Whoever wants to open a door asks here: the user and the ground services. */
export const doorRefusal = (s, id) => engineTurning(s, 0) || engineTurning(s, 1) ? "引擎運轉中，不開" + DOORS[id].name : "";

/** Opens a closed door and closes an open one; a moving door turns back. A vehicle at the door: see ground-logic.mjs. */
export function operateDoor(s, id) {
  const door = DOORS[id];
  if (!door) return "沒有這個艙門";
  const open = s.doorTargets[id] === 0, refusal = open ? doorRefusal(s, id) : "";
  if (refusal) return refusal;
  if (door.hydraulic && !hasAc(s)) return door.name + "需要交流電帶動黃色電動液壓泵";
  s.doorTargets[id] = open ? 1 : 0;
  return door.name + (open ? "開啟中" : "關閉中");
}

const travelOf = id => DOORS[id].hydraulic ? HYDRAULIC_SECONDS : HAND_SECONDS;
/** Seconds until this door has gone there, from where it is now or from `at`. */
export const doorSeconds = (s, id, to, at = s.doors[id]) => Math.abs(to - at) * travelOf(id);
export const doorsChanging = s => DOOR_IDS.some(id => doorMoving(s, id));

export function advanceDoors(s, seconds) {
  let told = "";
  for (const id of DOOR_IDS) {
    if (!doorMoving(s, id)) continue;
    s.doors[id] = moveTowards(s.doors[id], s.doorTargets[id], seconds / travelOf(id));
    if (s.doors[id] === s.doorTargets[id]) told += (told && " · ") + DOORS[id].name + (s.doors[id] ? "已開啟" : "已關閉");
  }
  return told;
}
