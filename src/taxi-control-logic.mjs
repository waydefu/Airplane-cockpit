// SPDX-License-Identifier: GPL-2.0-only
// Who steers on the way to the runway: the user or the demonstration, and the change from one to the other at any time. Pure rules.
// s.departure.byHand is what the user has chosen, s.motion.driver who really steers. While the aircraft rolls the demonstration
// goes on until the user first touches the controls, so that nobody is ever without a driver.
import {stageOf, stopReason, underWay} from "./departure-logic.mjs";
import {haltAircraft, moveHand, placeOnLine, steerByHand, steerByProgram} from "./motion-logic.mjs";
import {TAXI_ANSWERS, joinText} from "./taxi-texts.mjs";

const STAGES = ["askTaxi", "taxi", "holding", "askLineUp", "liningUp"];
/** The user may choose now. */
export const mayChoose = s => STAGES.includes(s.departure.stage);
/** The user really steers. */
export const steersByHand = s => mayChoose(s) && s.motion.driver === "hand";

export function chooseHand(s) {
  if (!mayChoose(s)) return TAXI_ANSWERS.notNow;
  s.departure.byHand = true;
  if (s.motion.groundSpeed > 0) return TAXI_ANSWERS.soon;
  steerByHand(s);
  return TAXI_ANSWERS.taken;
}
/** steer, power or brake have been moved, see newHand(); begins: touched only now. Returns whether the user steers: the first touch takes over. */
export function askByHand(s, asked) {
  if (!mayChoose(s) || !s.departure.byHand) return false;
  if (s.motion.driver !== "hand") {
    if (!asked.begins && !asked.steer && !asked.power && !asked.brake) return false;
    steerByHand(s);
  }
  moveHand(s, asked);
  return true;
}
export function chooseProgram(s) {
  if (!mayChoose(s)) return TAXI_ANSWERS.notNow;
  const steered = steersByHand(s), why = steered ? steerByProgram(s) : "";
  if (why) return joinText(why);
  s.departure.byHand = false;
  return steered && underWay(s) ? TAXI_ANSWERS.givenJoin : TAXI_ANSWERS.given;
}
/** The way out of every place that cannot be left by steering. It is a jump and says so. */
export function towBack(s) {
  if (!mayChoose(s) || !stageOf(s).goal) return TAXI_ANSWERS.notNow;
  placeOnLine(s);
  haltAircraft(s, stopReason(s) !== "");
  return TAXI_ANSWERS.towed;
}
