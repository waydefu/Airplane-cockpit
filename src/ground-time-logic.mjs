// SPDX-License-Identifier: GPL-2.0-only
// The time of a visit at the stand. Coming and leaving have two parts: the vehicle is on the road, and the crew works beside it
// (ground-duties-logic.mjs). So a visit takes as long as it really does, and no vehicle creeps. Pure rules.
import {accessSeconds} from "./access-logic.mjs";
import {doorSeconds} from "./doors-logic.mjs";
import {TASKS} from "./load-logic.mjs";

const SLACK = 1e-6; // seconds, for sums of many small steps
/** Seconds of the work, for as many as this visit brings; without a number as many as usual. */
const activeSeconds = (service, stay) => stay?.amount ? (service.lead || 0) + stay.amount * TASKS[service.id].each : service.seconds.active;
/** Seconds of a phase of this visit. */
export const phaseSeconds = (service, stay, phase = stay.phase) => phase === "active" ? activeSeconds(service, stay) : service.seconds[phase];
/** A visit with the seconds of its phase, as the picture keeps them; one that comes straight from the simulator gets them here. */
export const timed = (service, stay) => !stay || stay.seconds !== undefined ? stay : {...stay, seconds: stay.progress * phaseSeconds(service, stay)};
/** How many of its passengers, bags or kg have come in so far; not rounded. */
export const broughtIn = (service, stay) => stay?.phase !== "active" || !stay.amount ? 0
  : Math.min(stay.amount, Math.max(0, (stay.progress * activeSeconds(service, stay) - (service.lead || 0)) / TASKS[service.id].each));

const WALKS_BACK = 6; // seconds in which a crew that is sent away before anything is connected gets back to its vehicle
/** [from, to] in seconds of a phase: then it is on the road. */
const wayOf = (service, phase) => service.way?.[phase] ?? [0, service.seconds[phase]];
/** The second of the leaving at which somebody begins who has nothing to pack. */
const packed = service => Math.max(0, wayOf(service, "leaving")[0] - WALKS_BACK);
/** Is it on its way now, and so on the road? */
export function onItsWay(service, stay) {
  if (!stay || stay.phase !== "arriving" && stay.phase !== "leaving") return false;
  const at = stay.progress * service.seconds[stay.phase], [from, to] = wayOf(service, stay.phase);
  return to > from && at > from - SLACK * (from ? -1 : 1) && at < to - SLACK;
}

/**
 * The progress after so many seconds. roadFree(): asked when the vehicle is ready to drive off; it waits there until it may.
 * Whoever is sent away before anything is connected has nothing to connect and nothing to pack.
 */
export function goOn(service, stay, seconds, roadFree) {
  const whole = phaseSeconds(service, stay), from = stay.progress * whole;
  let to = from + seconds;
  if (stay.phase === "arriving" && stay.cancel && to >= wayOf(service, "arriving")[1]) return 1;
  if (stay.phase === "leaving") {
    if (!stay.docked) to = Math.max(to, packed(service));
    const [sets] = wayOf(service, "leaving");
    if (sets && from <= sets + SLACK && to > sets + SLACK && !roadFree()) to = sets;
  }
  return Math.min(1, to / whole);
}
/** Has this second of the phase gone by between two states of its progress? */
export const passed = (service, phase, at, before, after) => at !== undefined && before * service.seconds[phase] < at && after * service.seconds[phase] >= at;

/** Seconds until the vehicle has gone, or, if it stays, until it is ready. Waiting for the road or for the user is not counted. */
export function secondsLeft(s, service, stay) {
  const {seconds, door, covers = [], opensAt = seconds.arriving} = service, active = activeSeconds(service, stay);
  const passes = (to, from) => door ? doorSeconds(s, door, to, from) : accessSeconds(s, covers, to, from);
  const shutsFirst = !!service.clear, goes = () => (shutsFirst ? passes(0) : 0) + seconds.leaving - (stay.docked ? 0 : packed(service));
  if (stay.phase === "leaving") return seconds.leaving - Math.max(stay.progress * seconds.leaving, stay.docked ? 0 : packed(service));
  if (stay.next === "leaving") return goes();
  const after = service.stays ? 0 : (shutsFirst ? passes(0, 1) : 0) + seconds.leaving;
  if (stay.phase === "active") return (1 - stay.progress) * active + after;
  if (stay.phase === "waiting" && stay.next === "active") return passes(1) + active + after;
  // The door opens while the crew gets ready; only what is left of that is waited for.
  const at = stay.phase === "waiting" ? 0 : stay.progress * seconds.arriving, opens = Math.max(0, passes(1) - (seconds.arriving - Math.max(at, opensAt)));
  if (stay.cancel) return Math.max(0, wayOf(service, "arriving")[1] - at) + goes();
  return seconds.arriving - at + opens + active + after;
}
/** The whole visit, or only the way out of one that stayed: for the share that is done. */
export const wholeVisit = (service, stay) => service.stays && (stay.phase === "leaving" || stay.next === "leaving") ? service.seconds.leaving
  : service.seconds.arriving + activeSeconds(service, stay) + (service.stays ? 0 : service.seconds.leaving);
