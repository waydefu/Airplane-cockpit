// SPDX-License-Identifier: GPL-2.0-only
// The bags on their way from the cart into the hold: who carries which one when, and when it lies on the belt. Pure rules, no three.js.
// One bag comes every BAG_SECONDS, so the hands, the bag and the number on board always agree. In front the way from the cart to the belt is longer: two people carry in turn.
import {BAG_PLACES} from "./ground-duties-logic.mjs";
import {serviceById} from "./ground-services.mjs";
import {phaseSeconds} from "./ground-time-logic.mjs";
import {BAG_SECONDS} from "./load-logic.mjs";
import {travelled} from "./ground-path-logic.mjs";
import {P, between, easeInto, walkPose} from "./person-pose-logic.mjs";

/** Those who carry, in turn. */
export const CARRIERS = Object.freeze({loadForward: Object.freeze(["handlerForward", "operatorForward"]), loadAft: Object.freeze(["handlerAft"])});
const GRABS = .9, LIFTS = .55, LAYS = .8, TURNS = 1, PACE = 1.2; // seconds; m/s, on an average
export const BELT_SPEED = .75, BELT_RUN = 7.3; // m/s, metres on the belt
/** Seconds of the leaving in which the last ones are still on their way. */
export const LAST_BAGS = 11.5;

/** For each hold: seconds of the way between cart and belt, and of one round. */
const TIMING = Object.fromEntries(Object.entries(BAG_PLACES).map(([service, [cart, belt]]) => {
  const metres = Math.hypot(belt[0] - cart[0], belt[1] - cart[1]);
  return [service, {metres, walks: metres / PACE, round: CARRIERS[service].length * BAG_SECONDS}];
}));
const loads = (service, stay) => phaseSeconds(serviceById(service), stay, "active") - serviceById(service).lead;
/** Seconds of loading when the crew began to leave; it may have been sent away in the middle. */
const loaded = (service, stay) => stay.brought === undefined ? loads(service, stay) : stay.brought * BAG_SECONDS;
/** Seconds since the first bag was taken up, or 0; it goes on until the last one is in. */
export function loadingSeconds(service, stay) {
  if (!stay?.docked) return 0;
  if (stay.phase === "active") return Math.max(0, stay.seconds - serviceById(service).lead);
  return stay.phase === "leaving" && loaded(service, stay) && stay.seconds < LAST_BAGS ? loaded(service, stay) + stay.seconds : 0;
}
/** How many bags are carried: all of them, or, once the crew was sent away, those that had been taken up. */
export const bagsOf = (service, stay) => stay.phase === "leaving" ? Math.ceil(loaded(service, stay) / BAG_SECONDS - 1e-6) : Math.round(loads(service, stay) / BAG_SECONDS);

/** Seconds after its turn has come at which a bag is in the hands, and lies on the belt. */
export const inHands = GRABS * .55;
export const onBelt = service => GRABS + LIFTS + TIMING[service].walks + LAYS * .6;

const turn = (from, to, share) => from + (((to - from) % 360 + 540) % 360 - 180) * travelled(Math.max(0, Math.min(1, share)));
/** Writes what one of the CARRIERS does after so many seconds of loading. False when he has nothing to carry: then he waits at the cart. */
export function carry(service, who, t, amount, height, out) {
  const number = CARRIERS[service].indexOf(who), {metres, walks, round} = TIMING[service], own = t - number * BAG_SECONDS;
  const [cart, belt, aside = cart] = BAG_PLACES[service], bag = Math.floor(own / round) * CARRIERS[service].length + number;
  // Between two bags he makes room at the cart; in the end the first carrier stands there and the other beside it.
  const more = bag + CARRIERS[service].length < amount, waits = !number && bag === amount - 1 ? cart : aside, steps = Math.hypot(cart[0] - aside[0], cart[1] - aside[1]) / PACE + .5;
  if (own < -steps || bag >= amount && own >= 0) return false;
  const at = ((own % round) + round) % round, LAID = GRABS + LIFTS + walks + LAYS;
  const HOME = Math.min(round, LAID + Math.hypot(waits[0] - belt[0], waits[1] - belt[1]) / PACE); // a hundredth of a second faster at the aft hold, or the round would begin without him
  /** Walks from one place to the other; returns the way he looks. */
  const go = (from, to, share) => {
    const x = to[0] - from[0], z = to[1] - from[1], metres = Math.hypot(x, z);
    out.x = from[0] + x * share;
    out.z = from[1] + z * share;
    walkPose(out, share * metres, height);
    easeInto(out, P.stand, Math.min(share, 1 - share) * metres / .3);
    return Math.atan2(z, x) * 180 / Math.PI;
  };
  const rests = ([x, z, heading]) => {
    out.x = x;
    out.z = z;
    out.heading = heading;
    between(out, P.stand, P.stand, 0);
  };
  out.arms = -1;
  out.armed = 0;
  if (own < 0 || at > round - steps && (more || !number) && waits !== cart) {
    const share = travelled((at - round + steps) / steps);
    out.heading = turn(aside[2], cart[2], share);
    go(aside, cart, share);
  } else if (at < GRABS + LIFTS) {
    rests(cart);
    out.heading = turn(cart[2], Math.atan2(belt[1] - cart[1], belt[0] - cart[0]) * 180 / Math.PI, (at - GRABS * .55) / 1.3);
    if (at < GRABS * .55) between(out, P.stand, P.grab, travelled(at / (GRABS * .55)));
    else between(out, P.grab, P.carry, travelled((at - GRABS * .55) / (GRABS * .45 + LIFTS)));
  } else if (at < LAID - LAYS) {
    const share = travelled((at - GRABS - LIFTS) / walks), there = go(cart, belt, share);
    out.heading = turn(turn(cart[2], there, (at - GRABS * .55) / 1.3), belt[2], (share - .4) / .6);
    easeInto(out, P.carry, Math.min(share, 1 - share) * metres / .3);
    out.arms = P.carry;
    out.armed = 1;
  } else if (at < LAID) {
    rests(belt);
    const share = (at - LAID + LAYS) / LAYS;
    if (share < .6) between(out, P.carry, P.place, travelled(share / .6));
    else between(out, P.place, P.stand, travelled((share - .6) / .4));
  } else if (at < HOME) {
    const share = travelled((at - LAID) / (HOME - LAID)), there = go(belt, waits, share);
    out.heading = share < .5 ? turn(belt[2], there, (at - LAID) / TURNS) : turn(there, waits[2], (share - .5) * 2);
  } else rests(waits);
  return true;
}
