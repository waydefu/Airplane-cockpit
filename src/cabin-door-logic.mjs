// SPDX-License-Identifier: GPL-2.0-only
// The end of the boarding, in the order it really has: the purser asks whether the doors may be shut, the captain agrees, the
// purser shuts them, and only then the stairs leave. The user is the captain: asking for the clearance of the stand, or
// beginning the departure, is the answer. Pure rules; ground-logic.mjs moves the doors and vehicles, crew-talk-logic.mjs lets it be heard.
//
// The time runs in the visit of the service "clearance": its progress while it waits to begin. So a saved flight has it too.
import {DOORS} from "./doors-logic.mjs";
import {PURSER} from "./departure-texts.mjs";

/** The doors at which the purser and her people stand; those of the holds are the ground crew's. */
const CABIN_DOORS = ["L1", "R1", "L4", "R4"].filter(id => DOORS[id]);
/** Seconds, 示意: the question; then the answer and the way from the interphone to the door. */
const ASKS = 5, SHUTS = 13;
/** Seconds, 示意: so long the purser waits for words that cannot be said yet; the clearance on the radio takes 26. Then she shuts the doors all the same. */
const PATIENT = 40;

export const isCabinDoor = id => CABIN_DOORS.includes(id);
/** Everybody has come and sits. */
export const seated = s => s.load.aboard.passengers > 0 && !!s.load.ended.boarding && !s.ground.services.boarding;
const cabinOpen = s => s.doorTargets.L1 > 0 || CABIN_DOORS.some(id => s.doorTargets[id] > 0 && !(id === "R1" && s.ground.services.catering));
/** The clearance that is still getting everybody away, or undefined. */
const preparing = s => {const stay = s.ground.services.clearance; return stay?.phase === "waiting" && stay.next === "arriving" ? stay : undefined;};
/** Whoever asks for the clearance after the purser has asked answers her with it; as long as people come up she has not asked yet. */
const from = s => s.ground.services.boarding ? 0 : ASKS / SHUTS;

/** The captain has said that the doors may be shut, and nothing moves yet. */
export const agreedToClose = s => {
  const stay = preparing(s);
  return !!stay && !s.ground.services.boarding && stay.progress >= ASKS / SHUTS && cabinOpen(s);
};
/** The purser waits for an answer. */
export const asksToClose = s => s.departure.stage === "parked" && seated(s) && cabinOpen(s) && !agreedToClose(s);
/** She gets it by itself in a moment: the user has given it before she could ask. */
export const answerComes = s => !!preparing(s);
export const PURSER_CLOSES = "座艙長：「" + PURSER.mayClose + "」", CAPTAIN_AGREES = "機長：「" + PURSER.close + "」", CLOSES = "等待座艙長關上艙門";

/** The voices tell it: the captain's answer is due, but somebody else is speaking. In quiet, in fast time or on a hidden page nobody has to be waited for. It is not saved. */
export function answerWaits(s, waits) {const stay = preparing(s); if (stay) stay.unsaid = waits;}
/** The clearance is asked for: does what is still open in the cabin need words? Sets when they begin. */
export function beginClosing(s, stay) {
  stay.progress = cabinOpen(s) ? from(s) : 1;
  return agreedToClose(s) ? CAPTAIN_AGREES : "";
}
/** This door is open because the purser still has it open, and not because somebody has opened it meanwhile. */
export const stillOpen = (s, id) => isCabinDoor(id) && (preparing(s)?.progress ?? 1) < 1;
/** Lets time pass for the words. Returns what is waited for, or "" when the doors may be shut now. */
export function whileAgreeing(s, stay, seconds) {
  if (!cabinOpen(s)) stay.progress = 1;
  if (stay.progress >= 1) return "";
  if (s.ground.services.boarding) return "等待旅客坐好";
  if (stay.progress < ASKS / SHUTS && !seated(s)) stay.progress = ASKS / SHUTS; // nobody has come: nobody asks
  if (stay.unsaid && stay.progress >= ASKS / SHUTS && (stay.patience ??= PATIENT) > 0) {
    stay.patience -= seconds;
    return CLOSES;
  }
  stay.progress = Math.min(1, stay.progress + seconds / SHUTS);
  return stay.progress >= 1 ? "" : stay.progress < ASKS / SHUTS ? PURSER_CLOSES : CLOSES;
}
/** Seconds until the doors begin to shut. */
export const agreedIn = (s, stay) => cabinOpen(s) ? (1 - stay.progress) * SHUTS : 0;
