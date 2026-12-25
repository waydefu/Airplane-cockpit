// SPDX-License-Identifier: GPL-2.0-only
// The time of a visit at the stand. Coming and leaving have two parts: the vehicle drives, and the crew works beside it. So a
// visit takes as long as it really does, and no vehicle creeps. What moves gets its own share of 0 to 1, as if there were
// only the drive; it rests at `pause` while the crew works. Pure rules.
import {accessSeconds} from "./access-logic.mjs";
import {doorSeconds} from "./doors-logic.mjs";
import {TASKS} from "./load-logic.mjs";

const SLACK = 1e-6; // seconds, for sums of many small steps
/** Seconds of the work, for as many as this visit brings; without a number as many as usual. */
const activeSeconds = (service, stay) => stay?.amount ? (service.lead || 0) + stay.amount * TASKS[service.id].each : service.seconds.active;
/** Seconds of a phase of this visit. */
export const phaseSeconds = (service, stay, phase = stay.phase) => phase === "active" ? activeSeconds(service, stay) : service.seconds[phase];
/** How many of its passengers, bags or kg have come in so far; not rounded. */
export const broughtIn = (service, stay) => stay?.phase !== "active" || !stay.amount ? 0
  : Math.min(stay.amount, Math.max(0, (stay.progress * activeSeconds(service, stay) - (service.lead || 0)) / TASKS[service.id].each));

/** Where the movement of a phase rests for the work: a vehicle has arrived, or has not left yet. */
const restsAt = (service, phase) => service.pause ?? (phase === "arriving" ? 1 : 0);

/** [when the work begins, how long it takes] in seconds of this phase. */
function work(service, phase) {
  const drive = service.drive?.[phase] ?? service.seconds[phase];
  return [drive * restsAt(service, phase), service.seconds[phase] - drive];
}
/** 0-1 of the movement in this phase, for the picture. progress: 0-1 of the time of the phase. */
export function movedShare(service, phase, progress) {
  if (!service.drive?.[phase]) return progress;
  const at = progress * service.seconds[phase], [begins, takes] = work(service, phase);
  return Math.min(1, (at <= begins ? at : Math.max(begins, at - takes)) / service.drive[phase]);
}
/** 0-1 of the work of the crew in this phase, for hoses and wires. */
export function workedShare(service, phase, progress) {
  if (!service.drive?.[phase]) return 0;
  const [begins, takes] = work(service, phase);
  return Math.min(1, Math.max(0, (progress * service.seconds[phase] - begins) / takes));
}
/** Is it on its way now, and so on the road? */
export function onItsWay(service, stay) {
  if (!stay || stay.phase !== "arriving" && stay.phase !== "leaving") return false;
  const at = stay.progress * service.seconds[stay.phase], [begins, takes] = work(service, stay.phase);
  return at < begins - SLACK || at > begins + takes + SLACK || !takes;
}

/**
 * The progress after so many seconds. roadFree(): asked when the vehicle is ready to drive off; it waits there until it may.
 * Whoever is sent away before anything is connected has nothing to connect and nothing to pack.
 */
export function goOn(service, stay, seconds, roadFree) {
  const whole = phaseSeconds(service, stay), from = stay.progress * whole, [begins, takes] = work(service, stay.phase), ends = begins + takes;
  let to = from + seconds;
  if (!takes) return Math.min(1, to / whole);
  if ((stay.phase === "arriving" ? stay.cancel : !stay.docked) && to >= begins && from < ends) to = Math.max(to, ends);
  if (stay.phase === "leaving" && from <= ends + SLACK && to > ends + SLACK && !roadFree()) to = ends;
  return Math.min(1, to / whole);
}

/** Seconds until the vehicle has gone, or, if it stays, until it is ready. Waiting for the road or for the user is not counted. */
export function secondsLeft(s, service, stay) {
  const {seconds, door, covers = []} = service, passes = (to, from) => door ? doorSeconds(s, door, to, from) : accessSeconds(s, covers, to, from), rest = phase => (1 - stay.progress) * phaseSeconds(service, stay, phase), active = activeSeconds(service, stay);
  const shutsFirst = !!service.clear, packing = stay.docked ? 0 : work(service, "leaving")[1];
  const goes = () => (shutsFirst ? passes(0) : 0) + seconds.leaving - packing;
  if (stay.phase === "leaving") return Math.max(0, rest("leaving") - (stay.docked ? 0 : Math.max(0, packing - stay.progress * seconds.leaving)));
  if (stay.next === "leaving") return goes();
  const after = service.stays ? 0 : (shutsFirst ? passes(0, 1) : 0) + seconds.leaving;
  if (stay.phase === "active") return rest("active") + after;
  if (stay.phase === "waiting" && stay.next === "active") return passes(1) + active + after;
  if (stay.phase === "waiting") return seconds.arriving + passes(1) + active + after;
  if (stay.cancel) {
    const [begins, takes] = work(service, "arriving"), at = stay.progress * seconds.arriving;
    return Math.max(0, begins - at) + Math.min(seconds.arriving - begins - takes, seconds.arriving - at) + goes();
  }
  return rest("arriving") + passes(1) + active + after;
}
/** The whole visit, or only the way out of one that stayed: for the share that is done. */
export const wholeVisit = (service, stay) => service.stays && (stay.phase === "leaving" || stay.next === "leaving") ? service.seconds.leaving
  : service.seconds.arriving + activeSeconds(service, stay) + (service.stays ? 0 : service.seconds.leaving);
