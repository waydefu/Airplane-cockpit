// SPDX-License-Identifier: GPL-2.0-only
// The marshaller: where he stands and the signals he gives; and the poses and small movements he shares with the ground crew. Apart from
// ground-crew-logic.mjs because the flight deck needs him, for his light wands, and nobody else of the crew. Pure rules, no three.js.
// The start signal follows ICAO Annex 2, Appendix 1, in our own words: the right hand circles beside the head, the raised left arm
// points to the engine that may be started. His place is our own arrangement (示意).
import {START_ORDER, engineRunning, engineStarting} from "./engine-logic.mjs";
import {travelled} from "./ground-path-logic.mjs";
import {BEFORE_TUG} from "./tug-logic.mjs";

/** Baked body poses, in the order of the rows of the pose table; scripts/ground/people.mjs draws them. */
export const POSES = Object.freeze([
  "stand",
  "shift",
  "talk",
  "walk0",
  "walk1",
  "walk2",
  "walk3",
  "walk4",
  "walk5",
  "walk6",
  "walk7",
  "sit",
  "grab",
  "carry",
  "place",
  "operate",
  "circle0",
  "circle1",
  "circle2",
  "circle3",
  "across0",
  "across1",
  "across2",
  "across3",
  "thumb",
  "reach",
  "look",
  "hold"
]);
/** Numbers of the poses by name. */
export const P = Object.fromEntries(POSES.map((name, i) => [name, i]));

/** place: x, z and heading, as in ground-path-logic.mjs, where he stands all the time; height: 1 is 1.74 m. index: his number in CREW. */
export const MARSHALLER = Object.freeze({place: Object.freeze([-17.2, 3.2, -11]), height: 1.03, index: 1});
/** With the push tractor three of the crew take over other work, see tug-people-logic.mjs. The marshaller is one of them. */
export const crewTakenOver = departure => !!departure && (!BEFORE_TUG.includes(departure.stage) || departure.stage === "askPushback");

// Each of these writes out.a, out.b (pose numbers) and out.mix (0–1 from a to b).
export function hold(out, pose) {
  out.a = out.b = pose;
  out.mix = 0;
}
export function between(out, a, b, mix) {
  out.a = a;
  out.b = b;
  out.mix = mix;
}
/**
 * Long pauses and short changes. People move in three groups, so that most of the time nobody does: every movement
 * costs new pictures, and with them battery.
 */
const IDLE = {round: 24, groups: 3};
export function idle(out, clock, index, rest = P.stand, other = P.shift) {
  const half = IDLE.round / 2,
    t = (clock + ((index % IDLE.groups) * half) / IDLE.groups) % IDLE.round;
  if (t < half - 1) hold(out, rest);
  else if (t < half) between(out, rest, other, travelled(t - half + 1));
  else if (t < IDLE.round - 1) hold(out, other);
  else between(out, other, rest, travelled(t - IDLE.round + 1));
}
/** Which engine the crew offers for the next start, in START_ORDER; -1 while one is starting and when both run. */
export const engineOffered = s => {
  if (engineStarting(s, 0) || engineStarting(s, 1)) return -1;
  return START_ORDER.find(i => !engineRunning(s, i)) ?? -1;
};

/** What he does with his arms. s: the state of the simulator, or of ground-shown-logic.mjs. */
export function signal(out, s, clock, index = MARSHALLER.index) {
  const clearance = s.ground.services.clearance,
    engine = engineOffered(s);
  if ((clearance?.phase === "active" && clearance.progress > 0.3) || (s.ground.startClearance && engine >= 0)) {
    const beat = clock * 3.2,
      step = Math.floor(beat);
    // He faces the aircraft: engine 2 is on his left, engine 1 on his right.
    const first = engine === 1 ? P.circle0 : P.across0;
    between(out, first + (step % 4), first + ((step + 1) % 4), beat - step);
  } else if (s.ground.startClearance) idle(out, clock, index, P.thumb, P.stand);
  else idle(out, clock, index);
}
