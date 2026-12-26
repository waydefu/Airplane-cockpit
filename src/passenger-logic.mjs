// SPDX-License-Identifier: GPL-2.0-only
// The passengers on their way from the bus up the stairs to the left front door: who is where, how they walk and what they look
// like. Pure rules, no three.js. Everything follows from how far the visit "boarding" has got (ground-services.mjs), so the
// picture and the number on board never disagree. Bus, way and clothes are our own arrangement, 示意.
//
// They get off in groups, walk over side by side and join the queue on the stairs, see boarding-logic.mjs. Everybody comes in PASSENGER_SECONDS
// after the one before; then the queue moves up by one place, one after the other. "Left to go" is the way that still lies before somebody, in metres.
import {BOARDING_LEAD, MOST_ON_THE_WAY, inAt, outAt, peopleOut} from "./boarding-logic.mjs";
import {VEHICLES} from "./ground-layout.mjs";
import {makePath, travelled} from "./ground-path-logic.mjs";
import {serviceById} from "./ground-services.mjs";
import {phaseSeconds} from "./ground-time-logic.mjs";
import {PASSENGER_SECONDS} from "./load-logic.mjs";
import {P, climbPose, easeInto, hold, walkPose} from "./person-pose-logic.mjs";

const SERVICE = serviceById("boarding"), [AT_DOOR_X, STAIRS_Z] = VEHICLES.stairs.path.at(-1);
/** The bus waits left of the stand for as long as the aircraft is there. Middle, length, width, height; heading 0 = facing aft. */
export const BUS = Object.freeze({x: .4, z: 30, heading: 0, raise: 0, size: Object.freeze([12.6, 2.9, 3]), doors: Object.freeze([3.4, -2.8])}); // doors: metres ahead of the middle
export const BUS_THING = Object.freeze({name: "接駁車", text: "載旅客從航廈到停機位。旅客在登機梯靠妥、機門打開之後才下車。"});
export const PASSENGER = Object.freeze({name: "旅客", text: "一批一批下接駁車，走上登機梯排隊。每分鐘約十二人走進機門。"});

/** The steps as they are modelled, STAIRS_STEPS in scripts/ground/vehicles-at-doors.mjs: metres, `top` ahead of the middle of the vehicle. */
export const STEPS = Object.freeze({top: 2.2, floor: 3.42, rise: .18, run: .3, count: 19});
// The first of them is as high as the platform.
const TOP_Z = STAIRS_Z - STEPS.top + STEPS.run, SLOPE = Math.hypot(STEPS.rise, STEPS.run), INSIDE = .78; // metres of way for each step; where somebody is on board
/** The body goes up evenly, along the line through the middle of each step; there its height is that of the step. The feet: climb() in scripts/ground/poses.mjs. */
export function bodyHeight(z) {
  const down = (z - TOP_Z) / STEPS.run + .5;  // steps from the platform down to here
  return STEPS.floor - Math.min(STEPS.count, Math.max(0, down)) * STEPS.rise;
}
const PLATFORM = TOP_Z - STEPS.run / 2 - INSIDE;
/** Metres from the inside of the cabin to the foot of the stairs. */
export const STAIRS_LENGTH = PLATFORM + STEPS.count * SLOPE;
const FOOT_Z = INSIDE + PLATFORM + STEPS.count * STEPS.run, BUS_SIDE = BUS.z - BUS.size[1] / 2;
/** Over the apron, from the foot of the stairs outwards to each door of the bus; it begins inside the bus. */
const WAYS = BUS.doors.map(ahead => makePath([[AT_DOOR_X, FOOT_Z, 90], [AT_DOOR_X, FOOT_Z + 7.5, 90], [BUS.x + ahead, BUS_SIDE + .7, 90]]));
const SHORTEST = Math.min(...WAYS.map(way => way.total));

// The queue: two on the platform, then one on every third step, then on the apron. Left and right in turn.
const ON_PLATFORM = [0, 1.9, 2.85], EVERY = 3, ON_APRON = .85;
/** Metres left to go at this place of the queue; 0: inside. */
export function placeInQueue(place) {
  if (place < ON_PLATFORM.length) return ON_PLATFORM[place];
  const step = 1 + (place - ON_PLATFORM.length) * EVERY;
  return step <= STEPS.count ? PLATFORM + step * SLOPE : STAIRS_LENGTH + ((step - STEPS.count) / EVERY) * ON_APRON;
}
const MOVES = 1.7, WAVE = .2;                // s: moving up by one place; each starts a little after the one before
const PACE = 1.2, CLIMBS = .62;              // m/s, on the level and on the stairs
/** As many as can be on the way at the same time: this many are drawn. */
export const PASSENGERS_SHOWN = MOST_ON_THE_WAY;

/** Metres left to go in the queue for somebody who comes in after so many seconds. */
export function leftInQueue(seconds) {
  if (seconds < 1e-6) return 0;
  const place = Math.ceil(seconds / PASSENGER_SECONDS - 1e-9), gone = place * PASSENGER_SECONDS - seconds; // seconds since the queue began to move
  const share = travelled(Math.min(1, Math.max(0, gone - Math.min(place * WAVE, PASSENGER_SECONDS - MOVES)) / MOVES)), from = placeInQueue(place);
  return from + (placeInQueue(place - 1) - from) * share;
}
/** The same for somebody who left the bus so many seconds ago and whom nobody holds up. */
function leftFreely(seconds, way) {
  const pace = PACE * way.total / SHORTEST, walks = way.total / pace;  // from both doors they arrive together
  if (seconds < walks) return STAIRS_LENGTH + way.total - seconds * pace;
  return Math.max(0, STAIRS_LENGTH - Math.min(seconds - walks, STEPS.count * SLOPE / CLIMBS) * CLIMBS - Math.max(0, seconds - walks - STEPS.count * SLOPE / CLIMBS) * PACE);
}
/** Metres that this person still has to go after so many seconds of boarding. */
export const leftToGo = (person, seconds) => Math.max(leftInQueue(inAt(person) - seconds), leftFreely(seconds - outAt(person), WAYS[person % WAYS.length]));
/** The doors of the bus are open as long as somebody gets off. */
export function busOpen(stay) {
  if (stay?.phase !== "active") return false;
  const last = (stay.amount || Infinity) - 1, seconds = stay.progress * phaseSeconds(SERVICE, stay);
  return seconds > 1 && (last === Infinity || seconds < outAt(last) + 3);
}

// ---- what somebody looks like: a number that stays the same for the same person
const pick = (person, what) => {
  let h = Math.imul(person + 1, 374761393) ^ Math.imul(what + 1, 668265263);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
};
export const NOTHING = 0, TROLLEY = 1, BACKPACK = 2;
/** Colours as 0 to 1 of red, green and blue in sRGB: what people in the streets wear, muted. */
export const PALETTE = Object.freeze({
  skin: [[.87, .7, .58], [.8, .62, .48], [.72, .53, .4], [.91, .76, .66], [.5, .35, .26]],
  hair: [[.07, .06, .06], [.12, .09, .07], [.2, .14, .1], [.45, .43, .42], [.09, .08, .1]],
  top: [[.2, .25, .34], [.55, .18, .17], [.78, .76, .7], [.2, .34, .3], [.35, .35, .37], [.8, .62, .3], [.42, .53, .66], [.12, .12, .14], [.66, .5, .52], [.9, .9, .88]],
  legs: [[.15, .19, .28], [.1, .1, .12], [.47, .42, .34], [.28, .3, .33], [.24, .32, .45]],
  bag: [[.1, .11, .13], [.5, .14, .15], [.22, .33, .42], [.6, .6, .6], [.75, .55, .2]]
});
const PARTS = Object.keys(PALETTE);
/** {height, bag, colours: numbers of PALETTE in its order, lane: metres to the side}. height: 1 = 1.74 m. */
export function looksOf(person, out = {colours: []}) {
  const child = pick(person, 0) < .07, bag = pick(person, 1);
  out.height = child ? .68 + .14 * pick(person, 2) : .9 + .16 * pick(person, 2);
  out.bag = child ? NOTHING : bag < .45 ? TROLLEY : bag < .75 ? BACKPACK : NOTHING;
  out.lane = (pick(person, 3) - .5) * .5;
  PARTS.forEach((part, i) => {out.colours[i] = Math.floor(pick(person, 4 + i) * PALETTE[part].length);});
  return out;
}

/** What somebody does who waits: most look ahead, some look at their phone. */
const waitsAs = (person, bag) => bag !== TROLLEY && pick(person, 20) < .4 ? P.phone : [P.stand, P.shift, P.look][Math.floor(pick(person, 21) * 3)];

const spot = [0, 0, 0], LOOKS_BACK = .12;    // s: the pace now follows from where he was then
/**
 * Writes where person `index` of those that are drawn is now, as placePerson() of ground-crew-logic.mjs does, and in addition person: his or
 * her number among all, and lift: 0 while the trolley rolls, 1 while it is carried. s: as it is shown.
 */
export function placePassenger(index, s, out) {
  const stay = s.ground.services.boarding;
  out.visible = false;
  out.y = 0;
  if (stay?.phase !== "active") return out;
  const seconds = stay.progress * phaseSeconds(SERVICE, stay), next = Math.max(0, Math.floor((seconds - BOARDING_LEAD) / PASSENGER_SECONDS)); // the next to come in
  const person = next + ((index - next) % PASSENGERS_SHOWN + PASSENGERS_SHOWN) % PASSENGERS_SHOWN;
  if (person >= (stay.amount || Infinity) || person >= peopleOut(seconds)) return out;
  const left = leftToGo(person, seconds), way = WAYS[person % WAYS.length], {looks} = out.looks ? out : (out.looks = {colours: []}, out);
  looksOf(person, looks);
  out.visible = true;
  out.person = person;
  const onStairs = left > PLATFORM && left < STAIRS_LENGTH;
  if (left < STAIRS_LENGTH) {
    out.x = AT_DOOR_X;
    out.z = INSIDE + Math.min(left, PLATFORM) + Math.max(0, left - PLATFORM) / SLOPE * STEPS.run;
    out.y = bodyHeight(out.z);
    out.heading = 270;
  } else {
    way.at(left - STAIRS_LENGTH, spot);
    out.x = spot[0];
    out.z = spot[1];
    out.heading = spot[2] + 180;
  }
  // Two rows, each on the side of its own door, close together on the stairs and wider apart on the way there; through the door one by one.
  const apart = left < PLATFORM ? .27 * Math.min(1, left / 1.9) : .27 + .15 * travelled(Math.min(1, Math.max(0, left - STAIRS_LENGTH) / 4));
  const lane = (person % 2 ? -1 : 1) * apart + looks.lane * .25 * Math.min(1, left / 3), side = (out.heading + 90) * Math.PI / 180;
  out.x += Math.cos(side) * lane;
  out.z += Math.sin(side) * lane;
  out.lift = Math.min(1, Math.max(0, (STAIRS_LENGTH + 1 - left) / .8));
  const pace = (leftToGo(person, seconds - LOOKS_BACK) - left) / LOOKS_BACK, waits = waitsAs(person, looks.bag);
  if (pace < .02) hold(out, waits);
  else {
    if (onStairs) climbPose(out, (STAIRS_LENGTH - left) / SLOPE);
    else walkPose(out, STAIRS_LENGTH + way.total - left, looks.height);
    easeInto(out, waits, pace / .45);
  }
  return out;
}
