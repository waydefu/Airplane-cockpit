// SPDX-License-Identifier: GPL-2.0-only
// What the bar and the small map say while the user taxies, or may choose to: who steers, where to go next, what is wrong and
// what helps. Pure rules; everything shown is where the aircraft really is. The words are in taxi-texts.mjs.
import {KNOT} from "./air-logic.mjs";
import {noseWheelOf} from "./aircraft-size-logic.mjs";
import {stopReason, underWay} from "./departure-logic.mjs";
import {routeGoal} from "./motion-logic.mjs";
import {mayChoose, steersByHand} from "./taxi-control-logic.mjs";
import {misaligned} from "./taxi-hand-logic.mjs";
import {onRunway as overRunway} from "./taxi-ground-logic.mjs";
import {between, directionAt, nearestOnLine, nextTurn} from "./taxi-line-logic.mjs";
import {GUIDE_TEXT, NOTE_HAND, NOTE_PASSED, NOTE_REVERSED, OVERRAN, TAXI_BUTTONS, WHO, canTurnAway, nextText, offText, troubleText} from "./taxi-texts.mjs";
import {ourRoute, speedLimitAt} from "./tow-route-logic.mjs";

const SOON = 150;                        // metres before a turn or a stop where it is announced, 示意
const OFF = 3, FAST = 2;                 // metres beside the line, and m/s above the speed of the demonstration, that are worth a word
const BACK = 100 * Math.PI / 180;         // turned so far from the way of the line, it goes the wrong way
const BESIDE = .5;                       // metres: closer than that, the demonstration is back on the line
const button = does => ({does, label: TAXI_BUTTONS[does]});
const tens = metres => Math.max(0, metres < 20 ? Math.round(metres) : Math.round(metres / 10) * 10);

/** Who steers, for the line under the title. */
export function whoSteers(s) {
  if (!mayChoose(s)) return WHO.program;
  if (steersByHand(s)) return WHO.hand;
  if (s.departure.byHand) return WHO.waiting;
  return s.motion.driver === "join" && underWay(s) && !s.motion.trouble && s.motion.way !== s.motion.goal && Math.abs(wayAhead(s).off) > BESIDE ? WHO.joining : WHO.program;
}
/** The change between the two, or null. */
export const switchKey = s => mayChoose(s) ? button(s.departure.byHand ? "byProgram" : "byHand") : null;

const at = {};
/** Where the aircraft is on the line and what comes next: {off, metres, what}; what: "left", "right", "turningLeft", "turningRight", "hold" or "align". */
export function wayAhead(s) {
  const m = s.motion, onRunway = m.goal > routeGoal("hold"), from = routeGoal(onRunway ? "hold" : "pushEnd"), goal = routeGoal(onRunway ? "lineUp" : "hold");
  nearestOnLine(noseWheelOf(m), from, goal, at);
  const turn = nextTurn(at.way), side = turn?.side > 0 ? "ight" : "eft", stop = goal - at.way;
  if (!turn || turn.from > goal) return {off: at.off, way: at.way, metres: stop, what: onRunway ? "align" : "hold"};
  if (turn.from <= at.way) return {off: at.off, way: at.way, metres: turn.to - at.way, what: side === "ight" ? "turningRight" : "turningLeft"};
  return {off: at.off, way: at.way, metres: turn.from - at.way, what: side === "ight" ? "right" : "left"};
}
const isReversed = (m, way) => Math.abs(between(directionAt(way), m.heading)) > BACK;
function guide(s, {off, way, metres, what}) {
  const m = s.motion, {route, limits} = ourRoute();
  if (m.way === m.goal) return "waiting";
  if (m.slides) return "slides";
  if (m.groundSpeed > speedLimitAt(route, limits, way) + FAST) return "fast";
  if (what === "align" && misaligned(m)?.beyond) return "passed";
  if (isReversed(m, way)) return "reversed";
  if (Math.abs(off) > OFF) return off > 0 ? "offRight" : "offLeft";
  if (m.groundSpeed === 0 && way < route.pushEnd + 5) return "begin";
  return metres <= SOON || what.startsWith("turning") ? what : "line";
}
const NEXT = {left: "左轉", right: "右轉", turningLeft: "左轉結束", turningRight: "右轉結束", hold: "等待點", align: "起飛位置"};

/** While the user steers: the parts of departureView() that are different. main: only where nothing else helps. */
export function handView(s) {
  const m = s.motion, still = m.groundSpeed === 0, stopped = stopReason(s), waits = m.way === m.goal;
  const next = wayAhead(s), key = guide(s, next), back = !waits && isReversed(m, next.way);
  const goesOn = s.departure.stoppedByUser && steersByHand(s) && (m.trouble ? canTurnAway(m.trouble) : key === "reversed"); // it can turn once it may roll again
  const note = key === "passed" ? NOTE_PASSED : key === "reversed" && !goesOn ? NOTE_REVERSED : m.overran && waits ? OVERRAN : NOTE_HAND;
  const [title, help] = m.trouble && !waits ? troubleText(m.trouble, {by: m.driver, onRunway: overRunway(m), stopped: goesOn}) : [stopped || GUIDE_TEXT[key], note];
  const words = [...(still ? [] : ["地速 " + Math.round(m.groundSpeed / KNOT) + " 節"]), ...(waits || back ? [] : [nextText(NEXT[next.what], tens(next.metres))]),
    ...(!waits && Math.abs(next.off) >= 1 ? [offText(Math.round(Math.abs(next.off)), next.off > 0 !== back)] : [])]; // to the right as the pilot sees it
  const helpless = still && !waits && !goesOn && (m.trouble || key === "passed" || key === "reversed");
  return {title, detail: help, moving: words.join("，"), main: helpless ? button("towBack") : null};
}
