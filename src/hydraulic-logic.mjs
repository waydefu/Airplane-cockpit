// SPDX-License-Identifier: GPL-2.0-only
// The three hydraulic systems, their pumps and the power transfer unit (PTU). Pure rules.
// Numbers marked [GPL] come from the FlightGear A320-family model, Systems/a320-hydraulic.xml.
import {busSource, hasAc, hasDc} from "./electrical-logic.mjs";
import {cargoPumpNeeded} from "./doors-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {interpolate, moveTowards} from "./rates-logic.mjs";

export const NORMAL_PSI = 3000;             // [GPL], also FlyByWire documentation
export const WORKING_PSI = 1500;            // [GPL] least pressure that moves flaps and slats
const RISE = 500, DECAY = 150;              // psi per second [GPL]
const ENGINE_PUMP = [[40, 0], [45, NORMAL_PSI]]; // percent N2 to output [GPL]
const PTU_START = 500, PTU_STOP = 250;      // pressure difference [GPL]
// 示意: FlightGear has .9, but then the PTU could never bring the difference below PTU_STOP and would run for ever.
const PTU_EFFICIENCY = .92;
const PTU_HOLD_SECONDS = 40;                // 示意: the PTU stays quiet for a while after a cargo door has moved

const engineOutput = (s, i, selected) => selected ? interpolate(ENGINE_PUMP, s.engines[i].n2) : 0;
/** AUTO: runs as soon as one engine runs. */
export const bluePumpRunning = s => s.hydraulics.bluePump && busSource(s, 0) !== "" && (engineRunning(s, 0) || engineRunning(s, 1));
export const yellowPumpRunning = s => hasAc(s) && (s.hydraulics.yellowElecPump || cargoPumpNeeded(s));

/** The first engine start would otherwise wake the PTU: parking brake set and exactly one ENG MASTER on. */
const ptuInhibited = s => s.parkingBrake && s.engineMasters[0] !== s.engineMasters[1] || s.hydraulics.ptuHold > 0 || cargoPumpNeeded(s);
function ptuWanted(s) {
  const h = s.hydraulics;
  return h.ptu && hasDc(s) && !ptuInhibited(s) && Math.abs(h.psi.green - h.psi.yellow) > (h.ptuRunning ? PTU_STOP : PTU_START);
}

/** What a system's own pumps give. */
const PUMPS = {
  green: s => engineOutput(s, 0, s.hydraulics.enginePumps.green),
  yellow: s => Math.max(engineOutput(s, 1, s.hydraulics.enginePumps.yellow), yellowPumpRunning(s) ? NORMAL_PSI : 0)
};
/** used: flaps, slats or spoilers move and take pressure. */
function targetOf(s, own, other, used = false) {
  const h = s.hydraulics, supply = h.psi[other], lifted = supply > h.psi[own] ? supply * PTU_EFFICIENCY : 0;
  // 示意: what the PTU has brought up stays while the pumps of the other system work and nothing takes it, so that the PTU can rest.
  const rests = h.ptu && hasDc(s) && !ptuInhibited(s) && !used && supply >= NORMAL_PSI && PUMPS[other](s) >= NORMAL_PSI && supply - h.psi[own] <= PTU_START;
  return Math.max(PUMPS[own](s), h.ptuRunning ? lifted : 0, rests ? Math.min(h.psi[own], supply * PTU_EFFICIENCY) : 0);
}
const blueTarget = s => bluePumpRunning(s) ? NORMAL_PSI : 0;

/** Pressure that moves flaps, slats and spoilers. While a cargo door moves, the yellow system serves only that door. */
export const usablePressure = (s, colour) => s.hydraulics.psi[colour] >= WORKING_PSI && !(colour === "yellow" && cargoPumpNeeded(s));
export const anyPressure = s => usablePressure(s, "green") || usablePressure(s, "yellow") || usablePressure(s, "blue");

/** The first of these systems whose own pump, driven by its engine or by the blue motor, is switched off, or undefined. */
export const pumpOff = (s, colours) => colours.find(colour => !(colour === "blue" ? s.hydraulics.bluePump : s.hydraulics.enginePumps[colour]));

const turned = (label, on, note) => label + " → " + (on ? "ON" : "OFF") + (on ? note : "");
export function toggleEnginePump(s, colour) {
  const pumps = s.hydraulics.enginePumps, i = colour === "green" ? 0 : 1;
  pumps[colour] = !pumps[colour];
  return turned("ENG " + (i + 1) + " PUMP", pumps[colour], engineRunning(s, i) ? "" : "（引擎沒有運轉，沒有壓力）");
}
export function toggleYellowPump(s) {
  s.hydraulics.yellowElecPump = !s.hydraulics.yellowElecPump;
  return turned("YELLOW ELEC PUMP", s.hydraulics.yellowElecPump, hasAc(s) ? "" : "（沒有交流電，泵不會轉）");
}
export function toggleBluePump(s) {
  s.hydraulics.bluePump = !s.hydraulics.bluePump;
  if (!s.hydraulics.bluePump) return "BLUE ELEC PUMP → OFF";
  return "BLUE ELEC PUMP → AUTO" + (bluePumpRunning(s) ? "" : "（引擎運轉後自動啟動）");
}
export function togglePtu(s) {
  s.hydraulics.ptu = !s.hydraulics.ptu;
  return "PTU → " + (s.hydraulics.ptu ? "AUTO" : "OFF");
}

export function hydraulicsChanging(s) {
  const h = s.hydraulics;
  return h.ptuHold > 0 && !cargoPumpNeeded(s) || ptuWanted(s) !== h.ptuRunning || h.psi.green !== targetOf(s, "green", "yellow") || h.psi.yellow !== targetOf(s, "yellow", "green") || h.psi.blue !== blueTarget(s);
}

const settle = (psi, target, seconds) => moveTowards(psi, target, (target > psi ? RISE : DECAY) * seconds);
export function advanceHydraulics(s, seconds, used) {
  const h = s.hydraulics, psi = h.psi;
  h.ptuHold = cargoPumpNeeded(s) ? PTU_HOLD_SECONDS : Math.max(0, h.ptuHold - seconds);
  h.ptuRunning = ptuWanted(s);
  const green = targetOf(s, "green", "yellow", used), yellow = targetOf(s, "yellow", "green", used);
  psi.green = settle(psi.green, green, seconds);
  psi.yellow = settle(psi.yellow, yellow, seconds);
  psi.blue = settle(psi.blue, blueTarget(s), seconds);
}
