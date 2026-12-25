// SPDX-License-Identifier: GPL-2.0-only
// What is to come on board at the stand and what is there already: passengers, bags, catering trolleys, fuel. The user chooses how
// many; how long a visit of the crew takes and what the aircraft weighs both follow from that. Pure rules.
//
// s.load = {wanted: {passengers, bags, trolleys, fuel}, aboard: {passengers, bagsForward, bagsAft}, ended: {service: true}}
// wanted is a choice, aboard is what has really come in; only aboard counts for the weight. The fuel on board is in s.fuel.
// ended: this service has done its work, or the user has sent it away; the guide does not ask for it again.
import {TANK_CAPACITY_KG, totalFuel} from "./fuel-logic.mjs";
import {TIMES} from "./timing-logic.mjs";

// Standard masses, 示意: an adult with hand baggage and a checked bag on a domestic flight, see REFERENCES 16.
export const PASSENGER_KG = 84, BAG_KG = 11;
/** least, most, step: what the user may choose; usual: without a choice; kg: of one. */
export const LOADS = Object.freeze({
  passengers: {label: "旅客人數", unit: "人", least: 12, most: 180, step: 12, usual: 144, kg: PASSENGER_KG},
  bags: {label: "行李件數", unit: "件", least: 12, most: 216, step: 12, usual: 144, kg: BAG_KG},
  trolleys: {label: "餐車台數", unit: "台", least: 1, most: 11, step: 1, usual: 4, kg: 0}, // full ones for empty ones: no weight, 示意
  fuel: {label: "加油量", unit: "公斤", least: 500, most: 12000, step: 500, usual: 5000, kg: 1}
});
export const LOAD_IDS = Object.freeze(Object.keys(LOADS));
/** kg, 示意: empty (OpenAP) with the crew, without passengers, bags and fuel. */
export const EMPTY_KG = 44320;
/** kg: the greatest take-off weight of the A320neo, EASA type certificate data sheet A.064. */
export const GREATEST_KG = 79000;

const usual = () => Object.fromEntries(LOAD_IDS.map(id => [id, LOADS[id].usual]));
export const initialLoad = () => ({wanted: usual(), aboard: {passengers: 0, bagsForward: 0, bagsAft: 0}, ended: {}});
/** The forward hold takes three parts of seven, as the containers of the time table: 3 in front, 4 behind. */
const FORWARD = TIMES.cargoForwardContainers.value / (TIMES.cargoForwardContainers.value + TIMES.cargoAftContainers.value);
const forward = bags => Math.round(bags * FORWARD);
const usualAboard = () => ({passengers: LOADS.passengers.usual, bagsForward: forward(LOADS.bags.usual), bagsAft: LOADS.bags.usual - forward(LOADS.bags.usual)});
/** Everybody and everything of an ordinary flight is on board: for an aircraft that does not begin at the stand. */
export function boardAll(s) {
  s.load = {wanted: usual(), aboard: usualAboard(), ended: Object.fromEntries(Object.keys(TASKS).map(id => [id, true]))};
  return s;
}

export const bagsAboard = s => s.load.aboard.bagsForward + s.load.aboard.bagsAft;
const payload = (passengers, bags) => passengers * PASSENGER_KG + bags * BAG_KG;
export const USUAL_PAYLOAD_KG = payload(LOADS.passengers.usual, LOADS.bags.usual);
/** kg: people and bags that are really on board. */
export const payloadKg = s => payload(s.load.aboard.passengers, bagsAboard(s));

/** kg the aircraft will weigh once all that is chosen has come in, without the fuel that is still to come. */
const comesTo = s => EMPTY_KG + payload(Math.max(s.load.wanted.passengers, s.load.aboard.passengers), Math.max(s.load.wanted.bags, bagsAboard(s))) + totalFuel(s);
const fuelToCome = s => s.load.ended.fuelling ? 0 : s.load.wanted.fuel;
const FULL_KG = TANK_CAPACITY_KG.reduce((sum, limit) => sum + limit, 0);
/** The tanks are full to the last kg or two. */
export const tanksFull = s => totalFuel(s) > FULL_KG - 1;
const roomInTanks = s => tanksFull(s) ? 0 : FULL_KG - totalFuel(s);
/** kg of fuel that may still come without getting too heavy. */
const roomForFuel = s => Math.max(0, GREATEST_KG - comesTo(s));

/** The most that may be chosen now: the limit of the table, or less where the aircraft would get too heavy. */
export function mostOf(s, id) {
  const {most, least, step, kg} = LOADS[id];
  if (!kg) return most;
  const room = id === "fuel" ? roomForFuel(s) - s.load.wanted.fuel : roomForFuel(s) - fuelToCome(s);
  const allowed = s.load.wanted[id] + Math.floor(room / kg / step) * step;
  return Math.max(least, Math.min(most, allowed));
}
/** The crew is at work with this number, so it stays as it is. */
export const isLoading = (s, id) => Object.keys(TASKS).some(one => TASKS[one].load === id && s.ground.services[one] && !s.load.ended[one]);
/** One press on + or -. Returns the sentence shown to the user. */
export function changeLoad(s, id, direction) {
  const {label, unit, least, step} = LOADS[id], now = s.load.wanted[id], most = mostOf(s, id);
  if (isLoading(s, id)) return label + "：地勤已經照 " + amountText(id, now) + "在做，做完才能改";
  const next = Math.min(Math.max(now + direction * step, least), Math.max(most, least));
  if (direction > 0 && next <= now) return label + (now >= LOADS[id].most ? "：最多 " : "：再多就超過最大起飛重量，最多 ") + now.toLocaleString("en-US") + " " + unit;
  if (direction < 0 && next >= now) return label + "：最少 " + now + " " + unit;
  s.load.wanted[id] = next;
  if (direction > 0) for (const task of Object.keys(TASKS)) if (TASKS[task].load === id && TASKS[task].open(s) > 0) delete s.load.ended[task];
  return label + " → " + amountText(id, next);
}
export const amountText = (id, amount) => Math.floor(amount).toLocaleString("en-US") + " " + LOADS[id].unit;

const PER_BAG = BAG_KG / TIMES.bulkLoadRate.value * 60;   // s
const PER_PASSENGER = 60 / TIMES.boardingRate.value;
const KG_PER_SECOND = 5000 / TIMES.fuelWork.value;
/** Seconds between two bags on the belt, and between two passengers at the door. */
export const BAG_SECONDS = PER_BAG, PASSENGER_SECONDS = PER_PASSENGER;
const hold = (place, share) => ({
  load: "bags", each: PER_BAG,
  open: s => Math.max(0, share(s.load.wanted.bags) - s.load.aboard[place]),
  add: (s, amount) => {s.load.aboard[place] += amount;}, round: s => {s.load.aboard[place] = Math.round(s.load.aboard[place]);}
});
/**
 * What each service brings. load: the choice that it serves; each: seconds for one; open(s): how many are still to come;
 * add(s, amount): that many have come in; round(s): at the end, after many small steps.
 */
export const TASKS = Object.freeze({
  boarding: {
    load: "passengers", each: PER_PASSENGER, open: s => Math.max(0, s.load.wanted.passengers - s.load.aboard.passengers),
    add: (s, amount) => {s.load.aboard.passengers += amount;}, round: s => {s.load.aboard.passengers = Math.round(s.load.aboard.passengers);}
  },
  loadForward: hold("bagsForward", forward),
  loadAft: hold("bagsAft", bags => bags - forward(bags)),
  catering: {load: "trolleys", each: TIMES.cateringTrolley.value, open: s => s.load.wanted.trolleys},
  fuelling: {load: "fuel", each: 1 / KG_PER_SECOND, open: s => Math.min(s.load.wanted.fuel, roomForFuel(s), roomInTanks(s))}
});
