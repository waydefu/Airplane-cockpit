// SPDX-License-Identifier: GPL-2.0-only
// The way from the stand into the climb as one table of stages: what has to be ready, who does what, what is said on the
// radio, how long it takes and what comes next. Pure rules. motion-logic.mjs moves the aircraft, this module only tells it
// how far it may go. The words are in departure-texts.mjs, how fast time may run is in departure-time-logic.mjs.
//
// The user starts the push-back, the engines and does the steps after them; the aircraft then taxies to the runway and
// begins the take-off by itself, unless it is held.
//
// s.departure, see initialDeparture(). The times of the tractor come from tug-logic.mjs, the others are 示意.
import {FOOT} from "./air-logic.mjs";
import {apuTooFast} from "./apu-logic.mjs";
import {accessClosed, accessFoundText, accessOpenText} from "./access-logic.mjs";
import {DOORS, DOOR_IDS, doorsClosed} from "./doors-logic.mjs";
import {ANSWERS, BUTTONS, CLEARED_TEXT, END_TEXT, HELD_TEXT, LOCKED, NEED_TEXT, STAGE_TEXT, STOP_TEXT, afterStartText, lineUpText,
  stopText, stoppedByUserText, stoppedText} from "./departure-texts.mjs";
import {OUR_STAND, RUNWAY} from "./airport-logic.mjs";
import {busSource, generatorOnline, hasDc, ownPower} from "./electrical-logic.mjs";
import {startStep} from "./engine-help-logic.mjs";
import {engineRunning, engineStarting} from "./engine-logic.mjs";
import {advancePower} from "./engine-power-logic.mjs";
import {flapsInPlace, flapsWaitFor, settleSurfaces, slatsInPlace, spoilersWaitFor} from "./flight-controls-logic.mjs";
import {flightModes} from "./flight-data-logic.mjs";
import {totalFuel} from "./fuel-logic.mjs";
import {crewAtStand, requestService} from "./ground-logic.mjs";
import {pumpOff} from "./hydraulic-logic.mjs";
import {inertialLeft} from "./inertial-cycle-logic.mjs";
import {IR_NAV, irAligning, irNavigates} from "./inertial-logic.mjs";
import {DAZZLING, LIGHTS, crewLightsOff, isLit, isMissing, lightsAt, waitsForFuel} from "./lights-order-logic.mjs";
import {arrivedAt, beginTakeoff, driveTo, haltAircraft, inTakeoff, initialMotion, placeOnRunway, steerByHand, stopTakeoff} from "./motion-logic.mjs";
import {HELD_CONTROLS} from "./takeoff-program-logic.mjs";
import {PRESETS, ceiling} from "./sky-logic.mjs";
import {END_HEIGHT, TAKEOFF_FLAPS, aircraftMass, takeoffPlan} from "./takeoff-speeds-logic.mjs";
import {countdown} from "./timing-logic.mjs";
import {CHOCKS_OFF, CHOCK_SECONDS} from "./tug-crew-logic.mjs";
import {tugPlan} from "./tug-logic.mjs";
import {countText, noStairs} from "./turnaround-logic.mjs";

const REPLY_SECONDS = 10;                      // 示意: until the tower has answered and the crew has read back
const COUNTDOWN = 10;                          // decided by the user: from "everything is ready" on the runway to the roll
const CABIN_SECONDS = 10;                      // 示意: the purser reports; the three people of the push-back walk to the nose
const CLEAR_SECONDS = 16;                      // 示意: the captain passes the permission on, the headset person looks round and answers
const RELEASE_SECONDS = 3;                     // 示意: from the released parking brake to the push
const SETTLE_SECONDS = 5;                      // after the push-back, before anybody asks for the parking brake, 示意
const LEAST_FUEL = 1000;                       // kg, 示意: about three times what the way into the climb burns
const FUEL_TO_LEAVE = 1500;                    // kg, 示意: the way to the runway burns about 140 of it, waiting 10 a minute

export const initialDeparture = () => ({
  stage: "parked", seconds: 0,                 // in this stage; at the line-up: since everything is ready
  chocks: true, tug: "away",                   // away, coming, attached, leaving
  stoppedByUser: false,                        // on the way: waits until the user lets it go on
  byHand: false,                               // the user wants to steer on the way to the runway, see taxi-control-logic.mjs
  check: null,                                 // what has been read, see checklist-read-logic.mjs
  held: false,                                 // no take-off by itself, the runway is only reached
  conditions: {...WEATHER.clear}               // for the plan of the take-off, see setWeather()
});

const underClouds = id => {const feet = ceiling(id); return feet === null ? null : Math.round(feet * FOOT);};
/** What the weather of the page, `id`, means for the runway and for how high the demonstration can be seen. ceiling: metres, of the clouds in the picture. 示意 */
export const WEATHER = Object.freeze({
  ...Object.fromEntries(Object.keys(PRESETS).map(id => [id, {id, wet: id === "rain", ceiling: underClouds(id)}])),
  fog: {id: "fog", wet: true, ceiling: 60}
});
/** To be called with every change of the weather. A plan that is being flown does not change any more. */
export function setWeather(departure, id) {
  if (!Object.hasOwn(WEATHER, id)) return false;
  departure.conditions = {...WEATHER[id]};
  return true;
}

// ---- what is needed ----
// open(s) says whether it is missing; text and control (with its position) say what the user can do about it. All three
// may be functions of the state. Without a control there is only waiting.
/** Those who have come in are waited for; for those still outside the stairs count. */
const boardingText = s => s.ground.services.boarding?.docked ? NEED_TEXT.boarding(countText(s, "boarding")) : noStairs(s) ? NEED_TEXT.boardingStuck : NEED_TEXT.boardingSoon;
const need = (open, text, control, position) => Object.freeze({open, text, control, position});
const cableAtNose = s => s.externalConnected || Boolean(s.ground.services.power);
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
const NEEDS = {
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
const lights = (moment, after) => lightsAt(moment).map(row => lightNeed(row, after));
/** The stage, and the second of it, in which the clearance for these lights has come. */
const CLEARED = {clear: ["confirmPush", CLEAR_SECONDS], runway: ["askLineUp", REPLY_SECONDS], takeoff: ["lineUp", 0]};
export function lightsDue(s, moment) {
  if (!CLEARED[moment]) return true;
  const [stage, second] = CLEARED[moment], ahead = indexOf(s.departure.stage) - indexOf(stage);
  return ahead > 0 || ahead === 0 && s.departure.seconds >= second;
}
/** What was switched on earlier and may have been switched off again. Whatever is turned further for the take-off is asked for only there. */
const STILL_ON = LIGHTS.filter(({at, id}) => ["stand", "push", "clear", "taxi"].includes(at) && !lightsAt("takeoff").some(row => row.id === id)).map(row => lightNeed(row));
/** What was tried on the stand and dazzles the crew that comes now. */
const DARK = DAZZLING.map(row => need(s => isLit(row, s), NEED_TEXT.dark[row.id], row.id, row.dark));
const SET_UP = [NEEDS.power, NEEDS.external, ...lights("stand"), ...NEEDS.irs, ...lights("push"), NEEDS.altitude];
const TO_LEAVE = [...SET_UP, NEEDS.boarding, NEEDS.fuelToLeave, ...DARK];
// Until the tractor pushes, everything can still be put right on the stand. The fuel is asked for once: it burns meanwhile.
const TO_PUSH = [...SET_UP, NEEDS.cable, NEEDS.crew, NEEDS.doors, NEEDS.covers, NEEDS.clearance];
// The parking brake is confirmed before the tractor is secured to the nose gear: Changi, ground operations safety manual, 6.4.3,
// items 8 and 9. That the tractor does not even set out without it is our own choice, 示意. It stays set until the chocks are away.
const TO_CONNECT = [NEEDS.brake, ...TO_PUSH];
// In the order of the usual flow after the engine start.
const AFTER_START = [NEEDS.modeNorm, NEEDS.bleed, NEEDS.apu], TO_TAXI = [NEEDS.brake, ...NEEDS.engines, NEEDS.power, ...AFTER_START, NEEDS.flaps];
const TO_FLY = [...NEEDS.engines, NEEDS.power, ...NEEDS.irs, NEEDS.fuel, NEEDS.flaps, NEEDS.flapsMoving, NEEDS.speedBrake, NEEDS.spoilers, NEEDS.doors, NEEDS.covers, ...STILL_ON];
const now = (s, value) => typeof value === "function" ? value(s) : value;
const missing = (s, list) => list.filter(item => item.open(s))
  .map(({text, control, position}) => ({text: now(s, text), control: now(s, control), position: now(s, position)}));

/**
 * {plan, refusal}: what the take-off would set out with now, see takeoffPlan(), or null and why there is none. The displays
 * read it before the roll; from then on it is the plan that is flown.
 */
export function plannedTakeoff(s) {
  if (s.motion.plan) return {plan: s.motion.plan, refusal: ""};
  const open = [NEEDS.flaps, NEEDS.fuel].find(item => item.open(s));
  return open ? {plan: null, refusal: now(s, open.text)} : {plan: takeoffPlan(aircraftMass(s), s.flapLever, s.departure.conditions), refusal: ""};
}

// ---- the stages ----
/** Asks for a clear stand, as often as somebody undoes it: a door or a vehicle ends the clearance, see ground-logic.mjs. */
function askForClearStand(s) {
  const {services, startClearance} = s.ground;
  if (services.power && services.power.phase !== "leaving") requestService(s, "power");
  if (!startClearance && !services.clearance) requestService(s, "clearance");
}
const releaseBrake = s => {s.parkingBrake = false;};

/**
 * One row for each stage. seconds: how long it takes at least, a function where the tractor decides it, see stageSeconds();
 * holdAt(s): the seconds do not pass this second now; goal: how far the aircraft moves in it, see routeGoal();
 * enter(s): what happens at its beginning, may return a sentence that is added; during(s): what is seen to all the time;
 * ready(s): whether the next stage may follow; needs: what it waits for, mostly the business of the user; radio: the exchange
 * that belongs to it; button: the user may start what follows; auto: it follows by itself, but not while the aircraft is held.
 */
export const STAGES = Object.freeze([
  {id: "parked", button: BUTTONS.parked, needs: TO_LEAVE},
  {id: "clearing", during: askForClearStand, needs: TO_CONNECT},
  // The doors are shut and nobody is on the stairs any more: the cabin is ready, and only then the tractor comes.
  {id: "cabinReady", seconds: CABIN_SECONDS, during: askForClearStand, needs: TO_CONNECT},
  {
    id: "coupling", seconds: () => tugPlan(OUR_STAND).seconds.coupling, during: askForClearStand, needs: TO_CONNECT,
    holdAt: s => {const {brakeUntil} = tugPlan(OUR_STAND); return !s.parkingBrake && s.departure.seconds <= brakeUntil ? brakeUntil : Infinity;},
    enter: s => {s.departure.tug = "coming";}
  },
  {
    id: "askPushback", radio: "pushback", seconds: REPLY_SECONDS, during: askForClearStand, needs: TO_CONNECT,
    enter: s => {s.departure.tug = "attached";}
  },
  // Only the answer "all clear" is the moment for the beacon.
  {id: "confirmPush", seconds: CLEAR_SECONDS, during: askForClearStand, needs: [...TO_CONNECT, ...lights("clear", CLEAR_SECONDS)]},
  {
    id: "chocks", seconds: CHOCK_SECONDS, needs: [...TO_CONNECT, ...lights("clear")],
    during: s => {
      askForClearStand(s);
      s.departure.chocks = s.departure.seconds < CHOCKS_OFF;
    }
  },
  {
    id: "brakesOff", seconds: RELEASE_SECONDS, during: askForClearStand, needs: [NEEDS.release, ...TO_PUSH, ...lights("clear")],
    holdAt: s => s.parkingBrake ? 0 : Infinity, enter: s => {s.departure.chocks = false;}
  },
  {id: "pushback", goal: "pushEnd"},
  // The tractor holds the aircraft until its own brake does.
  {id: "pushed", seconds: SETTLE_SECONDS, needs: [NEEDS.brake, ...NEEDS.engines]},
  {id: "uncoupling", seconds: () => tugPlan(OUR_STAND).seconds.uncoupling, needs: [NEEDS.brake], enter: s => {s.departure.tug = "leaving";}},
  {id: "afterStart", needs: TO_TAXI, enter: s => {s.departure.tug = "away";}},
  // The lights come after the answer: by then the headset person has walked away.
  {id: "askTaxi", radio: "taxi", seconds: REPLY_SECONDS, needs: [...TO_TAXI, ...lights("taxi", REPLY_SECONDS)]},
  {id: "taxi", goal: "hold", enter: releaseBrake},
  {id: "holding", needs: TO_FLY},
  {id: "askLineUp", radio: "lineUp", seconds: REPLY_SECONDS, needs: [...TO_FLY, ...lights("runway", REPLY_SECONDS)]},
  {id: "liningUp", goal: "lineUp"},
  {
    id: "askTakeoff", radio: "takeoff", seconds: REPLY_SECONDS, needs: TO_FLY,
    enter: s => {s.departure.byHand = false;}  // from here on the demonstration flies
  },
  // Cleared for the take-off: only now the last lights, and then the seconds in which the user may still say no.
  {
    id: "lineUp", button: BUTTONS.lineUp, seconds: COUNTDOWN, auto: true, needs: [...TO_FLY, ...lights("runway"), ...lights("takeoff")],
    enter: s => {s.departure.byHand = false;}
  },
  {
    id: "takeoff",
    enter: s => {
      releaseBrake(s);
      beginTakeoff(s, plannedTakeoff(s).plan);
    },
    ready: s => s.motion.phase === "ended" || s.motion.phase === "stopped"
  },
  {id: "over"}
].map(Object.freeze));
const indexOf = id => STAGES.findIndex(stage => stage.id === id);
export const stageOf = s => STAGES[indexOf(s.departure.stage)];
/** How long the present stage takes at least; with the tractor that depends on the stand. */
export function stageSeconds(s) {
  const {seconds = 0} = stageOf(s);
  return typeof seconds === "function" ? seconds() : seconds;
}
/** What this stage still waits for: [{text, control, position}]; with a control if the user has to do it. */
export const openNeeds = s => missing(s, stageOf(s).needs || []);
/** What belongs between the start and its checklist. It can be done while the tractor is uncoupled, and does not hold that up. */
export const startLeft = s => missing(s, AFTER_START);
/** "" or why no vehicle, no cable and no open door may come to the aircraft now. Whoever calls one has to ask here first. */
export const standRefusal = s => s.departure.stage === "parked" ? "" : LOCKED.leaving;
/** The tractor holds the aircraft, with the parking brake released: that is how the engines are started in the push-back. */
export const heldByTractor = s => s.departure.tug === "attached";

/** How the demonstration ended, or "" while it goes on. */
export function endText(s) {
  const m = s.motion;
  if (m.phase === "stopped") return stoppedText(Math.round(RUNWAY.length - m.u));
  if (m.phase !== "ended") return "";
  if (!engineRunning(s, 0) && !engineRunning(s, 1)) return END_TEXT.thrust;
  return m.height < m.plan.endAt ? END_TEXT.time : m.plan.endAt < END_HEIGHT ? END_TEXT.cloud : END_TEXT.height;
}
/** What is going on now; on the way, when it has to stand still, why. */
export function stageText(s) {
  const {stage, seconds, held} = s.departure, both = engineRunning(s, 0) && engineRunning(s, 1), stopped = stopReason(s);
  if (stopped) return stopped;
  if (stage === "pushback" && both) return STAGE_TEXT.pushbackRunning;
  if (stage === "pushed" && s.parkingBrake)
    return both ? STAGE_TEXT.pushedReady : engineStarting(s, 0) || engineStarting(s, 1) ? STAGE_TEXT.pushedWaiting : STAGE_TEXT.pushedStart;
  if (stage === "brakesOff" && !s.parkingBrake) return STAGE_TEXT.brakesReleased;
  if (stage === "afterStart") return afterStartText(openNeeds(s).length);
  if (stage === "lineUp") return openNeeds(s).length ? CLEARED_TEXT.lineUp : held ? HELD_TEXT : lineUpText(Math.ceil(COUNTDOWN - seconds));
  if (CLEARED_TEXT[stage] && seconds >= stageSeconds(s)) return CLEARED_TEXT[stage];
  return stage === "over" && endText(s) || STAGE_TEXT[stage];
}

function enter(s, id) {
  const stage = STAGES[indexOf(id)];
  Object.assign(s.departure, {stage: id, seconds: 0});
  if (stage.auto && s.departure.stoppedByUser) Object.assign(s.departure, {held: true, stoppedByUser: false}); // who has pressed stop wants no take-off by itself
  if (s.departure.byHand && s.motion.groundSpeed === 0) steerByHand(s); // nothing sets out by itself then
  const added = stage.enter?.(s) || "";
  if (stage.goal) driveTo(s, stage.goal);
  stage.during?.(s);
  haltAircraft(s, stopReason(s) !== "");
  return stageText(s) + added;
}
const following = stage => STAGES[indexOf(stage.id) + 1].id;

/** Lets time pass in the steps of the systems. Returns the sentence that belongs to a new stage or to a take-off that is held, or "". */
export function advanceDeparture(s, seconds) {
  const d = s.departure, stage = stageOf(s);
  if (stage.button && !stage.auto || stage.id === "over") return "";
  stage.during?.(s);
  haltAircraft(s, stopReason(s) !== "");
  // Whoever sets the parking brake on the runway does not want to go yet: only a press leads on from there.
  if (stage.auto && s.parkingBrake && !d.held) return holdTakeoff(s);
  const waits = () => (stage.needs || []).some(item => item.open(s));
  // Nobody is surprised by a take-off: the seconds before it count only while everything is ready.
  if (stage.auto && (d.held || waits())) d.seconds = 0;
  else d.seconds = Math.min(d.seconds + seconds, stage.holdAt?.(s) ?? Infinity);
  if (waits() || d.held && stage.auto || d.seconds < stageSeconds(s)) return "";
  if (stage.goal && !arrivedAt(s, stage.goal) || stage.ready && !stage.ready(s)) return "";
  return enter(s, following(stage));
}

// ---- the buttons: each returns the sentence shown to the user ----
function press(s, id) {
  const stage = stageOf(s);
  if (stage.id !== id) return stageText(s);
  const open = openNeeds(s);
  return open.length ? ANSWERS.notYet(stage.button, open[0].text) : enter(s, following(stage));
}
export const startDeparture = s => press(s, "parked");
/** Not necessary, it begins by itself, but nobody has to wait; a held one waits for this. */
export const startTakeoff = s => press(s, "lineUp");
/** Stays on the runway until startTakeoff(). */
export function holdTakeoff(s) {
  if (s.departure.stage !== "lineUp") return stageText(s);
  s.departure.held = true;
  return ANSWERS.held;
}
const pushing = s => s.departure.stage === "pushback";
/** In a stage in which the aircraft moves along its route. */
export const underWay = s => Boolean(stageOf(s).goal);
function stopOrGo(s, stop) {
  if (!underWay(s)) return ANSWERS.notMoving;
  s.departure.stoppedByUser = stop;
  haltAircraft(s, stopReason(s) !== "");
  return stop ? pushing(s) ? ANSWERS.haltPush : ANSWERS.haltTaxi : stopReason(s) || (pushing(s) ? ANSWERS.goOnPush : ANSWERS.goOnTaxi);
}
/** Stops the push-back or the taxiing smoothly, and lets it go on. */
export const haltTaxi = s => stopOrGo(s, true);
export const resumeTaxi = s => stopOrGo(s, false);
export const rejectTakeoff = s => stopTakeoff(s) ? ANSWERS.reject : ANSWERS.noReject;

/** After a jump: engines at idle, surfaces where their levers want them, parking brake set. */
function settleAircraft(s) {
  for (const i of [0, 1]) advancePower(s, i, 0, 60);
  settleSurfaces(s);
  s.parkingBrake = true;
}
/** Back to the stand at once, from anywhere. The switches in the cockpit stay as they are, except the parking brake and the lights that dazzle the crew: the answer names them. */
export function returnToStand(s) {
  settleAircraft(s);
  const off = crewLightsOff(s);
  s.motion = initialMotion();
  s.load.aboard.fuel = 0; // what the truck brought before has been flown with: the same amount may come again
  s.departure = {...initialDeparture(), conditions: s.departure.conditions};
  return ANSWERS.toStand + (off && "。" + off);
}
/** Stands on the runway, ready for a take-off that waits for the user. */
export function waitOnRunway(s, flaps) {
  s.flapLever = flaps;
  s.speedBrakeLever = 0;
  settleAircraft(s);
  placeOnRunway(s);
  Object.assign(s.departure, {held: true, stoppedByUser: false, tug: "away", chocks: false});
  return enter(s, "lineUp");
}
/** Back to the beginning of the runway. */
export const takeoffAgain = s => s.departure.stage === "over" ? waitOnRunway(s, s.motion.plan.flaps) : stageText(s);

/** "" or why the aircraft has to stand still, although it may go on. It goes on by itself when that is over. */
export function stopReason(s) {
  if (!underWay(s)) return "";
  const door = DOOR_IDS.find(id => s.doors[id] > 0), cover = accessFoundText(s), crew = crewAtStand(s), byTractor = pushing(s);
  const lost = byTractor ? undefined : [0, 1].find(i => !engineRunning(s, i));
  const why = door ? STOP_TEXT.door(DOORS[door].name) : cover ? cover : cableAtNose(s) ? STOP_TEXT.cable : crew ? STOP_TEXT.crew(crew)
    : lost !== undefined ? STOP_TEXT.engine(lost + 1) : s.parkingBrake ? STOP_TEXT.brake : "";
  return why ? stopText(why, byTractor) : s.departure.stoppedByUser ? stoppedByUserText(byTractor, s.motion.groundSpeed > 0) : "";
}
/** On its way nothing but the parking brake holds it: only the user can let it go on. */
export const heldByBrake = s => s.parkingBrake && stopReason(s) === stopText(STOP_TEXT.brake, pushing(s));

// ---- what the user may move ----
const LIGHT_KNOBS = ["DomeLtSwtch", "AnnunciatorLtSwtch", "OHPMarkLtKnb", "integ_lt", "flood_lt_main", "flood_lt_ped"];
/** Cockpit light and display pages: nothing outside or in the systems follows from them. */
const alwaysFree = id => LIGHT_KNOBS.includes(id) || id.startsWith("ecam_");
const LEAVING_FROM = indexOf("pushback"), modes = {};
/** The tractor comes or is on the nose wheel: the parking brake that is set stays set until the headset person reports that the chocks are away, and not only until they are. */
const brakeHeld = ({parkingBrake, departure: {chocks, stage, tug}}) => !parkingBrake || !["coming", "attached"].includes(tug) ? "" : chocks ? LOCKED.chocks : stage === "chocks" ? LOCKED.walking : "";
/** "" or why the user cannot move this control now. The interface asks here before it lets anybody move one. */
export function heldText(s, id) {
  const {phase} = s.motion;
  if (phase === "ended") return alwaysFree(id) ? "" : LOCKED.ended;
  if (inTakeoff(s) && phase !== "stopped" && HELD_CONTROLS.includes(id)) return LOCKED.flying;
  if (id === "ParkBrk") return brakeHeld(s);
  if (id === "ap1") return flightModes(s, modes).ap ? LOCKED.autopilot : "";
  return id === "alt-sel" && indexOf(s.departure.stage) >= LEAVING_FROM ? LOCKED.altitude : "";
}
