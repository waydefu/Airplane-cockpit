// SPDX-License-Identifier: GPL-2.0-only
// Independent A320 ground interaction mock. Not for real aircraft operation.
// Holds the one aircraft state and runs the rules on it. Rules live in the *-logic.mjs modules, controls in controls.mjs.
import {accessChanging, advanceAccess, initialAccess} from "./access-logic.mjs";
import {hasAc, settleElectrical} from "./electrical-logic.mjs";
import {parkedAirframe} from "./airframe-logic.mjs";
import {advanceApu, apuChanging, apuCoolingLeft, apuSpoolingDown, apuStartPercent, initialApu, settleApu} from "./apu-logic.mjs";
import {advanceBleed, bleedChanging} from "./bleed-logic.mjs";
import {initialDeparture} from "./departure-logic.mjs";
import {advanceDoors, doorsChanging, DOOR_IDS} from "./doors-logic.mjs";
import {advanceEngine, engineChanging, engineRunning, engineStarting, engineTurning, newEngine, runningText} from "./engine-logic.mjs";
import {fcuText, settleFcu} from "./fcu-logic.mjs";
import {SPOILERS, advanceFlightControls, flightControlsChanging, takesPressure} from "./flight-controls-logic.mjs";
import {advanceFuel} from "./fuel-logic.mjs";
import {advanceGround, groundBusy, initialGround, requestDoor, requestService as callService} from "./ground-logic.mjs";
import {advanceHydraulics, hydraulicsChanging} from "./hydraulic-logic.mjs";
import {advanceInertial, inertialChanging, initialInertial, irReadout, settleInertial} from "./inertial-logic.mjs";
import {ANNUNCIATOR_POSITIONS, DOME_POSITIONS} from "./lighting-logic.mjs";
import {changeLoad as changeAmount, initialLoad} from "./load-logic.mjs";
import {initialBriefing, settleBriefing} from "./briefing-logic.mjs";
import {initialLoadsheet, settleLoadsheet} from "./loadsheet-logic.mjs";
import {initialMotion} from "./motion-logic.mjs";
import {advanceStandby, initialStandby, isisStarting, settleStandby} from "./standby-logic.mjs";
import {initialTablet, settleTablet, touchTablet} from "./tablet-rules-logic.mjs";
import {countdown} from "./timing-logic.mjs";
import {controlById} from "./controls.mjs";
import {positionsOf, turnGrip} from "./grip-logic.mjs";

export {hasAc, hasDc} from "./electrical-logic.mjs";
export {apuSpoolingDown} from "./apu-logic.mjs";
export {adjustFcu} from "./fcu-logic.mjs";
export {ANNUNCIATOR_POSITIONS, DOME_POSITIONS, effectiveLighting} from "./lighting-logic.mjs";
export {CONTROL_LABELS} from "./controls.mjs";

const STEP_SECONDS = .25;       // longest step of the rules
const MAX_CATCH_UP_SECONDS = 120; // after a hidden tab

const allDoorsClosed = () => Object.fromEntries(DOOR_IDS.map(id => [id, 0]));

export function initialState() {
  return {
    batteries: [false, false], externalConnected: true, externalPower: false,
    generators: [true, true], busTie: true, // button positions
    ...initialApu(),                 // apu: the APU as it is; the other fields follow from it, see apu-logic.mjs
    apuGenerator: true,              // button position
    engineMode: 0,                   // -1 CRANK, 0 NORM, 1 IGN/START
    engineMasters: [false, false], manualStarts: [false, false], // lever and button positions
    engines: [newEngine(), newEngine()], // actual engine state, see engine-logic.mjs; [0] is the left one
    engineBleeds: [true, true], packs: [true, true], // button positions
    crossBleed: 1,                   // index into CROSS_BLEED_POSITIONS
    bleedPsi: [0, 0],                // pressure in the left and right duct
    hydraulics: {
      psi: {green: 0, yellow: 0, blue: 0},
      enginePumps: {green: true, yellow: true}, bluePump: true, yellowElecPump: false, ptu: true, // button positions
      ptuRunning: false, ptuHold: 0, // ptuHold: seconds the PTU stays inhibited after a cargo door
      ptuLifted: ""                  // the system that the PTU has brought up and that keeps its pressure while the PTU rests
    },
    flapLever: 0,                    // selected: index into FLAP_POSITIONS
    slats: 0, flaps: 0,              // actual: degrees
    speedBrakeLever: 0,              // selected, 0–1
    groundSpoilers: 0,               // 1: the panels are wanted fully open to stop on the runway. Nothing asks for it yet
    spoilers: SPOILERS.map(() => 0), // actual: degrees for panels 1 to 5, the same on both wings
    aileronDroop: 1, elevatorDroop: 1, // 0–1: how far the surfaces hang without pressure
    fuel: {
      kg: [3000, 0, 3000],           // left, centre, right; 示意 quantity
      pumps: [false, false, false, false, false, false], // button positions in the order of PUMP_TANK
      crossfeed: false, centreManual: false,
      used: [0, 0]                   // kg burned by each engine
    },
    doors: allDoorsClosed(), doorTargets: allDoorsClosed(), // actual and wanted: 0 closed, 1 open
    access: initialAccess(),         // covers opened by hand on the ground, see access-logic.mjs
    ir: [0, 0, 0],                   // selector positions: index into IR_POSITIONS
    inertial: initialInertial(),     // actual: what the three units have got to, see inertial-logic.mjs
    motion: initialMotion(),         // actual: where the aircraft is and how it moves, see motion-logic.mjs
    departure: initialDeparture(),   // the stage of the way out, see departure-logic.mjs. Nothing moves the aircraft yet
    airframe: parkedAirframe(),      // actual: gear, wheels and rudders as seen outside; follows from motion, never saved
    beacon: false, seatbelts: false, noSmoking: 0, emergencyLights: 0, // indices into the positions of signs-logic.mjs
    parkingBrake: true, fd: [false, false],
    exteriorLights: {navLogo: 0, strobe: 0, wing: false, landing: [0, 0], nose: 0, turnoff: false}, // switch positions
    wipers: [0, 0],
    dome: 0, annunciator: 1,         // index into DOME_POSITIONS, ANNUNCIATOR_POSITIONS
    lights: {panel: .6, overhead: .6, flood: 0, pedestalFlood: 0}, // knob positions 0–1
    speed: 250, heading: 0, altitude: 1000, // FCU targets: kt, degrees, ft
    sdPage: "",                      // page chosen with an ECAM key; "" is automatic
    ground: initialGround(), load: initialLoad(), // load: chosen and really on board, see load-logic.mjs
    loadsheet: initialLoadsheet(),   // the paper about it, with the numbers of its moment, see loadsheet-logic.mjs
    briefing: initialBriefing(), standby: initialStandby(), tablet: initialTablet(),
    sweep: {},                       // which way a plain tap moves a control with several positions
    last: "冷艙已就緒，請依序接通電源"
  };
}

const SEPARATOR = " · ";
const join = (first, second) => first && second ? first + SEPARATOR + second : first || second;

/** Consequences of a change that do not take time. Returns what the user must also be told, or "". */
export function settle(s) {
  const told = join(settleElectrical(s), settleApu(s));
  settleFcu(s);
  settleStandby(s);
  settleInertial(s);
  settleBriefing(s);
  const sheet = settleLoadsheet(s);
  settleTablet(s);
  return join(told, sheet);
}
function finish(s, message) {
  s.last = join(message, settle(s));
  return s.last;
}

// Every function below that changes the state returns the sentence shown to the user.

/** Moves one control. `direction` is 1 or -1. */
export function operate(s, id, direction = 1) {
  const control = controlById(id);
  return finish(s, control ? control.operate(s, direction) : "控制器 " + id + " 尚未接入");
}
/** Moves a control with several positions straight to one of them. */
export function selectPosition(s, id, index) {
  const set = positionsOf(controlById(id));
  if (!set?.positions?.[index]) return "控制器 " + id + " 沒有這個位置";
  return finish(s, set.position(s) === index ? "已在這個位置" : set.select(s, index));
}
/** Turns or slides a control by some steps and stops at its ends, see grip-logic.mjs. */
export const turnControl = (s, id, steps) => finish(s, turnGrip(controlById(id).grip, s, steps));
/** Calls a ground service or sends it away. */
export const requestService = (s, id) => finish(s, callService(s, id));
/** One press on − or ＋ of what is to come on board. */
export const changeLoad = (s, id, step) => finish(s, changeAmount(s, id, step));
/** Opens or closes a door from outside. */
export const operateDoor = (s, id) => finish(s, requestDoor(s, id));
/** Something was touched on the glass of a tablet, see tablet-rules-logic.mjs. */
export const operateTablet = (s, touch) => finish(s, touchTablet(s, touch));

/** One small step of every system. Suppliers come before consumers. */
function step(s, seconds, tell) {
  tell(advanceApu(s, seconds));
  advanceBleed(s, seconds);
  tell(advanceEngine(s, 0, seconds));
  tell(advanceEngine(s, 1, seconds));
  advanceHydraulics(s, seconds, colour => takesPressure(s, colour));
  tell(advanceFlightControls(s, seconds));
  tell(advanceDoors(s, seconds));
  tell(advanceAccess(s, seconds));
  tell(advanceGround(s, seconds));
  advanceFuel(s, seconds);
  advanceStandby(s, seconds);
  tell(advanceInertial(s, seconds));
  tell(settle(s));
}

/** Lets time pass. True when something happened that the user should hear about; the sentence is in s.last. */
export function advance(s, seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return false;
  let told = "";
  const tell = message => { told = join(told, message); };
  for (let left = Math.min(seconds, MAX_CATCH_UP_SECONDS); left > 1e-9; left -= STEP_SECONDS) step(s, Math.min(left, STEP_SECONDS), tell);
  if (!told) return false;
  s.last = told;
  return true;
}

/** True while anything changes by itself, so time has to be advanced. */
export function needsTick(s) {
  return apuChanging(s) || bleedChanging(s) || engineChanging(s, 0) || engineChanging(s, 1) ||
    hydraulicsChanging(s) || flightControlsChanging(s) || doorsChanging(s) || accessChanging(s) || groundBusy(s) || isisStarting(s) || inertialChanging(s);
}

function apuReadout(s) {
  if (s.apuAvailable) return "AVAIL";
  if (s.apuStarting) return "START " + apuStartPercent(s) + "%";
  const cooling = apuCoolingLeft(s);
  if (cooling) return "冷卻 " + countdown(cooling);
  if (apuSpoolingDown(s)) return "STOPPING " + Math.round(s.apuN) + "%";
  return s.apuMaster ? "MASTER ON" : "OFF";
}

function engineReadout(s) {
  const starting = [0, 1].find(i => engineStarting(s, i));
  if (starting !== undefined) return "N2 " + Math.floor(s.engines[starting].n2) + "%";
  const running = [0, 1].filter(i => engineRunning(s, i));
  return running.length ? running.length + "/2 " + runningText(Math.max(...running.map(i => s.engines[i].n1))) : [0, 1].some(i => engineTurning(s, i)) ? "停轉中" : "OFF";
}

/** Short status texts for the interface. */
export function readouts(s) {
  return {
    power: hasAc(s) ? "AC POWER" : "OFF",
    external: s.externalPower ? "ON" : s.externalConnected ? "AVAIL" : "DISCONNECTED",
    apu: apuReadout(s), engines: engineReadout(s),
    ir: irReadout(s),
    batteries: s.batteries.map(on => on ? "AUTO" : "OFF"),
    speed: fcuText(s, "speed"), heading: fcuText(s, "heading"), altitude: fcuText(s, "altitude"),
    dome: DOME_POSITIONS[s.dome], annunciator: ANNUNCIATOR_POSITIONS[s.annunciator]
  };
}
