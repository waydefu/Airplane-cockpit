// SPDX-License-Identifier: GPL-2.0-only
// Two LEAP-1A26 engines on the ground: automatic start, manual start, dry crank, idle and shutdown. Pure rules.
// Speeds and rates marked [GPL] come from the FlightGear A320-family model (Engines/leap-1a26_1.xml,
// Systems/a320-ignition.xml), which is a simulator's understanding and not manufacturer data. 示意 marks our own choice.
import {hasDc} from "./electrical-logic.mjs";
import {fuelAvailable} from "./fuel-logic.mjs";
import {approach, interpolate, moveTowards} from "./rates-logic.mjs";

export const IDLE_N1 = 20.1, IDLE_N2 = 70.2;   // percent [GPL]
export const LIGHT_OFF_N2 = 28.5;              // [GPL]
const STARTER_CUTOUT_N2 = 50;           // [GPL]
export const STARTER_MIN_PSI = 20;      // [GPL]
const RESTART_MAX_N2 = 16;              // 示意: the starter must not engage a fast-turning engine
const NO_AIR_SECONDS = 10;              // 示意
const AMBIENT_C = 18;                   // same value as in the ATIS demonstration
const IDLE_EGT = 520;                   // 示意: the simulators disagree, 330 (FlightGear) and about 520 (FlyByWire)
const IDLE_FUEL_FLOW = 290;             // kg/h, FlyByWire documentation

const FUEL_ON_N2 = 20;                         // [GPL]: 16 percent plus a delay of 2.2 s at the starter's rate
const DRY_CRANK_N2 = 28, DRY_CRANK_N1 = 1.7;   // 示意: what the starter alone reaches
const VALVE_SECONDS = 1;                       // [GPL] start valve travel
const STARTER_N1_RATE = .11, STARTER_N2_RATE = 1.845; // percent per second [GPL]
const BURNING_N1_RATE = .503, BURNING_N2_RATE = 1.127; // [GPL]
const SPIN_DOWN_TAU = 9.5, STOPPED_BELOW = .5;  // seconds [GPL]; percent, 示意
// Percent N2 to EGT and fuel flow while burning. 示意, except the ends at idle.
const EGT_BY_N2 = [[LIGHT_OFF_N2, 200], [36, 480], [48, 640], [60, 560], [IDLE_N2, IDLE_EGT]];
// Percent N1 to EGT of an engine that has reached idle; engine-power-logic.mjs moves its N1. 示意: 84 percent are full thrust
// and stay well below the red line of 1060 °C of the type data sheet.
const EGT_BY_N1 = [[IDLE_N1, IDLE_EGT], [84, 850]];
const FLOW_BY_N2 = [[LIGHT_OFF_N2, 110], [STARTER_CUTOUT_N2, 230], [IDLE_N2, IDLE_FUEL_FLOW]];
const LIGHT_OFF_FLOW = 90;                     // kg/h, 示意
const EGT_TAU = 2, EGT_COOL_TAU = 90;          // seconds, 示意
const IDLE_OIL_PSI = 30;                       // 示意; the type data sheet requires at least 17.4 psid at idle
const IDLE_OIL_C = 60, OIL_TAU = 150;          // 示意

/**
 * Which engine is started first; the marshaller, the ground crew and the guide follow this. Engine 2 first is the order
 * most A320 operators used; FlyByWire notes that Airbus has since changed its own procedure to engine 1 first.
 */
export const START_ORDER = Object.freeze([1, 0]);

export const newEngine = () => ({
  phase: "off",           // off, motoring (starter), lit (burning, below idle), idle, stopping
  n1: 0, n2: 0,           // percent
  egt: AMBIENT_C,         // °C
  ff: 0,                  // kg/h
  oilPsi: 0, oilTemp: AMBIENT_C,
  startValve: false,      // commanded open
  starterTurning: false,  // air has reached the starter during this start
  fuelArmed: false,       // this start will add fuel and ignition; false for a dry crank
  igniter: "",            // "", "A", "B", or "AB" in a manual start
  fault: "",              // NO_AIR, NO_POWER, AIR_LOST, NO_FUEL; stays until ENG MASTER is OFF
  starts: 0,              // light-offs so far; the igniters take turns
  seconds: 0              // since the phase began
});

export const engineRunning = (s, i) => s.engines[i].phase === "idle";
/** What a running engine does: "慢車", or its N1 once it gives more than that. */
export const runningText = n1 => n1 > IDLE_N1 + 1 ? "N1 " + Math.round(n1) + "%" : "慢車";
/** Turning or about to turn: nobody may be near it. */
export const engineTurning = (s, i) => s.engines[i].phase !== "off";
export const engineStarting = (s, i) => s.engines[i].phase === "motoring" || s.engines[i].phase === "lit";
/** Which engine comes next, in START_ORDER; -1 while one is starting and when both run. */
export const engineOffered = s => engineStarting(s, 0) || engineStarting(s, 1) ? -1 : START_ORDER.find(i => !engineRunning(s, i)) ?? -1;
/** The engine computer has power, so its values can be shown. */
export const fadecPowered = (s, i) => s.engines[i].n2 > RESTART_MAX_N2 ||
  hasDc(s) && (s.engineMode !== 0 || s.engineMasters[i] || engineTurning(s, i));

const FAULT_TEXT = {
  NO_AIR: "沒有引氣，起動機轉不動",
  AIR_LOST: "啟動途中失去引氣，已自動停止",
  NO_POWER: "啟動途中失去供電，已自動停止",
  NO_FUEL: "沒有燃油，已停止"
};
export const faultText = fault => FAULT_TEXT[fault] || "";

function enter(engine, phase) {
  engine.phase = phase;
  engine.seconds = 0;
}

function stop(s, i, fault) {
  const e = s.engines[i];
  e.startValve = e.starterTurning = e.fuelArmed = false;
  e.igniter = "";
  e.ff = 0;
  s.manualStarts[i] = false;
  enter(e, e.n1 > 0 || e.n2 > 0 ? "stopping" : "off");
  // Without ENG MASTER there is no start to cancel, so nothing could clear the fault: only tell the user.
  if (fault && s.engineMasters[i]) e.fault = fault;
  return fault ? "引擎 " + (i + 1) + "：" + FAULT_TEXT[fault] : "";
}

function openStartValve(engine) {
  engine.startValve = true;
  engine.starterTurning = false;
  enter(engine, "motoring");
}

/** Why the starter may not engage now, or "". */
export function starterRefusal(s, i) {
  const e = s.engines[i];
  if (e.phase !== "stopping" || e.n2 <= RESTART_MAX_N2) return "";
  return "引擎 " + (i + 1) + " 仍在停轉（N2 " + Math.round(e.n2) + "%），低於 " + RESTART_MAX_N2 + "% 才能再啟動（示意）";
}

export function toggleEngineMaster(s, i) {
  const e = s.engines[i], name = "ENG MASTER " + (i + 1);
  if (s.engineMasters[i]) {
    s.engineMasters[i] = false;
    e.fault = "";
    const stopped = engineStarting(s, i) || engineRunning(s, i);
    if (stopped) stop(s, i, "");
    return name + " → OFF" + (stopped ? "，切斷燃油" : "");
  }
  const refusal = starterRefusal(s, i);
  if (refusal) return refusal;
  s.engineMasters[i] = true;
  if (s.engineMode !== 1) return name + " → ON，但引擎不會啟動：請先關閉，把 ENG MODE 轉到 IGN/START 再打開";
  if (!hasDc(s)) {
    if (e.phase === "motoring") stop(s, i, "NO_POWER"); // a dry crank whose power failed just now
    e.fault = "NO_POWER";
    return name + " → ON，但沒有供電，引擎不會啟動；請先關閉，接通電源後再打開";
  }
  e.fault = "";
  e.fuelArmed = true;
  if (e.phase !== "motoring") openStartValve(e);
  return name + " → ON，" + (s.manualStarts[i] ? "手動啟動：轉速足夠後供油點火" : "開始自動啟動");
}

export function toggleManualStart(s, i) {
  const e = s.engines[i], name = "MAN START " + (i + 1);
  if (s.manualStarts[i]) {
    s.manualStarts[i] = false;
    // Once fuel is armed the start belongs to ENG MASTER; the button only ends a dry crank.
    if (e.phase === "motoring" && !e.fuelArmed) stop(s, i, "");
    return name + " → OFF";
  }
  if (s.engineMode === 0) return "MAN START 只在 ENG MODE 為 CRANK 或 IGN/START 時有作用";
  if (!hasDc(s)) return "MAN START 需要供電";
  if (engineStarting(s, i) || engineRunning(s, i)) return "引擎 " + (i + 1) + " 已在啟動或運轉";
  if (s.engineMasters[i]) return "請先關閉 ENG MASTER " + (i + 1);
  const refusal = starterRefusal(s, i);
  if (refusal) return refusal;
  s.manualStarts[i] = true;
  openStartValve(e);
  return name + " → ON，起動機帶動引擎" + (s.engineMode === 1 ? "；N2 上升後打開 ENG MASTER 供油點火" : "，不供油、不點火");
}

export const ENGINE_MODES = Object.freeze(["CRANK", "NORM", "IGN/START"]); // engineMode is the index minus one
export function selectEngineMode(s, index) {
  s.engineMode = index - 1;
  // A start that has begun goes on: only ENG MASTER OFF cancels it. A dry crank needs its selector position.
  if (s.engineMode === 0) for (let i = 0; i < 2; i++) {
    if (s.engines[i].phase === "motoring" && !s.engines[i].fuelArmed) stop(s, i, "");
  }
  return "ENG MODE → " + ENGINE_MODES[index];
}

function runDown(e, seconds) {
  e.n1 = approach(e.n1, 0, seconds, SPIN_DOWN_TAU, STOPPED_BELOW);
  e.n2 = approach(e.n2, 0, seconds, SPIN_DOWN_TAU, STOPPED_BELOW);
}

function advanceMotoring(s, i, seconds) {
  const e = s.engines[i];
  if (!hasDc(s)) return stop(s, i, "NO_POWER");
  if (s.bleedPsi[i] < STARTER_MIN_PSI) {
    if (e.starterTurning) return stop(s, i, "AIR_LOST");
    runDown(e, seconds);
    return e.seconds >= NO_AIR_SECONDS ? stop(s, i, "NO_AIR") : "";
  }
  if (e.seconds < VALVE_SECONDS) return "";
  e.starterTurning = true;
  e.n1 = moveTowards(e.n1, DRY_CRANK_N1, STARTER_N1_RATE * seconds);
  e.n2 = moveTowards(e.n2, e.fuelArmed ? LIGHT_OFF_N2 : DRY_CRANK_N2, STARTER_N2_RATE * seconds);
  if (!e.fuelArmed || e.n2 < FUEL_ON_N2) return "";
  if (!fuelAvailable(s, i)) return stop(s, i, "NO_FUEL");
  e.ff = LIGHT_OFF_FLOW;
  e.igniter = s.manualStarts[i] ? "AB" : e.starts % 2 ? "B" : "A";
  if (e.n2 < LIGHT_OFF_N2) return "";
  e.starts++;
  enter(e, "lit");
  return "引擎 " + (i + 1) + " 點火成功";
}

function advanceLit(s, i, seconds) {
  const e = s.engines[i];
  if (!fuelAvailable(s, i)) return stop(s, i, "NO_FUEL");
  if (e.startValve) {
    if (!hasDc(s)) return stop(s, i, "NO_POWER");
    if (s.bleedPsi[i] < STARTER_MIN_PSI) return stop(s, i, "AIR_LOST");
  }
  e.n1 = moveTowards(e.n1, IDLE_N1, BURNING_N1_RATE * seconds);
  e.n2 = moveTowards(e.n2, IDLE_N2, BURNING_N2_RATE * seconds);
  e.ff = interpolate(FLOW_BY_N2, e.n2);
  if (e.n2 >= STARTER_CUTOUT_N2 && e.startValve) {
    // From here the engine accelerates by itself and its own generator supplies the engine computer.
    e.startValve = e.starterTurning = false;
    e.igniter = "";
    s.manualStarts[i] = false;
  }
  if (e.n1 < IDLE_N1 || e.n2 < IDLE_N2) return "";
  enter(e, "idle");
  return "引擎 " + (i + 1) + " 已穩定在慢車";
}

function advanceStopping(e, i, seconds) {
  runDown(e, seconds);
  if (e.n1 > 0 || e.n2 > 0) return "";
  enter(e, "off");
  return "引擎 " + (i + 1) + " 已停轉（示意）";
}

function advanceTemperatures(e, seconds) {
  const running = e.phase === "idle", burning = running || e.phase === "lit";
  const hot = running ? interpolate(EGT_BY_N1, e.n1) : interpolate(EGT_BY_N2, e.n2);
  e.egt = burning ? approach(e.egt, hot, seconds, EGT_TAU, .5) : approach(e.egt, AMBIENT_C, seconds, EGT_COOL_TAU, 1);
  e.oilTemp = approach(e.oilTemp, burning ? IDLE_OIL_C : AMBIENT_C, seconds, OIL_TAU, 1);
  e.oilPsi = IDLE_OIL_PSI * e.n2 / IDLE_N2;
}

/** Moves one engine on by `seconds`. Returns what the user should hear about, or "". */
export function advanceEngine(s, i, seconds) {
  const e = s.engines[i];
  let told = "";
  if (e.phase !== "off") e.seconds += seconds;
  if (e.phase === "motoring") told = advanceMotoring(s, i, seconds);
  else if (e.phase === "lit") told = advanceLit(s, i, seconds);
  else if (e.phase === "idle" && !fuelAvailable(s, i)) told = stop(s, i, "NO_FUEL");
  else if (e.phase === "stopping") told = advanceStopping(e, i, seconds);
  advanceTemperatures(e, seconds);
  return told;
}

/** Something about this engine changes without the user. */
export function engineChanging(s, i) {
  const e = s.engines[i];
  return e.phase !== "off" || e.egt !== AMBIENT_C || e.oilTemp !== AMBIENT_C;
}
