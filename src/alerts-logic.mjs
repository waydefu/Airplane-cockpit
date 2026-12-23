// SPDX-License-Identifier: GPL-2.0-only
// What the crew has to notice at once, read from the state alone. Pure rules. For now it only ends the fast time; it is to
// feed MASTER CAUTION later, and until then no lamp may claim it.
// state.motion is optional: the aircraft of the page has none yet.
import {apuSpoolingDown} from "./apu-logic.mjs";
import {hasAc, hasDc} from "./electrical-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {pumpRunning} from "./fuel-logic.mjs";

const phaseOf = s => s.motion?.phase || "parked";
const BEHIND_TRACTOR = ["pushback", "towing"], ON_OWN_ENGINES = ["taxiing", "roll", "rotate", "climb", "accelerate", "stopping"];

const pumpsOf = side => [side * 4, side * 4 + 1]; // wing pumps in the order of PUMP_TANK
/** The same rule as the FAULT lamps of the wing pumps, a test compares them. */
const pumpFault = (s, side) => hasAc(s) && pumpsOf(side).some(pump => s.fuel.pumps[pump] && !pumpRunning(s, pump));
const pumpsOff = (s, side) => engineRunning(s, side) && pumpsOf(side).every(pump => !s.fuel.pumps[pump]);
/** Behind the tractor the engines may still be off; only one that ran and runs down is news. */
const stoppedOnTheWay = (s, i) => BEHIND_TRACTOR.includes(phaseOf(s)) && s.engines[i].phase === "stopping" ||
  ON_OWN_ENGINES.includes(phaseOf(s)) && !engineRunning(s, i);

const forBoth = row => [0, 1].map(row);
const ROWS = [
  ...forBoth(i => ["engine" + (i + 1) + "Fault", i + 1 + " 號引擎沒有啟動成功，或已自動停止", s => s.engines[i].fault !== ""]),
  ...forBoth(i => ["engine" + (i + 1) + "Stopped", "飛機移動中，" + (i + 1) + " 號引擎停了", s => stoppedOnTheWay(s, i)]),
  ...forBoth(i => ["pumpFault" + (i + 1), ["左翼", "右翼"][i] + "燃油泵沒有壓力（FAULT）", s => pumpFault(s, i)]),
  ...forBoth(i => ["pumpsOff" + (i + 1), i + 1 + " 號引擎運轉中，但" + ["左翼", "右翼"][i] + "的燃油泵都關著", s => pumpsOff(s, i)]),
  // MASTER is still on, so the user did not stop it.
  ["apuLost", "APU 因為斷電而停下", s => s.apuMaster && !hasDc(s) && apuSpoolingDown(s)],
  ["acLost", "引擎運轉中，但沒有交流電", s => !hasAc(s) && [0, 1].some(i => engineRunning(s, i))],
  ["halted", "飛機在途中停下", s => Boolean(s.motion?.halted)],
  ["rejected", "起飛已放棄", s => ["stopping", "stopped"].includes(phaseOf(s))]
];

/** {id: sentence}. Why an aircraft halts is said by the departure rules. */
export const ALERTS = Object.freeze(Object.fromEntries(ROWS.map(([id, text]) => [id, text])));
/** The ids of everything that is wrong now. */
export const alertsOf = s => ROWS.filter(([, , wrong]) => wrong(s)).map(([id]) => id);
/** Only what has just appeared: an alert that stays is known. */
export const newAlerts = (seen, ids) => ids.filter(id => !seen.includes(id));
