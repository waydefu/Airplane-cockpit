// SPDX-License-Identifier: GPL-2.0-only
// What the bar of the departure shows (departure-bar.mjs): the stage, what is still missing, at most two buttons, and what is folded away. Pure rules.
// The stages are those of departure-logic.mjs, the words those of departure-texts.mjs. Speed and height are what the
// aircraft really has, never a target.
import {checkView} from "./checklist-read-logic.mjs";
import {FOOT, KNOT, REPORTED, airAt, indicated} from "./air-logic.mjs";
import {heldByBrake, openNeeds, stageText, startLeft, underWay} from "./departure-logic.mjs";
import {BUTTONS, CREW, HANDOVER_TEXT, NEED_TEXT, NOTES, PIN_TEXT, START_TALK, WALKS_AWAY} from "./departure-texts.mjs";
import {cabinReportText} from "./cabin-report-logic.mjs";
import {handoverShown} from "./handover-logic.mjs";
import {CAPTAIN_AGREES, PURSER_CLOSES, agreedToClose, asksToClose} from "./cabin-door-logic.mjs";
import {startAllowed, startTalkText} from "./start-talk-logic.mjs";
import {canReject, inTakeoff} from "./motion-logic.mjs";
import {engineOffered} from "./engine-logic.mjs";
import {steersByHand} from "./taxi-control-logic.mjs";
import {NOTE_HAND, OVERRAN} from "./taxi-texts.mjs";
import {UNCOUPLING} from "./tug-logic.mjs";
import {handView, switchKey, whoSteers} from "./taxi-view-logic.mjs";

const HERE = "帶我去", JUST = 6; // seconds for which what somebody has said stays before the checklist goes on
/** Each button by what it does: see PRESSES in departure.mjs. "go" leads to the control that is missing. */
const button = (does, label = BUTTONS[does]) => ({does, label});
const NOTE = {parked: "push", clearing: "push", cabinReady: "push", coupling: "push", askPushback: "push", confirmPush: "push", chocks: "push", brakesOff: "push", pushback: "push", afterStart: "taxi", askTaxi: "taxi", taxi: "taxi",
  askLineUp: "taxi", liningUp: "taxi", askTakeoff: "takeoff", lineUp: "takeoff", takeoff: "takeoff", over: "path"};

/** The speed over the ground on the way, the indicated airspeed and the height in the take-off; "" while it stands. */
export function movementText(s) {
  const m = s.motion;
  if (m.phase === "ended") return "";
  if (inTakeoff(s)) {
    if (m.phase === "stopped") return "";
    const speed = Math.round(indicated(m.airspeed, airAt(m.plan?.weather || REPORTED, m.height)) / KNOT);
    return "空速 " + speed + " 節" + (m.height > 0 ? "，離地 " + (Math.round(m.height / FOOT / 10) * 10).toLocaleString("en-US") + " 呎" : "");
  }
  return m.groundSpeed > 0 ? "地速 " + Math.round(m.groundSpeed / KNOT) + " 節" : "";
}

/** What was said last in this stage, "耳機員：…", or "". */
export function saidNow(s, longest = Infinity) {
  const {stage, seconds} = s.departure;
  if (agreedToClose(s)) return CAPTAIN_AGREES;
  const talk = startTalkText(s) || cabinReportText(s) || HANDOVER_TEXT[handoverShown(s)];
  if (talk) return talk;
  if (stage === "uncoupling" && seconds >= UNCOUPLING.wave[0] && seconds < UNCOUPLING.wave[1]) return PIN_TEXT;
  const said = CREW[stage]?.findLast(([from]) => seconds >= from && seconds < from + longest);
  return said ? said[1] + "：「" + said[2] + "」" : "";
}
/**
 * {title, detail, note, moving, who, main, second, third, more, need}. title: what goes on. detail: what is missing, what went wrong or what somebody says now, or "": always to be seen. note: what the demonstration
 * does and what is only 示意; a phone shows it elsewhere. moving: numbers that change all the time, not to be read aloud. who: steers now. main, second: {does, label} or null; third: the offer to steer, gone once it is taken.
 * more: what is not pressed on the way and must not be pressed by mistake, behind a button of its own: the change back to the demonstration and the jump to the stand. need: {control, position} for "go".
 */
export function departureView(s) {
  const view = stageView(s), check = steersByHand(s) || s.motion.trouble || s.departure.stoppedByUser ? null : checkView(s);
  if (!check || saidNow(s, JUST) || !listFirst(s, check) && (view.need || openNeeds(s).length || view.main && view.second)) return view;
  // The answer has the first free place, beside the button that stops the aircraft.
  const answer = check.go ? button("go", HERE) : button("answerCheck", check.answer), leave = button("leaveCheck");
  if (view.main && !view.need) Object.assign(view, {second: answer, more: [leave, ...view.more]}); else Object.assign(view, {main: answer, second: leave});
  return Object.assign(view, {detail: check.detail, need: check.go ? {control: check.go} : null});
}
/** The list after the start is read before the flaps are asked for: with them the stage is over. After an answer that does not match they come first. */
const listFirst = (s, {asked}) => s.departure.stage === "afterStart" && !asked && openNeeds(s).every(({control}) => control === "FlapsLever");
function stageView(s) {
  const {stage, held, stoppedByUser} = s.departure, open = openNeeds(s), moves = underWay(s);
  const missing = open.find(({control}) => control) || null, first = open[0];
  const talk = missing?.control === "ParkBrk" ? "" : startTalkText(s); // the line belongs to the title and the button
  const detail = talk || first?.text || (stage === "afterStart" ? WALKS_AWAY : saidNow(s));
  const view = {title: stageText(s), detail, note: steersByHand(s) ? NOTE_HAND : NOTES[NOTE[stage]] || "", moving: movementText(s), who: whoSteers(s), main: null, second: null, third: null, more: [], need: null};
  const stand = button("stand"), choice = switchKey(s), chosen = s.departure.byHand;
  if (choice && !chosen) view.third = choice;
  /** Everything that is folded away now. standing: the aircraft may be taken back. The list grows upwards: what may come and go is on top. */
  const fold = standing => {view.more = [...(standing ? [stand] : []), ...(choice && chosen ? [choice] : [])]; return view;};
  if (stage === "over") return {...view, main: button("again"), second: stand};
  if (stage === "takeoff") return {...view, main: canReject(s) ? button("reject") : null};
  if (moves) {
    const pushes = stage === "pushback";
    if (pushes && !view.detail && !startAllowed(s) && engineOffered(s) >= 0 && s.engineMode !== 1) view.detail = START_TALK.hint;
    view.main = stoppedByUser ? button(pushes ? "resumePush" : "resumeTaxi") : button("halt");
    const {groundSpeed, halted, trouble} = s.motion, still = groundSpeed === 0;
    if (steersByHand(s)) {
      const hand = handView(s);          // where only a tow helps, going on does not
      return Object.assign(fold(still), hand, {main: hand.main || (stoppedByUser || !still ? view.main : null)});
    }
    if (trouble) Object.assign(view, handView(s));
    else if (heldByBrake(s)) Object.assign(view, {need: {control: "ParkBrk", position: 0}, main: button("go", HERE), detail: NEED_TEXT.goOn});
    return fold(halted || trouble && still);
  }
  if (missing) Object.assign(view, {need: {control: missing.control, position: missing.position}, main: button("go", HERE), detail: talk || missing.text});
  else if (stage === "uncoupling" && !open.length && startLeft(s).length) {
    const [{control, position, text}] = startLeft(s);
    Object.assign(view, {need: {control, position}, main: button("go", HERE), detail: saidNow(s, JUST) || text});
  } else if (stage === "parked" && !open.length) Object.assign(view, {main: button("parked")}, {detail: asksToClose(s) ? PURSER_CLOSES : saidNow(s)});
  else if (stage === "lineUp" && !open.length) view.main = held ? button("lineUp") : button("hold");
  else if (s.motion.overran && steersByHand(s)) view.detail = OVERRAN;
  if (stage === "lineUp" && !held && !open.length) view.second = button("lineUp");
  return fold(stage !== "parked" && !view.second);
}
