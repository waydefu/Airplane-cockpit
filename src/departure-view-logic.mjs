// SPDX-License-Identifier: GPL-2.0-only
// What the bar of the departure shows (departure-bar.mjs): the stage, what is still missing, and at most two buttons. Pure rules.
// The stages are those of departure-logic.mjs, the words those of departure-texts.mjs. Speed and height are what the
// aircraft really has, never a target.
import {FOOT, KNOT, REPORTED, airAt, indicated} from "./air-logic.mjs";
import {openNeeds, stageText, underWay} from "./departure-logic.mjs";
import {BUTTONS, NOTES} from "./departure-texts.mjs";
import {canReject, inTakeoff} from "./motion-logic.mjs";
import {steersByHand} from "./taxi-control-logic.mjs";
import {OVERRAN} from "./taxi-texts.mjs";
import {handView, switchKey, whoSteers} from "./taxi-view-logic.mjs";

const HERE = "帶我去";
/** Each button by what it does: see PRESSES in departure.mjs. "go" leads to the control that is missing. */
const button = (does, label = BUTTONS[does]) => ({does, label});
const NOTE = {parked: "push", clearing: "push", askPushback: "push", coupling: "push", pushback: "push", afterStart: "taxi", askTaxi: "taxi", taxi: "taxi",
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

/**
 * {title, detail, moving, who, main, second, third, need}. title: what goes on. detail: what is missing, or the note about what the demonstration
 * does. moving: numbers that change all the time, not to be read aloud. who: steers now. main, second: {does, label} or null; third: the change between user and demonstration. need: {control, position} for "go".
 */
export function departureView(s) {
  const {stage, held, stoppedByUser} = s.departure, open = openNeeds(s), moves = underWay(s);
  const missing = open.find(({control}) => control) || null, first = open[0];
  const view = {title: stageText(s), detail: first?.text || NOTES[NOTE[stage]] || "", moving: movementText(s), who: whoSteers(s), main: null, second: null, third: switchKey(s), need: null};
  const stand = button("stand");
  if (stage === "over") return {...view, main: button("again"), second: stand};
  if (stage === "takeoff") return {...view, main: canReject(s) ? button("reject") : null};
  if (moves) {
    const pushes = stage === "pushback";
    view.main = stoppedByUser ? button(pushes ? "resumePush" : "resumeTaxi") : button("halt");
    if (s.motion.halted) view.second = stand;
    if (steersByHand(s)) return {...view, ...handView(s, stand), ...(stoppedByUser && {main: view.main})};
    if (s.motion.trouble) Object.assign(view, handView(s, stand));
    return view;
  }
  if (missing) Object.assign(view, {need: {control: missing.control, position: missing.position}, main: button("go", HERE), detail: missing.text});
  else if (stage === "parked" && !open.length) view.main = button("parked");
  else if (stage === "lineUp" && !open.length) view.main = held ? button("lineUp") : button("hold");
  else if (s.motion.overran && steersByHand(s)) view.detail = OVERRAN;
  if (stage === "lineUp" && !held && !open.length) view.second = button("lineUp");
  else if (stage !== "parked") view.second = stand;
  return view;
}
