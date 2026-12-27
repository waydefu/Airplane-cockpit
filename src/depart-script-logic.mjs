// SPDX-License-Identifier: GPL-2.0-only
// For the developer switch ?depart: an aircraft that is ready to leave, somebody who does what the departure asks for, and the
// places on the way where it can be put. Pure rules. An aircraft is never put anywhere by hand: it gets there by flying the
// departure from the stand, only without pictures, so that every place has the speeds, engines and lights that belong to it.
import {FOOT, KNOT, REPORTED, airAt, indicated} from "./air-logic.mjs";
import {writeAirframe} from "./airframe-logic.mjs";
import {SYSTEM_STEP, newClock, skip} from "./clock-logic.mjs";
import {PUMP_BUTTONS} from "./controls-fuel.mjs";
import {advanceDeparture, endText, openNeeds, stageText, startDeparture} from "./departure-logic.mjs";
import {engineRunning, engineStarting} from "./engine-logic.mjs";
import {startAllowed} from "./start-talk-logic.mjs";
import {IR_NAV, irNavigates} from "./inertial-logic.mjs";
import {lightsAt} from "./lights-order-logic.mjs";
import {boardAll} from "./load-logic.mjs";
import {advanceMotion} from "./motion-logic.mjs";
import {phaseSeconds} from "./ground-time-logic.mjs";
import {serviceById} from "./ground-services.mjs";
import {adjustFcu, advance, initialState, operate, requestService, selectPosition} from "./sim.mjs";
import {boardingAfter, toCall} from "./turnaround-logic.mjs";

const PAUSE = 4;                      // s between two actions of the scripted user
const ACTS_IN = ["confirmPush", "chocks", "brakesOff", "pushback", "pushed", "uncoupling", "afterStart", "askTaxi", "holding", "askLineUp", "lineUp"];
const LONGEST = 1500;                 // s: the whole way takes less than 1000

/** One step of the systems as the page will do it. Returns what the user is told. */
export function systemStep(s, seconds, user) {
  const told = advance(s, seconds) ? s.last : "", stage = advanceDeparture(s, seconds);
  user?.(s, seconds);
  return stage || told;
}
/** Lets time pass without pictures until done(s). False if that was not reached. */
export function pass(s, done, {user = null, most = LONGEST} = {}) {
  const clock = newClock(), steps = {motion: seconds => {advanceMotion(s, seconds);}, system: seconds => {systemStep(s, seconds, user);}};
  // In steps of the movement, so that a height or a speed is met closely.
  for (let t = 0; t < most; t += 1 / 50) {
    if (done(s)) return true;
    skip(clock, 1 / 50, steps);
  }
  return false;
}

/** Follows what is asked for: the engines in the push-back, then every open point that names a control. */
export function createFollower() {
  let rest = PAUSE;
  const act = (s, id, position) => {
    rest = PAUSE;
    if (position === undefined) operate(s, id); else selectPosition(s, id, position);
  };
  return (s, seconds) => {
    const {stage} = s.departure, open = [1, 0].find(i => !engineRunning(s, i));
    if ((rest -= seconds) > 0 || !ACTS_IN.includes(stage)) return;
    if (["pushback", "pushed"].includes(stage) && open !== undefined) {
      if (s.engineMode !== 1) act(s, "eng_mode", 2);
      else if (!engineStarting(s, open) && startAllowed(s)) act(s, open ? "Rcutoff" : "Lcutoff");
      else if (stage === "pushed" && !s.parkingBrake) act(s, "ParkBrk", 1);
      return;
    }
    const need = openNeeds(s).find(({control}) => control);
    if (need) act(s, need.control, need.position);
  };
}

/** On the stand, everybody on board: power and air from the APU, inertial systems aligned, pumps on, altitude set. Nothing has moved. */
export function readyAircraft() {
  const s = boardAll(initialState()), press = (...ids) => ids.forEach(id => operate(s, id));
  const wait = (done, most = 400) => {
    for (let t = 0; !done(s) && t < most; t += SYSTEM_STEP) advance(s, SYSTEM_STEP);
    if (!done(s)) throw Error("the aircraft did not get ready");
  };
  press("BatteryBtn1", "BatteryBtn2", "ExtPwrBtn", "APUMasterBtn", "APUStartBtn");
  for (const id of ["IR1ModeKnb", "IR2ModeKnb", "IR3ModeKnb"]) selectPosition(s, id, IR_NAV);
  wait(() => s.apuAvailable);
  press("APUBleedBtn", ...PUMP_BUTTONS, "fd1", "fd2");
  for (const {id, want} of [...lightsAt("stand"), ...lightsAt("push")]) selectPosition(s, id, want);
  wait(() => [0, 1, 2].every(i => irNavigates(s, i)));
  press("ExtPwrBtn");
  adjustFcu(s, "altitude", 5000 - s.altitude);
  return s;
}

/** On the stand on ground power, called in the usual order, first the fuel and then the passengers: they have been coming for so many seconds. */
export function boardingAircraft(seconds) {
  const s = initialState(), service = serviceById("boarding");
  for (const id of ["BatteryBtn1", "BatteryBtn2", "ExtPwrBtn"]) operate(s, id);
  const been = stay => stay?.phase === "active" ? stay.progress * phaseSeconds(service, stay) : stay ? 0 : Infinity;
  // Nobody has come before he is called: an absent visit counts as over only then.
  let called = false;
  for (let t = 0; t < LONGEST && !(called && been(s.ground.services.boarding) >= seconds); t += SYSTEM_STEP) {
    if (!called && !boardingAfter(s)) {
      requestService(s, toCall(s)[0]);
      called = !toCall(s).length;
    } else advance(s, SYSTEM_STEP);
  }
  return s;
}

const way = metres => s => s.motion.way >= metres;
const stage = id => s => s.departure.stage === id;
const height = feet => s => s.motion.height >= feet * FOOT;
/** [{id, label, reached(s)}] in the order of the way. */
export const PLACES = Object.freeze([
  {id: "stand", label: "88 號機坪", reached: () => true},
  {id: "push60", label: "後推 60 公尺", reached: way(60)},
  {id: "push95", label: "後推 95 公尺", reached: way(95)},
  {id: "turn", label: "滑行轉彎", reached: way(345)},
  {id: "taxi", label: "滑行道 W", reached: way(800)},
  {id: "hold", label: "等待點", reached: stage("askLineUp")},
  {id: "lineUp", label: "進入跑道", reached: s => stage("lineUp")(s) && !openNeeds(s).length},
  {id: "roll100", label: "100 節", reached: s => s.motion.phase === "roll" && indicated(s.motion.airspeed, airAt(REPORTED, s.motion.height)) >= 100 * KNOT},
  {id: "rotate", label: "抬輪", reached: s => s.motion.pitch > .14},
  {id: "ft500", label: "500 呎", reached: height(500)},
  {id: "ft2000", label: "2,000 呎", reached: height(2000)}
].map(Object.freeze));

/**
 * The aircraft at one of the places, `metres` along the route to the runway, or at a second of a stage: "coupling:40". It has its speed there, and goes on with the
 * same user. "boarding:90": still on the stand, 90 seconds after the first passengers have left the bus. Null for an unknown place, and for one
 * that this flight does not get to, for example above the clouds: then missed(s) is given the aircraft as it ended. See missedText().
 */
export function aircraftAt(id, {ready = readyAircraft(), user = createFollower(), prepare = () => {}, missed = () => {}} = {}) {
  const metres = Number(id), [, name, second] = /^(\w+):(\d+)$/.exec(id) || [];
  const place = PLACES.find(p => p.id === id) || name && {reached: s => s.departure.stage === name && s.departure.seconds >= Number(second)} ||
    (id !== "" && metres >= 0 && {reached: way(metres)});
  if (name === "boarding") {
    const s = boardingAircraft(Number(second));
    prepare(s);
    return s;
  }
  if (!place) return null;
  prepare(ready);
  if (place.reached(ready) || metres === 0) return ready;
  startDeparture(ready);
  if (!pass(ready, place.reached, {user})) {
    missed(ready);
    return null;
  }
  writeAirframe(ready.airframe, ready, Infinity); // as with the first picture, so that whoever asks before it, or without any, gets the same
  return ready;
}
/** Why aircraftAt() has given nothing. s: what missed() was given, or null. */
export function missedText(id, s) {
  if (!s) return "沒有「" + id + "」這個位置";
  return "到不了「" + (PLACES.find(place => place.id === id)?.label || id) + "」：" + (endText(s) || stageText(s));
}
