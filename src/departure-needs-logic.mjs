// SPDX-License-Identifier: GPL-2.0-only
// What the departure waits for: each open point with the words for it and the control that settles it, and the lists of them by
// moment. Pure rules. Which stage asks for which list is in departure-logic.mjs, the words are in departure-texts.mjs.
import {cabinReported} from "./cabin-report-logic.mjs";
import {FOOT} from "./air-logic.mjs";
import {apuTooFast} from "./apu-logic.mjs";
import {accessClosed, accessOpenText} from "./access-logic.mjs";
import {doorsClosed} from "./doors-logic.mjs";
import {NEED_TEXT} from "./departure-texts.mjs";
import {busSource, generatorOnline, hasDc, ownPower} from "./electrical-logic.mjs";
import {startStep} from "./engine-help-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {flapsInPlace, flapsWaitFor, slatsInPlace, spoilersWaitFor} from "./flight-controls-logic.mjs";
import {totalFuel} from "./fuel-logic.mjs";
import {crewAtStand} from "./ground-logic.mjs";
import {pumpOff} from "./hydraulic-logic.mjs";
import {inertialLeft} from "./inertial-cycle-logic.mjs";
import {IR_NAV, irAligning, irNavigates} from "./inertial-logic.mjs";
import {DAZZLING, LIGHTS, isLit, isMissing, lightsAt, waitsForFuel} from "./lights-order-logic.mjs";
import {END_HEIGHT, TAKEOFF_FLAPS} from "./takeoff-speeds-logic.mjs";
import {countdown} from "./timing-logic.mjs";
import {countText, noStairs} from "./turnaround-logic.mjs";

export const LEAST_FUEL = 1000;                       // kg, 示意: about three times what the way into the climb burns
const FUEL_TO_LEAVE = 1500;                    // kg, 示意: the way to the runway burns about 140 of it, waiting 10 a minute

// open(s) says whether it is missing; text and control (with its position) say what the user can do about it. All three
// may be functions of the state. Without a control there is only waiting.
/** Those who have come in are waited for; for those still outside the stairs count. */
const boardingText = s => s.ground.services.boarding?.docked ? NEED_TEXT.boarding(countText(s, "boarding")) : noStairs(s) ? NEED_TEXT.boardingStuck : NEED_TEXT.boardingSoon;
const need = (open, text, control, position) => Object.freeze({open, text, control, position});
export const cableAtNose = s => s.externalConnected || Boolean(s.ground.services.power);
const POWER_CONTROL = {battery: "BatteryBtn1", master: "APUMasterBtn", start: "APUStartBtn", apuGenerator: "APUGenBtn", busTie: "BusTieBtn"};
/** Number of the first running engine that gives no power, or 0. */
const generatorOff = s => [0, 1].findIndex(i => engineRunning(s, i) && !generatorOnline(s, i)) + 1;
/** The next thing on the way to own power without an engine, a key of NEED_TEXT.power. */
function powerStep(s) {
  if (s.apuAvailable) return s.apuGenerator ? "busTie" : "apuGenerator";
  if (!hasDc(s)) return "battery";
  return !s.apuMaster ? "master" : s.apuStarting ? "starting" : apuTooFast(s) ? "tooFast" : "start";
}
const powerText = s => generatorOff(s) ? NEED_TEXT.power.generator(generatorOff(s)) : NEED_TEXT.power[powerStep(s)];
const powerControl = s => generatorOff(s) ? "Gen" + generatorOff(s) + "Btn" : POWER_CONTROL[powerStep(s)];
const PUMPS = {green: "GreenEngPump2", yellow: "YellowEngPump", blue: "BlueElecPump"};
/** The blue pump is an electric one: without AC BUS 1 no waiting helps, only this control. */
const busForBlue = (s, waiting) => waiting.includes("blue") && busSource(s, 0) === "" ? generatorOff(s) === 1 ? "Gen1Btn" : "BusTieBtn" : undefined;
/** Something that is stuck without pressure: a pump that is off is the reason the user can do something about. */
const pressureText = (s, waiting, moving, pump, pressure) => !waiting.length ? moving : pumpOff(s, waiting) ? pump : pressure;
const startText = (s, i) => {
  const {id, number} = startStep(s, i), why = NEED_TEXT.start[id](number);
  return id === "starting" && number === i + 1 ? why : NEED_TEXT.engine(i + 1, why);
};
const bothRun = s => engineRunning(s, 0) && engineRunning(s, 1);
export const NEEDS = {
  power: need(s => !ownPower(s), powerText, powerControl),
  external: need(s => s.externalPower, NEED_TEXT.external, "ExtPwrBtn"),
  // All three units have to be aligned before the aircraft moves: movement would start the alignment again.
  irs: [1, 2, 3].flatMap(n => [
    need(s => s.ir[n - 1] !== IR_NAV, NEED_TEXT.irsKnob(n), "IR" + n + "ModeKnb", IR_NAV),
    need(s => s.ir[n - 1] === IR_NAV && !irNavigates(s, n - 1),
      s => irAligning(s, n - 1) ? NEED_TEXT.irsAligning(n, countdown(inertialLeft(s.inertial[n - 1]))) : NEED_TEXT.irsNoPower(n))
  ]),
  // Above the end of the climb, and before the push-back: from then on the target is held.
  altitude: need(s => s.altitude * FOOT <= END_HEIGHT, NEED_TEXT.altitude, "alt-sel"),
  // Everything else leaves when it is asked to; people who are on the stairs are waited for.
  boarding: need(s => Boolean(s.ground.services.boarding), boardingText),
  fuelToLeave: need(s => totalFuel(s) < FUEL_TO_LEAVE, NEED_TEXT.fuelToLeave),
  fuel: need(s => totalFuel(s) < LEAST_FUEL, NEED_TEXT.fuel),
  engines: [1, 0].map(i => need(s => !engineRunning(s, i), s => startText(s, i), s => startStep(s, i).control, s => startStep(s, i).position)),
  cabin: need(s => !cabinReported(s), NEED_TEXT.cabin),
  brake: need(s => !s.parkingBrake, NEED_TEXT.brake, "ParkBrk", 1),
  release: need(s => s.parkingBrake, NEED_TEXT.release, "ParkBrk", 0),
  // The start needs these three: they come after it.
  modeNorm: need(s => bothRun(s) && s.engineMode !== 0, NEED_TEXT.modeNorm, "eng_mode", 1),
  bleed: need(s => bothRun(s) && s.apuBleed, NEED_TEXT.bleed, "APUBleedBtn"),
  apu: need(s => bothRun(s) && s.apuMaster, NEED_TEXT.apu, "APUMasterBtn"),
  flaps: need(s => !TAKEOFF_FLAPS.includes(s.flapLever), NEED_TEXT.flaps, "FlapsLever", 1),
  flapsMoving: need(s => !flapsInPlace(s) || !slatsInPlace(s),
    s => pressureText(s, flapsWaitFor(s), NEED_TEXT.flapsMoving, NEED_TEXT.flapsPump, NEED_TEXT.flapsPressure), s => PUMPS[pumpOff(s, flapsWaitFor(s))]),
  speedBrake: need(s => s.speedBrakeLever !== 0, NEED_TEXT.speedBrake, "SpdBrk", 0),
  spoilers: need(s => s.speedBrakeLever === 0 && s.spoilers.some(degrees => degrees > 0),
    s => pressureText(s, spoilersWaitFor(s), NEED_TEXT.spoilersMoving, NEED_TEXT.spoilersPump, NEED_TEXT.spoilersPressure(busForBlue(s, spoilersWaitFor(s)))),
    s => PUMPS[pumpOff(s, spoilersWaitFor(s))] ?? busForBlue(s, spoilersWaitFor(s))),
  doors: need(s => !doorsClosed(s), NEED_TEXT.doors),
  covers: need(s => !accessClosed(s), s => accessOpenText(s) || NEED_TEXT.covers),
  cable: need(s => cableAtNose(s), NEED_TEXT.cable),
  crew: need(s => crewAtStand(s) !== "", NEED_TEXT.crew),
  clearance: need(s => !s.ground.startClearance, NEED_TEXT.clearance)
};
/** The lights of one moment, see lights-order-logic.mjs. after: seconds of the stage until the tower has answered. */
const lightNeed = (row, after = 0) =>
  need(s => s.departure.seconds >= after && isMissing(row, s) && !waitsForFuel(row, s), NEED_TEXT.lights[row.at + row.id], row.id, row.want);
export const lights = (moment, after) => lightsAt(moment).map(row => lightNeed(row, after));
/** What was switched on earlier and may have been switched off again. Whatever is turned further for the take-off is asked for only there. */
const STILL_ON = LIGHTS.filter(({at, id}) => ["stand", "push", "clear", "taxi"].includes(at) && !lightsAt("takeoff").some(row => row.id === id)).map(row => lightNeed(row));
/** What was tried on the stand and dazzles the crew that comes now. */
const DARK = DAZZLING.map(row => need(s => isLit(row, s), NEED_TEXT.dark[row.id], row.id, row.dark));
const SET_UP = [NEEDS.power, NEEDS.external, ...lights("stand"), ...NEEDS.irs, ...lights("push"), NEEDS.altitude];
export const TO_LEAVE = [...SET_UP, NEEDS.boarding, NEEDS.fuelToLeave, ...DARK];
// Until the tractor pushes, everything can still be put right on the stand. The fuel is asked for once: it burns meanwhile.
export const TO_PUSH = [...SET_UP, NEEDS.cable, NEEDS.crew, NEEDS.doors, NEEDS.covers, NEEDS.clearance];
// The parking brake is confirmed before the tractor is secured to the nose gear: Changi, ground operations safety manual, 6.4.3,
// items 8 and 9. That the tractor does not even set out without it is our own choice, 示意. It stays set until the chocks are away.
export const TO_CONNECT = [NEEDS.brake, ...TO_PUSH];
// In the order of the usual flow after the engine start.
export const AFTER_START = [NEEDS.modeNorm, NEEDS.bleed, NEEDS.apu], TO_TAXI = [NEEDS.brake, ...NEEDS.engines, NEEDS.power, ...AFTER_START, NEEDS.flaps];
export const TO_FLY = [...NEEDS.engines, NEEDS.power, ...NEEDS.irs, NEEDS.fuel, NEEDS.flaps, NEEDS.flapsMoving, NEEDS.speedBrake, NEEDS.spoilers, NEEDS.doors, NEEDS.covers, ...STILL_ON];
/** At the holding point the cabin has to be ready too. */
export const TO_LINE_UP = [...TO_FLY, NEEDS.cabin];
export const now = (s, value) => typeof value === "function" ? value(s) : value;
export const missing = (s, list) => list.filter(item => item.open(s))
  .map(({text, control, position}) => ({text: now(s, text), control: now(s, control), position: now(s, position)}));
