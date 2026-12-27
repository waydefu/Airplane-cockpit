// SPDX-License-Identifier: GPL-2.0-only
// What is going on by itself and will come to an end: the reason to keep the screen on, and what the start screen says
// about a saved flight. Pure rules. An engine at idle, a dry crank, which goes on until somebody ends it, or a
// vehicle that only waits for the user is not a procedure. Neither is the standby instrument finding the horizon: it takes
// 90 seconds and nobody waits for it.
import {ACCESS_IDS, accessChanging, accessSeconds} from "./access-logic.mjs";
import {agreedIn} from "./cabin-door-logic.mjs";
import {apuProcesses} from "./apu-cycle-logic.mjs";
import {departureProcedures} from "./departure-time-logic.mjs";
import {DOOR_IDS, cargoPumpNeeded, doorSeconds, doorsChanging} from "./doors-logic.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {engineStarting} from "./engine-logic.mjs";
import {flapsMoving, slatsMoving} from "./flight-controls-logic.mjs";
import {heldBy} from "./ground-logic.mjs";
import {SERVICES} from "./ground-services.mjs";
import {secondsLeft, wholeVisit} from "./ground-time-logic.mjs";
import {inertialLeft, inertialProgress} from "./inertial-cycle-logic.mjs";

const settled = (service, stay) => service.stays && stay.phase === "active" && stay.progress >= 1;
/** Doors and covers that move, or that get pressure for it: the pump of the cargo doors takes some seconds. */
const doorsMove = s => doorsChanging(s) || accessChanging(s) || cargoPumpNeeded(s) && hasAc(s);
/** The purser and the captain speak about the doors. */
const beingAgreed = (s, service, stay) => service.clearsStand && stay.next === "arriving" && !s.ground.services.boarding && agreedIn(s, stay) > 0;
/** A vehicle that waits for a door or for another one that is moving goes on by itself; for anything else it needs the user. */
const working = (s, service, stay) => !!stay && !settled(service, stay) && (stay.phase !== "waiting" || !heldBy(s, service, stay) || doorsMove(s) || beingAgreed(s, service, stay) ||
  SERVICES.some(({id}) => ["arriving", "leaving"].includes(s.ground.services[id]?.phase)));

/**
 * Why a service has stopped on its way and needs the user, for example a cargo door without electricity, or "". Such a one is
 * not in the list below; whoever waited for it has to hear this, because it is not done.
 */
export function heldUp(s, id) {
  const service = SERVICES.find(one => one.id === id), stay = service && s.ground.services[id];
  return stay?.phase === "waiting" && !working(s, service, stay) ? heldBy(s, service, stay) : "";
}

/** Seconds until the last one at the stand has gone and the doors and covers are shut: what the clearance waits for. */
const standClearIn = s => Math.max(accessSeconds(s, ACCESS_IDS, 0), ...DOOR_IDS.map(id => doorSeconds(s, id, 0)), ...SERVICES.filter(({zone, clearsStand}) => zone !== "nose" && !clearsStand)
  .map(service => {const stay = s.ground.services[service.id]; return stay ? secondsLeft(s, service, stay) : 0;}));

/** The starter turns the engine without fuel and ignition. */
export const dryCranking = (s, i) => s.engines[i].phase === "motoring" && !s.engines[i].fuelArmed;

const APU_TEXT = {start: "APU 啟動中", cooldown: "APU 冷卻運轉中", spoolDown: "APU 停轉中"};
/** The unit that takes longest: [seconds left, share done], or null when none is aligning. */
function alignment(s) {
  const unit = s.inertial.reduce((longest, next) => inertialLeft(next) > inertialLeft(longest) ? next : longest), left = inertialLeft(unit);
  return left ? [left, inertialProgress(unit).share] : null;
}

/**
 * [{id, text, left, share}], the most important first: a fixed name, a short sentence (zh-TW), the seconds left and the
 * share done, 0 to 1; null where nobody knows it.
 */
export function runningProcedures(s) {
  const list = departureProcedures(s), add = (id, text, left = null, share = null) => list.push({id, text, left, share});
  for (const i of [0, 1]) {
    if (engineStarting(s, i) && !dryCranking(s, i)) add("engine" + (i + 1), i + 1 + " 號引擎啟動中");
    else if (s.engines[i].phase === "stopping") add("engine" + (i + 1), i + 1 + " 號引擎停轉中");
  }
  for (const {id, remaining, share} of apuProcesses(s.apu)) if (APU_TEXT[id]) add("apu", APU_TEXT[id], remaining, share);
  const aligning = alignment(s);
  if (aligning) add("inertial", "慣性系統校準中", ...aligning);
  for (const service of SERVICES) {
    const stay = s.ground.services[service.id];
    if (!working(s, service, stay)) continue;
    const left = secondsLeft(s, service, stay) + (stay.next === "arriving" && service.clearsStand ? agreedIn(s, stay) + standClearIn(s) : 0);
    add(service.id, "地勤「" + service.label + "」進行中", left, Math.max(0, 1 - left / wholeVisit(service, stay)));
  }
  if (doorsMove(s)) add("doors", "艙門移動中");
  if (slatsMoving(s) || flapsMoving(s)) add("flaps", "襟翼移動中");
  return list;
}
