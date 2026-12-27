// SPDX-License-Identifier: GPL-2.0-only
// Makes the aircraft for a flight that does not begin cold. Pure rules. Nothing is set by hand: somebody who does what the guide
// and then the bar of the departure ask for plays from the cold aircraft on, only without pictures. So every system, the
// crews, the fuel and what has been read are as if the user had done it, and a step that is new in the guide or in the
// departure is taken in by itself. It is worked out in small pieces, because a phone has to stay awake meanwhile.
import {BEGINNINGS, COLD} from "./begin-list-logic.mjs";
import {writeAirframe} from "./airframe-logic.mjs";
import {seated} from "./cabin-door-logic.mjs";
import {answerCheck, checkNow} from "./checklist-read-logic.mjs";
import {MOTION_STEP, SYSTEM_STEP, newClock, skip} from "./clock-logic.mjs";
import {controlById} from "./controls.mjs";
import {advanceDeparture, heldText, openNeeds, setWeather, stageText, startDeparture, startLeft, underWay} from "./departure-logic.mjs";
import {positionsOf} from "./grip-logic.mjs";
import {nextStep} from "./guide.mjs";
import {advanceMotion, arrivedAt, onStand} from "./motion-logic.mjs";
import {advance, initialState, operate, requestService, selectPosition, turnControl} from "./sim.mjs";
import {startedEarly} from "./start-talk-logic.mjs";
import {atWork, toCall} from "./turnaround-logic.mjs";

const PAUSE = 4;               // s between two actions, 示意
const KNOB_STEPS = 4;          // at a knob without fixed positions: 1,000 to 5,000 ft, the example of the guide
const LONGEST = 3 * 3600;      // s of the flight: then something is asked for that nobody can do
const DIRECTORS = ["fd1", "fd2"]; // the guide does not ask for them, but whoever prepares a cockpit switches them on

/** The guide has nothing left to ask for, and neither has the departure before the push-back. */
const mayPush = s => onStand(s) && !nextStep(s) && !openNeeds(s).length;
/** When each beginning is reached. They follow each other on one way. */
const REACHED = {
  boarded: s => seated(s) && !toCall(s).length && !atWork(s).length,
  push: mayPush,
  runway: s => arrivedAt(s, "lineUp") && !underWay(s)
};

/** Moves one control as the page would let the user. */
function press(s, id, position) {
  if (heldText(s, id)) return;
  const control = controlById(id);
  if (position !== undefined) selectPosition(s, id, position);
  else if (control.grip && !positionsOf(control)?.positions) turnControl(s, id, KNOB_STEPS);
  else operate(s, id);
}
/** On the stand: the present step of the guide, and the push-back once there is none. */
function onTheStand(s) {
  const off = DIRECTORS.find((id, i) => !s.fd[i]), step = nextStep(s);
  if (step && !step.waiting) {
    if (step.service) requestService(s, step.service); else press(s, step.id, step.position);
  } else if (off && s.batteries.every(Boolean)) press(s, off);
  else if (mayPush(s)) startDeparture(s);
}
/** The headset person has not answered yet for the engine of this control. */
const tooEarly = (s, id) => {
  const engine = ["Lcutoff", "Rcutoff"].indexOf(id);
  return engine >= 0 && startedEarly(s, engine) !== "";
};
/** On the way: the list that is read, if it is right so, and what is still missing. */
function onTheWay(s) {
  const now = checkNow(s), item = now?.list.items[now.at];
  if (item?.done(s)) { answerCheck(s); return; }
  const missing = [...openNeeds(s), ...startLeft(s)].find(({control}) => control && !tooEarly(s, control));
  if (missing) press(s, missing.control, missing.position);
}
/** Somebody who does one thing every few seconds. */
function createPlayer() {
  let rest = PAUSE;
  return (s, seconds) => {
    if ((rest -= seconds) > 0) return;
    rest = PAUSE;
    if (s.departure.stage === "parked") onTheStand(s); else onTheWay(s);
  };
}

/**
 * The way to one beginning. weather: the setting of the page, which counts for the runway.
 * run(goesOn): works until it is there, as long as goesOn() says so; true once it is. state: the aircraft, only then of use.
 */
export function createBeginning(id, {weather = "clear"} = {}) {
  const s = initialState(), clock = newClock(), user = createPlayer(), reached = REACHED[id];
  if (id !== COLD && !reached) throw Error("no beginning is called " + id);
  setWeather(s.departure, weather);
  let gone = 0, there = id === COLD;
  const steps = {
    motion(seconds) {advanceMotion(s, seconds);},
    system(seconds) {
      if (there) return;
      advance(s, seconds);
      advanceDeparture(s, seconds);
      there = reached(s);
      if (!there) user(s, seconds);
    }
  };
  return {
    state: s,
    /** Seconds of the flight that have passed. */
    get seconds() {return gone;},
    run(goesOn = () => true) {
      while (!there && goesOn()) {
        // In steps of the movement, so that nothing moves on once it is there.
        for (let t = 0; t < SYSTEM_STEP && !there; t += MOTION_STEP) skip(clock, MOTION_STEP, steps);
        gone += SYSTEM_STEP;
        if (gone > LONGEST) throw Object.assign(Error("the flight does not get to: " + id), {stuckAt: nextStep(s)?.text || openNeeds(s)[0]?.text || stageText(s)}); // see failText()
      }
      if (there) writeAirframe(s.airframe, s, Infinity); // the parts seen outside, as with the first picture
      return there;
    }
  };
}
/** Every beginning that has to be worked out. */
export const MADE = Object.freeze(BEGINNINGS.map(({id}) => id).filter(id => id !== COLD));
