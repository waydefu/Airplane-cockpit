// SPDX-License-Identifier: GPL-2.0-only
// The way from the stand into the climb as one table of stages: what has to be ready, who does what, what is said on the
// radio, how long it takes and what comes next. Pure rules. motion-logic.mjs moves the aircraft, this module only tells it
// how far it may go. The words are in departure-texts.mjs, how fast time may run is in departure-time-logic.mjs.
//
// The user starts the push-back, the engines and does the steps after them; the aircraft then taxies to the runway and
// begins the take-off by itself, unless it is held.
//
// s.departure, see initialDeparture(). The times of the tractor come from tug-logic.mjs, the others are 示意.
import {DOORS, DOOR_IDS, doorsClosed} from "./doors-logic.mjs";
import {ANSWERS, BUTTONS, CREW, END_TEXT, HELD_TEXT, LOCKED, NEED_TEXT, STAGE_TEXT, STOP_TEXT, afterStartText, lineUpText,
  stopText, stoppedByUserText, stoppedText} from "./departure-texts.mjs";
import {OUR_STAND, RUNWAY} from "./airport-logic.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {advancePower} from "./engine-power-logic.mjs";
import {LANDING_POSITIONS, NOSE_POSITIONS, STROBE_POSITIONS, selectLanding, selectNose, selectStrobe} from "./exterior-lights-logic.mjs";
import {flapsInPlace, settleSurfaces, slatsInPlace} from "./flight-controls-logic.mjs";
import {flightModes} from "./flight-data-logic.mjs";
import {totalFuel} from "./fuel-logic.mjs";
import {crewAtStand, requestService} from "./ground-logic.mjs";
import {inertialPhase, inertialProgress} from "./inertial-cycle-logic.mjs";
import {IR_NAV, irNavigates} from "./inertial-logic.mjs";
import {arrivedAt, beginTakeoff, driveTo, haltAircraft, inTakeoff, initialMotion, placeOnRunway, stopTakeoff} from "./motion-logic.mjs";
import {HELD_CONTROLS} from "./takeoff-program-logic.mjs";
import {END_HEIGHT, TAKEOFF_FLAPS, aircraftMass, takeoffPlan} from "./takeoff-speeds-logic.mjs";
import {tugPlan} from "./tug-logic.mjs";

const REPLY_SECONDS = 10;                      // 示意: until the tower has answered and the crew has read back
const SETTLE_SECONDS = 5;                      // after the push-back, before anybody asks for the parking brake, 示意
const LEAST_FUEL = 1000;                       // kg, 示意: about three times what the way into the climb burns

export const initialDeparture = () => ({
  stage: "parked", seconds: 0,                 // in this stage; at the line-up: since everything is ready
  chocks: true, tug: "away",                   // away, coming, attached, leaving
  stoppedByUser: false,                        // on the way: waits until the user lets it go on
  held: false,                                 // on the runway: no take-off by itself
  conditions: {...WEATHER.clear}               // for the plan of the take-off, see setWeather()
});

/** What the weather of the page means for the runway and for how high the demonstration can be seen. ceiling: metres. 示意 */
export const WEATHER = Object.freeze({
  clear: {wet: false, ceiling: null}, cloudy: {wet: false, ceiling: null}, rain: {wet: true, ceiling: 450}, fog: {wet: true, ceiling: 60}
});
/** To be called with every change of the weather. A plan that is being flown does not change any more. */
export function setWeather(departure, id) {
  if (!Object.hasOwn(WEATHER, id)) return false;
  departure.conditions = {...WEATHER[id]};
  return true;
}

// ---- what is needed ----
// open(s) says whether it is missing; text, which may be a function of the state, and control (with its position) say what the
// user can do about it. Without a control there is only waiting.
const need = (open, text, control, position) => Object.freeze({open, text, control, position});
const cableAtNose = s => s.externalConnected || Boolean(s.ground.services.power);
/** Aligned. The page has no units yet that take their time: without them the selector alone decides. */
const aligned = (s, i) => s.inertial ? inertialPhase(s.inertial[i]) === "nav" : irNavigates(s, i);
const alignmentLeft = (s, i) => {
  const left = Math.ceil((s.inertial && inertialProgress(s.inertial[i])?.remaining || 0) - 1e-6);
  return Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
};
const NEEDS = {
  power: need(s => !hasAc(s) || s.externalPower && !s.apuAvailable && !engineRunning(s, 0) && !engineRunning(s, 1), NEED_TEXT.power, "APUMasterBtn"),
  external: need(s => s.externalPower, NEED_TEXT.external, "ExtPwrBtn"),
  // All three units have to be aligned before the aircraft moves: movement would start the alignment again.
  irs: [1, 2, 3].flatMap(n => [
    need(s => s.ir[n - 1] !== IR_NAV, NEED_TEXT.irsKnob(n), "IR" + n + "ModeKnb", IR_NAV),
    need(s => s.ir[n - 1] === IR_NAV && !aligned(s, n - 1), s => NEED_TEXT.irsAligning(n, alignmentLeft(s, n - 1)))
  ]),
  beacon: need(s => !s.beacon, NEED_TEXT.beacon, "BeaconLtSwtch", 1),
  fuel: need(s => totalFuel(s) < LEAST_FUEL, NEED_TEXT.fuel),
  engines: [1, 0].map(i => need(s => !engineRunning(s, i), NEED_TEXT.engine(i + 1), i ? "Rcutoff" : "Lcutoff")),
  brake: need(s => !s.parkingBrake, NEED_TEXT.brake, "ParkBrk", 1),
  // Once the tractor connects, the user may release it: the chocks are in place, and the push-back is next.
  brakeToConnect: need(s => !s.parkingBrake && s.departure.seconds <= tugPlan(OUR_STAND).brakeUntil, NEED_TEXT.brake, "ParkBrk", 1),
  modeNorm: need(s => s.engineMode !== 0, NEED_TEXT.modeNorm, "eng_mode", 1),
  bleed: need(s => s.apuBleed, NEED_TEXT.bleed, "APUBleedBtn"),
  apu: need(s => s.apuMaster, NEED_TEXT.apu, "APUMasterBtn"),
  flaps: need(s => !TAKEOFF_FLAPS.includes(s.flapLever), NEED_TEXT.flaps, "FlapsLever", 1),
  flapsMoving: need(s => !flapsInPlace(s) || !slatsInPlace(s), NEED_TEXT.flapsMoving),
  noseLight: need(s => s.exteriorLights.nose === 0, NEED_TEXT.noseLight, "NoseLtSwtch", NOSE_POSITIONS.indexOf("TAXI")),
  speedBrake: need(s => s.speedBrakeLever !== 0 || s.spoilers.some(degrees => degrees > 0), NEED_TEXT.speedBrake, "SpdBrk", 0),
  doors: need(s => !doorsClosed(s), NEED_TEXT.doors),
  cable: need(s => cableAtNose(s), NEED_TEXT.cable),
  crew: need(s => crewAtStand(s) !== "", NEED_TEXT.crew),
  clearance: need(s => !s.ground.startClearance, NEED_TEXT.clearance)
};
const TO_LEAVE = [NEEDS.power, NEEDS.external, ...NEEDS.irs, NEEDS.fuel, NEEDS.beacon];
const CLEAR_STAND = [NEEDS.power, NEEDS.external, NEEDS.cable, NEEDS.crew, NEEDS.doors, NEEDS.clearance];
// The parking brake is confirmed before the tractor is secured to the nose gear: Changi, ground operations safety manual, 6.4.3,
// items 8 and 9. That the tractor does not even set out without it is our own choice, 示意.
const TO_CALL_TUG = [NEEDS.brake, ...CLEAR_STAND], TO_CONNECT = [NEEDS.brakeToConnect, ...CLEAR_STAND];
// In the order of the usual flow after the engine start.
const TO_TAXI = [NEEDS.brake, ...NEEDS.engines, NEEDS.modeNorm, NEEDS.bleed, NEEDS.apu, NEEDS.flaps, NEEDS.noseLight];
const TO_FLY = [...NEEDS.engines, ...NEEDS.irs, NEEDS.fuel, NEEDS.flaps, NEEDS.flapsMoving, NEEDS.speedBrake, NEEDS.doors, NEEDS.beacon];
const textOf = (s, {text}) => typeof text === "function" ? text(s) : text;
const missing = (s, list) => list.filter(item => item.open(s)).map(item => ({text: textOf(s, item), control: item.control, position: item.position}));

/**
 * {plan, refusal}: what the take-off would set out with now, see takeoffPlan(), or null and why there is none. The displays
 * read it before the roll; from then on it is the plan that is flown.
 */
export function plannedTakeoff(s) {
  if (s.motion.plan) return {plan: s.motion.plan, refusal: ""};
  const open = [NEEDS.flaps, NEEDS.fuel].find(item => item.open(s));
  return open ? {plan: null, refusal: open.text} : {plan: takeoffPlan(aircraftMass(s), s.flapLever, s.departure.conditions), refusal: ""};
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
  {id: "clearing", during: askForClearStand, needs: TO_CALL_TUG},
  {id: "askPushback", radio: "pushback", seconds: REPLY_SECONDS, during: askForClearStand, needs: TO_CALL_TUG},
  {
    id: "coupling", seconds: () => tugPlan(OUR_STAND).seconds.coupling, during: askForClearStand, needs: TO_CONNECT,
    holdAt: s => NEEDS.brakeToConnect.open(s) ? tugPlan(OUR_STAND).brakeUntil : Infinity,
    crew: CREW.coupling, enter: s => {s.departure.tug = "coming";}
  },
  {
    id: "pushback", goal: "pushEnd",
    enter: s => {
      Object.assign(s.departure, {tug: "attached", chocks: false});
      releaseBrake(s);
    }
  },
  // The tractor holds the aircraft until its own brake does.
  {id: "pushed", seconds: SETTLE_SECONDS, needs: [NEEDS.brake, ...NEEDS.engines], crew: CREW.pushed},
  {
    id: "uncoupling", seconds: () => tugPlan(OUR_STAND).seconds.uncoupling, needs: [NEEDS.brake],
    crew: CREW.uncoupling, enter: s => {s.departure.tug = "leaving";}
  },
  {id: "afterStart", needs: TO_TAXI, enter: s => {s.departure.tug = "away";}},
  {id: "askTaxi", radio: "taxi", seconds: REPLY_SECONDS, needs: TO_TAXI},
  {id: "taxi", goal: "hold", enter: releaseBrake},
  {id: "holding", needs: TO_FLY},
  {id: "askLineUp", radio: "lineUp", seconds: REPLY_SECONDS, needs: TO_FLY},
  {
    id: "liningUp", goal: "lineUp",
    enter: s => {
      selectStrobe(s, STROBE_POSITIONS.indexOf("ON"));
      return ANSWERS.lineUpLights;
    }
  },
  {
    id: "lineUp", button: BUTTONS.lineUp, radio: "takeoff", seconds: REPLY_SECONDS, auto: true, needs: TO_FLY,
    enter: s => {
      for (const side of [0, 1]) selectLanding(s, side, LANDING_POSITIONS.indexOf("ON"));
      selectNose(s, NOSE_POSITIONS.indexOf("T.O"));
      return ANSWERS.takeoffLights;
    }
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
/** What is going on now. */
export function stageText(s) {
  const {stage, seconds, held} = s.departure, both = engineRunning(s, 0) && engineRunning(s, 1);
  if (stage === "pushback" && both) return STAGE_TEXT.pushbackRunning;
  if (stage === "pushed" && s.parkingBrake) return STAGE_TEXT.pushedWaiting;
  if (stage === "afterStart") return afterStartText(openNeeds(s).length);
  if (stage === "lineUp") return held ? HELD_TEXT : openNeeds(s).length ? STAGE_TEXT.lineUp : lineUpText(Math.ceil(REPLY_SECONDS - seconds));
  return stage === "over" && endText(s) || STAGE_TEXT[stage];
}

function enter(s, id) {
  const stage = STAGES[indexOf(id)];
  Object.assign(s.departure, {stage: id, seconds: 0});
  const added = stage.enter?.(s) || "";
  if (stage.goal) driveTo(s, stage.goal);
  stage.during?.(s);
  haltAircraft(s, stopReason(s) !== "");
  return stageText(s) + added;
}
const following = stage => STAGES[indexOf(stage.id) + 1].id;

/** Lets time pass in the steps of the systems. Returns the sentence that belongs to a new stage, or "". */
export function advanceDeparture(s, seconds) {
  const d = s.departure, stage = stageOf(s);
  if (stage.button && !stage.auto || stage.id === "over") return "";
  stage.during?.(s);
  haltAircraft(s, stopReason(s) !== "");
  const open = (stage.needs || []).some(item => item.open(s));
  // Nobody is surprised by a take-off: the seconds before it count only while everything is ready.
  if (stage.auto && (open || d.held)) d.seconds = 0;
  else d.seconds = Math.min(d.seconds + seconds, stage.holdAt?.(s) ?? Infinity);
  if (open || d.held && stage.auto || d.seconds < stageSeconds(s)) return "";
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
/** Back to the stand at once, from anywhere. The switches in the cockpit stay as they are, except the parking brake. */
export function returnToStand(s) {
  settleAircraft(s);
  s.motion = initialMotion();
  s.departure = {...initialDeparture(), conditions: s.departure.conditions};
  return ANSWERS.toStand;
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
  const door = DOOR_IDS.find(id => s.doors[id] > 0), crew = crewAtStand(s), byTractor = pushing(s);
  const lost = byTractor ? undefined : [0, 1].find(i => !engineRunning(s, i));
  const why = door ? STOP_TEXT.door(DOORS[door].name) : cableAtNose(s) ? STOP_TEXT.cable : crew ? STOP_TEXT.crew(crew)
    : lost !== undefined ? STOP_TEXT.engine(lost + 1) : s.parkingBrake ? STOP_TEXT.brake : "";
  return why ? stopText(why, byTractor) : s.departure.stoppedByUser ? stoppedByUserText(byTractor) : "";
}

// ---- what the user may move ----
const LIGHT_KNOBS = ["DomeLtSwtch", "AnnunciatorLtSwtch", "OHPMarkLtKnb", "integ_lt", "flood_lt_main", "flood_lt_ped"];
/** Cockpit light and display pages: nothing outside or in the systems follows from them. */
const alwaysFree = id => LIGHT_KNOBS.includes(id) || id.startsWith("ecam_");
const LEAVING_FROM = indexOf("pushback"), modes = {};
/** "" or why the user cannot move this control now. The interface asks here before it lets anybody move one. */
export function heldText(s, id) {
  const {phase} = s.motion;
  if (phase === "ended") return alwaysFree(id) ? "" : LOCKED.ended;
  if (inTakeoff(s) && phase !== "stopped" && HELD_CONTROLS.includes(id)) return LOCKED.flying;
  if (id === "ap1") return flightModes(s, modes).ap ? LOCKED.autopilot : "";
  return id === "alt-sel" && indexOf(s.departure.stage) >= LEAVING_FROM ? LOCKED.altitude : "";
}
