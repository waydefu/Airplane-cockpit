// SPDX-License-Identifier: GPL-2.0-only
// How fast time may run: what the user chose, what limits it, and waiting for one thing to be done. Pure rules.
//
// A limit is {most, why}; why is "" (nothing to speed up), "turning", "runway", "radio" or "starting", and from
// departure-time-logic.mjs also "taxiing" or "climbing"; "vehicles" while somebody watches them drive. The words are LIMIT_TEXT in departure-texts.mjs.
// The procedures that run by themselves come as a list [{id, text, left, share}]: a fixed name, a short sentence (zh-TW),
// the simulated seconds left (null: not known) and the share done, 0 to 1 (null: not known). One that waits for the user is
// not in the list: so waiting for it ends there.
import {newAlerts} from "./alerts-logic.mjs";
import {FACTORS} from "./clock-logic.mjs";
import {engineRunning, engineStarting} from "./engine-logic.mjs";
import {SERVICES} from "./ground-services.mjs";
import {onItsWay} from "./ground-time-logic.mjs";
import {TIMES} from "./timing-logic.mjs";

const FASTEST = FACTORS.at(-1);

/** Not part of a saved flight: every visit begins in real time. */
export const newTime = () => ({
  chosen: 1,            // what the user asked for
  waiting: "",          // id of the procedure that is waited for, as fast as allowed
  most: FASTEST, why: "", // the smallest limit now
  factor: 1,            // what holds: the smaller of the wish and the limit
  alerts: null          // ids already known; null: whatever there is now is not news
});
const wish = time => time.waiting ? FASTEST : time.chosen;
const settle = time => {time.factor = Math.min(wish(time), time.most);};
/** The user wants it faster than it may go now. */
export const isLimited = time => time.factor < wish(time);

/** Also ends the waiting. A stop by the user is the choice of 1. */
export function chooseFactor(time, factor) {
  if (!FACTORS.includes(factor)) return false;
  time.chosen = factor;
  endWait(time);
  return true;
}
/** As fast as allowed until this procedure is gone, then as chosen before. */
export function waitFor(time, id) {
  time.waiting = id;
  settle(time);
}
/** To be called when something in the cockpit is pressed and when the page is hidden. */
export function endWait(time) {
  time.waiting = "";
  settle(time);
}

const warmingUp = (s, i) => engineRunning(s, i) && s.engines[i].seconds < TIMES.engineWarmUp.value;
/** Faster than this, vehicles seen from outside would race over the apron. 示意 */
const WATCHED = 4;
const peopleWalk = s => SERVICES.some(({id, watched}) => watched && s.ground.services[id]?.phase === "active");
const vehiclesDrive = s => SERVICES.some(service => onItsWay(service, s.ground.services[service.id]));
/**
 * The limits while the aircraft stands. voice: the radio or the crew speaks. running: the list of procedures. outside: the
 * user looks at the apron. With nothing running the next step is up to the user, and fast time would only be in the way.
 */
export function parkedLimits(s, {voice = false, running = [], outside = false} = {}) {
  const limits = [];
  if (outside && vehiclesDrive(s)) limits.push({most: WATCHED, why: "vehicles"});
  else if (outside && peopleWalk(s)) limits.push({most: WATCHED, why: "people"});
  if (voice) limits.push({most: 1, why: "radio"});
  if (engineStarting(s, 0) || engineStarting(s, 1)) limits.push({most: 1, why: "starting"});
  if (!running.length && !warmingUp(s, 0) && !warmingUp(s, 1)) limits.push({most: 1, why: ""});
  return limits;
}
/** The first of the smallest ones. */
export const smallest = limits => limits.reduce((least, limit) => limit.most < least.most ? limit : least, {most: FASTEST, why: ""});

/**
 * To be called after every step of the systems. running: the list of procedures; alerts: alertsOf(s).
 * Returns what the user should be told: "alert" (a new one, back to real time), "done" (the waiting is over), "limited"
 * (slower than wanted, for time.why), "released" (that is over, or not as strict) or "".
 */
export function afterStep(time, running, limits, alerts) {
  const slowed = () => isLimited(time) ? time.most : FASTEST, before = slowed();
  const alert = time.alerts !== null && newAlerts(time.alerts, alerts).length > 0;
  const done = time.waiting !== "" && !running.some(({id}) => id === time.waiting);
  time.alerts = alerts;
  if (alert) time.chosen = 1;
  if (alert || done) time.waiting = "";
  ({most: time.most, why: time.why} = smallest(limits));
  settle(time);
  if (alert || done) return alert ? "alert" : "done";
  const after = slowed();
  return after < before ? "limited" : after > before ? "released" : "";
}
