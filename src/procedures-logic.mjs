// SPDX-License-Identifier: GPL-2.0-only
// What is going on by itself and will come to an end: the reason to keep the screen on, and what the start screen says
// about a saved flight. Pure rules. An engine at idle, a dry crank, which goes on until somebody ends it, or a
// vehicle that only waits for something is not a procedure. Neither is the standby instrument finding the horizon: it takes
// 90 seconds and nobody waits for it.
import {apuSpoolingDown} from "./apu-logic.mjs";
import {doorsChanging} from "./doors-logic.mjs";
import {engineStarting} from "./engine-logic.mjs";
import {flapsMoving, slatsMoving} from "./flight-controls-logic.mjs";
import {SERVICES} from "./ground-services.mjs";

const working = (service, stay) => !!stay && stay.phase !== "waiting" && !(service.stays && stay.phase === "active" && stay.progress >= 1);

/** The starter turns the engine without fuel and ignition. */
export const dryCranking = (s, i) => s.engines[i].phase === "motoring" && !s.engines[i].fuelArmed;

/** One short sentence (zh-TW) for each running procedure, the most important first. */
export function runningProcedures(s) {
  const list = [];
  for (const i of [0, 1]) {
    if (engineStarting(s, i) && !dryCranking(s, i)) list.push(i + 1 + " 號引擎啟動中");
    else if (s.engines[i].phase === "stopping") list.push(i + 1 + " 號引擎停轉中");
  }
  if (s.apuStarting) list.push("APU 啟動中");
  else if (apuSpoolingDown(s)) list.push("APU 停轉中");
  for (const service of SERVICES) if (working(service, s.ground.services[service.id])) list.push("地勤「" + service.label + "」進行中");
  if (doorsChanging(s)) list.push("艙門移動中");
  if (slatsMoving(s) || flapsMoving(s)) list.push("襟翼移動中");
  return list;
}
