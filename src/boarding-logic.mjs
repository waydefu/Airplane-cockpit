// SPDX-License-Identifier: GPL-2.0-only
// When the passengers get off the bus: in groups, two doors side by side, so early that the queue at the door never runs dry and never gets long.
// One comes in every PASSENGER_SECONDS; that number is a published one, the groups are our own arrangement, 示意. Pure rules.
import {PASSENGER_SECONDS} from "./load-logic.mjs";

export const GROUP = 12;
/** Seconds of boarding before the first one comes in. */
export const BOARDING_LEAD = 40;
const OPENS = 3, PAIR = 1.5, SECOND = .65;  // s: until the doors are open; from pair to pair; the other door is a little later
const AHEAD = 48;                            // s: the way to the door, and a queue before it
/** Seconds of boarding at which this person comes in at the door, and gets off the bus. */
export const inAt = person => BOARDING_LEAD + (person + 1) * PASSENGER_SECONDS;
export function outAt(person) {
  const group = Math.floor(person / GROUP), place = person % GROUP;
  return (group ? inAt(group * GROUP) - AHEAD : OPENS) + Math.floor(place / 2) * PAIR + place % 2 * SECOND;
}
/** How many have got off after so many seconds. */
export function peopleOut(seconds) {
  let n = Math.max(0, Math.floor((seconds - BOARDING_LEAD) / PASSENGER_SECONDS));
  while (outAt(n) <= seconds) n++;
  return n;
}
/** So many can be on their way at the same time. */
export const MOST_ON_THE_WAY = Math.max(...Array.from({length: GROUP}, (_, i) => GROUP + i + 1 - Math.floor((outAt(GROUP + i) - BOARDING_LEAD) / PASSENGER_SECONDS)));
