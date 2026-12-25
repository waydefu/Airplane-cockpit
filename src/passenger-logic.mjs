// SPDX-License-Identifier: GPL-2.0-only
// The passengers on their way from the bus up the stairs to the left front door: who is where, how they walk and what they look
// like. Pure rules, no three.js. Everything follows from how far the visit "boarding" has got (ground-services.mjs), so the
// picture and the number on board never disagree. Bus, way and clothes are our own arrangement, 示意.
//
// Everybody comes in PASSENGER_SECONDS after the one before. Close to the door they stand in a queue that moves up by one place
// each time; before that they walk. "Left to go" is the way that still lies before somebody, in metres.
import {VEHICLES} from "./ground-layout.mjs";
import {POSES, walkPose} from "./ground-crew-logic.mjs";
import {makePath, travelled} from "./ground-path-logic.mjs";
import {serviceById} from "./ground-services.mjs";
import {phaseSeconds} from "./ground-time-logic.mjs";
import {PASSENGER_SECONDS} from "./load-logic.mjs";

const SERVICE = serviceById("boarding"), [AT_DOOR_X, STAIRS_Z] = VEHICLES.stairs.path.at(-1);
/** The bus waits left of the stand for as long as the aircraft is there. Middle, length, width, height; heading 0 = facing aft. */
export const BUS = Object.freeze({x: .4, z: 30, heading: 0, raise: 0, size: Object.freeze([12.6, 2.9, 3]), doors: Object.freeze([3.4, -2.8])}); // doors: metres ahead of the middle
export const BUS_THING = Object.freeze({name: "接駁車", text: "載旅客從航廈到停機位。旅客在登機梯靠妥、機門打開之後才下車。"});
export const PASSENGER = Object.freeze({name: "旅客", text: "從接駁車走上登機梯。每分鐘約十二人走進機門。"});

/** The steps as they are modelled, STAIRS_STEPS in scripts/ground/vehicles-at-doors.mjs: metres, `top` ahead of the middle of the vehicle. */
export const STEPS = Object.freeze({top: 2.2, floor: 3.42, rise: .18, run: .3, count: 19});
// The first of them is as high as the platform.
const TOP_Z = STAIRS_Z - STEPS.top + STEPS.run, SLOPE = Math.hypot(STEPS.rise, STEPS.run); // metres of way for each step
/** The way over the stairs from the inside of the cabin outwards: [z, height above the apron] of the line that the steps follow. */
const STAIRS = [[.78, STEPS.floor], [TOP_Z, STEPS.floor], [TOP_Z + STEPS.run * (STEPS.count - 1), STEPS.rise]];
const LENGTHS = STAIRS.slice(1).map(([z, y], i) => Math.hypot(z - STAIRS[i][0], y - STAIRS[i][1]));
const LIFTS = .45;                           // share of a step on which the feet stay before they come up to the next one
/** Height of the feet above the apron: on a step, never in it. `z` as in the frame of the stand. */
export function stepHeight(z) {
  const down = (z - TOP_Z) / STEPS.run;     // steps from the platform down to here
  if (down <= 0) return STEPS.floor;
  const step = Math.ceil(down - 1e-9), up = Math.max(0, step - down - LIFTS) / (1 - LIFTS), {rise, floor, count} = STEPS;
  return step > count ? 0 : (step === count ? 0 : floor - step * rise) + rise * up * up * (3 - 2 * up);
}
/** Metres from the inside of the cabin to the foot of the stairs. */
export const STAIRS_LENGTH = LENGTHS.reduce((sum, length) => sum + length, 0);
const FOOT_Z = STAIRS.at(-1)[0], BUS_SIDE = BUS.z - BUS.size[1] / 2;
/** Over the apron, from the foot of the stairs outwards to each door of the bus; it begins inside the bus. */
const WAYS = BUS.doors.map(ahead => makePath([[AT_DOOR_X, FOOT_Z, 90], [AT_DOOR_X, FOOT_Z + 7.5, 90], [BUS.x + ahead, BUS_SIDE + .7, 90]]));

const PLACES = 8, GAP = 5 * SLOPE;           // the queue, metres between two people: five steps, so that everybody stands on one
const STEP_SECONDS = 2.5, WAVE = .16;        // moving up by one place; each starts a little after the one before
const PACE = 1.25;                           // m/s
const QUEUE = PLACES * GAP, QUEUE_SECONDS = PLACES * PASSENGER_SECONDS;
/** As many as can be on the way at the same time: this many are drawn. */
export const PASSENGERS_SHOWN = Math.ceil(SERVICE.lead / PASSENGER_SECONDS) + 1;

/** Metres left to go for somebody who comes in after so many seconds. */
export function leftToGo(seconds) {
  if (seconds <= 0) return 0;
  if (seconds > QUEUE_SECONDS) return QUEUE + (seconds - QUEUE_SECONDS) * PACE;
  const place = Math.ceil(seconds / PASSENGER_SECONDS - 1e-9), gone = place * PASSENGER_SECONDS - seconds; // seconds since the queue began to move
  return (place - travelled(Math.min(1, Math.max(0, gone - place * WAVE) / STEP_SECONDS))) * GAP;
}
/** Is the queue standing for somebody who comes in after so many seconds? */
function stands(seconds) {
  if (seconds > QUEUE_SECONDS) return false;
  const place = Math.ceil(seconds / PASSENGER_SECONDS - 1e-9), gone = place * PASSENGER_SECONDS - seconds - place * WAVE;
  return gone <= 0 || gone >= STEP_SECONDS;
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

const spot = [0, 0, 0], STAND = POSES.indexOf("stand"), SHIFT = POSES.indexOf("shift");
/**
 * Writes where person `index` of those that are drawn is now, as placePerson() of ground-crew-logic.mjs does, and in addition person: his or
 * her number among all, and lift: 0 while the trolley rolls, 1 while it is carried. s: as it is shown.
 */
export function placePassenger(index, s, out) {
  const stay = s.ground.services.boarding;
  out.visible = false;
  out.y = 0;
  if (stay?.phase !== "active") return out;
  const seconds = stay.progress * phaseSeconds(SERVICE, stay), next = Math.max(0, Math.floor((seconds - SERVICE.lead) / PASSENGER_SECONDS)); // the next to come in
  const person = next + ((index - next) % PASSENGERS_SHOWN + PASSENGERS_SHOWN) % PASSENGERS_SHOWN;
  const comesIn = SERVICE.lead + (person + 1) * PASSENGER_SECONDS - seconds, left = leftToGo(comesIn), way = WAYS[person % WAYS.length];
  if (person >= (stay.amount || Infinity) || comesIn <= 0 || left >= STAIRS_LENGTH + way.total) return out;
  looksOf(person, out.looks ||= {colours: []});
  out.visible = true;
  out.person = person;
  if (left < STAIRS_LENGTH) {
    let rest = left, i = 0;
    while (i < LENGTHS.length - 1 && rest > LENGTHS[i]) rest -= LENGTHS[i++];
    const share = rest / LENGTHS[i], [z0] = STAIRS[i], [z1] = STAIRS[i + 1];
    out.x = AT_DOOR_X;
    out.z = z0 + (z1 - z0) * share;
    out.y = stepHeight(out.z);
    out.heading = 270;
  } else {
    way.at(left - STAIRS_LENGTH, spot);
    out.x = spot[0];
    out.z = spot[1];
    out.y = stepHeight(out.z); // the last metres to the lowest step
    out.heading = spot[2] + 180;
  }
  const side = (out.heading + 90) * Math.PI / 180;
  out.x += Math.cos(side) * out.looks.lane;
  out.z += Math.sin(side) * out.looks.lane;
  out.lift = Math.min(1, Math.max(0, (STAIRS_LENGTH + 1 - left) / .8));
  if (stands(comesIn)) {
    out.a = out.b = person % 3 ? STAND : SHIFT;
    out.mix = 0;
  } else walkPose(out, STAIRS_LENGTH + way.total - left, out.looks.height);
  return out;
}
