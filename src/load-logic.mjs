// SPDX-License-Identifier: GPL-2.0-only
// What is to come on board at the stand and what is there already: passengers, bags, catering trolleys, fuel. The user chooses how
// many; how long a visit of the crew takes and what the aircraft weighs both follow from that. Pure rules.
//
// s.load = {wanted: {passengers, bags, trolleys, fuel}, aboard: {passengers, bagsForward, bagsAft, trolleys, fuel}, ended: {service: true}, again: {service: true}}
// wanted is a choice, aboard is what has really come in at this stand; only aboard counts for the weight. aboard.fuel is what the truck has
// brought; all the fuel on board is in s.fuel.
// ended: this service has done its work, or the user has sent it away; the guide does not ask for it again.
// again: more was chosen while that crew was leaving; once it has gone, the guide asks for it once more.
import {TANK_CAPACITY_KG, totalFuel} from "./fuel-logic.mjs";
import {TIMES} from "./timing-logic.mjs";

// Standard masses, 示意: an adult with hand baggage and a checked bag on a domestic flight, see REFERENCES 16.
export const PASSENGER_KG = 84, BAG_KG = 11;
/** least, most, step: what the user may choose; usual: without a choice; kg: of one. */
export const LOADS = Object.freeze({
  passengers: {label: "預定旅客", unit: "人", least: 12, most: 180, step: 12, usual: 144, kg: PASSENGER_KG},
  bags: {label: "預定行李", unit: "件", least: 12, most: 216, step: 12, usual: 144, kg: BAG_KG},
  trolleys: {label: "預定餐車", unit: "台", least: 1, most: 11, step: 1, usual: 4, kg: 0}, // full ones for empty ones: no weight, 示意
  fuel: {label: "預定加油", unit: "公斤", least: 500, most: 12000, step: 500, usual: 5000, kg: 1}
});
export const LOAD_IDS = Object.freeze(Object.keys(LOADS));
/** kg, 示意: empty (OpenAP) with the crew, without passengers, bags and fuel. */
export const EMPTY_KG = 44320;
/** kg: the greatest take-off weight of the A320neo, EASA type certificate data sheet A.064. */
export const GREATEST_KG = 79000;

const usual = () => Object.fromEntries(LOAD_IDS.map(id => [id, LOADS[id].usual]));
export const initialLoad = () => ({wanted: usual(), aboard: {passengers: 0, bagsForward: 0, bagsAft: 0, trolleys: 0, fuel: 0}, ended: {}, again: {}});
/** The forward hold takes three parts of seven, as the containers of the time table: 3 in front, 4 behind. */
const FORWARD = TIMES.cargoForwardContainers.value / (TIMES.cargoForwardContainers.value + TIMES.cargoAftContainers.value);
const forward = bags => Math.round(bags * FORWARD);
const usualAboard = () => ({passengers: LOADS.passengers.usual, bagsForward: forward(LOADS.bags.usual), bagsAft: LOADS.bags.usual - forward(LOADS.bags.usual), trolleys: LOADS.trolleys.usual, fuel: 0});
/** Everybody and everything of an ordinary flight is on board: for an aircraft that does not begin at the stand. */
export function boardAll(s) {
  s.load = {wanted: usual(), aboard: usualAboard(), ended: Object.fromEntries(Object.keys(TASKS).map(id => [id, true])), again: {}};
  return s;
}

export const bagsAboard = s => s.load.aboard.bagsForward + s.load.aboard.bagsAft;
/** kg: so many people and bags. */
export const payloadOf = (passengers, bags) => passengers * PASSENGER_KG + bags * BAG_KG;
export const USUAL_PAYLOAD_KG = payloadOf(LOADS.passengers.usual, LOADS.bags.usual);
/** kg: people and bags that are really on board. */
export const payloadKg = s => payloadOf(s.load.aboard.passengers, bagsAboard(s));

/** kg the aircraft will weigh once all that is chosen has come in, without the fuel that is still to come. */
const comesTo = s => EMPTY_KG + payloadOf(Math.max(s.load.wanted.passengers, s.load.aboard.passengers), Math.max(s.load.wanted.bags, bagsAboard(s))) + totalFuel(s);
const fuelMissing = s => Math.max(0, s.load.wanted.fuel - s.load.aboard.fuel);
const fuelToCome = s => s.load.ended.fuelling && !s.load.again.fuelling ? 0 : fuelMissing(s);
const FULL_KG = TANK_CAPACITY_KG.reduce((sum, limit) => sum + limit, 0);
/** The tanks are full to the last kg or two. */
export const tanksFull = s => totalFuel(s) > FULL_KG - 1;
const roomInTanks = s => tanksFull(s) ? 0 : FULL_KG - totalFuel(s);
/** kg of fuel that may still come without getting too heavy. */
export const roomForFuel = s => Math.max(0, GREATEST_KG - comesTo(s));

/** The most that may be chosen now: the limit of the table, or less where the aircraft would get too heavy. */
export function mostOf(s, id) {
  const {most, least, step, kg} = LOADS[id];
  if (!kg) return most;
  const room = id === "fuel" ? roomForFuel(s) - fuelMissing(s) : roomForFuel(s) - fuelToCome(s);
  const allowed = s.load.wanted[id] + Math.floor(room / kg / step) * step;
  return Math.max(least, Math.min(most, allowed));
}
/** Told to end, but those who are on their way still come in: how many are on board is only known afterwards. */
const stillComing = (s, id) => Object.keys(TASKS).some(one => {const stay = s.ground.services[one]; return TASKS[one].load === id && stay?.phase === "active" && stay.next !== "leaving";});
/** The least that may be chosen now: the limit of the table, or more where so much is on board already. Each hold keeps what it has. */
export function leastOf(s, id) {
  if (stillComing(s, id)) return s.load.wanted[id];
  const {least, most, step} = LOADS[id], {passengers, bagsForward, bagsAft, trolleys, fuel} = s.load.aboard;
  const holds = {passengers: n => n >= passengers, bags: n => forward(n) >= bagsForward && n - forward(n) >= bagsAft, trolleys: n => n >= trolleys, fuel: n => n >= fuel}[id];
  let allowed = least;
  while (allowed < most && !holds(allowed)) allowed += step;
  return allowed;
}
/** This visit brings nothing more: the crew leaves, or has been told to. */
const isOver = (s, one) => {const stay = s.ground.services[one]; return s.load.ended[one] || stay.cancel || stay.phase === "leaving" || stay.next === "leaving";};
/** The crew is at work with this number, so it stays as it is. */
export const isLoading = (s, id) => Object.keys(TASKS).some(one => TASKS[one].load === id && s.ground.services[one] && !isOver(s, one));
/** One press on + or -. Returns the sentence shown to the user. */
export function changeLoad(s, id, direction) {
  const {label, unit, step} = LOADS[id], now = s.load.wanted[id], most = mostOf(s, id), least = leastOf(s, id);
  if (isLoading(s, id)) return label + "：地勤已經照 " + amountText(id, now) + "在做，做完才能改";
  if (direction < 0 && stillComing(s, id)) return label + "：最後一批還在路上，都到了才能減少";
  const next = Math.min(Math.max(now + direction * step, least), Math.max(most, least));
  if (direction > 0 && next <= now) return label + (now >= LOADS[id].most ? "：最多 " : "：再多就超過最大起飛重量，最多 ") + now.toLocaleString("en-US") + " " + unit;
  s.load.wanted[id] = next;
  if (direction < 0 && next >= now) return label + "：最少 " + amountText(id, next) + (least > LOADS[id].least ? "，" + THERE[id] + amountText(id, aboardOf(s, id)) : "");
  if (direction > 0) for (const task of Object.keys(TASKS)) if (TASKS[task].load === id && TASKS[task].open(s) > 0) {
    if (s.ground.services[task]) s.load.again[task] = true;
    else delete s.load.ended[task];
  }
  return label + " → " + amountText(id, next);
}
const THERE = {passengers: "機上已經有 ", bags: "已經裝了 ", trolleys: "已經換了 ", fuel: "已經加了 "};
const aboardOf = (s, id) => id === "bags" ? bagsAboard(s) : s.load.aboard[id];
export const amountText = (id, amount) => Math.floor(amount).toLocaleString("en-US") + " " + LOADS[id].unit;

/** So many of what was chosen have not come: true also when nobody is going to bring them any more. */
export const isShort = (s, id) => Object.values(TASKS).some(task => task.load === id && task.open(s) > 0);

const PER_BAG = BAG_KG / TIMES.bulkLoadRate.value * 60;   // s
const PER_PASSENGER = 60 / TIMES.boardingRate.value;
const KG_PER_SECOND = 5000 / TIMES.fuelWork.value;
/** Seconds between two bags on the belt, and between two passengers at the door. */
export const BAG_SECONDS = PER_BAG, PASSENGER_SECONDS = PER_PASSENGER;
const counted = place => ({
  add: (s, amount) => {s.load.aboard[place] += amount;}, round: s => {s.load.aboard[place] = Math.round(s.load.aboard[place]);}
});
const hold = (place, share) => ({
  load: "bags", each: PER_BAG,
  open: s => Math.max(0, share(s.load.wanted.bags) - s.load.aboard[place]), ...counted(place)
});
/**
 * What each service brings. load: the choice that it serves; each: seconds for one; open(s): how many are still to come;
 * add(s, amount): that many have come in; round(s): at the end, after many small steps.
 */
export const TASKS = Object.freeze({
  boarding: {
    load: "passengers", each: PER_PASSENGER, open: s => Math.max(0, s.load.wanted.passengers - s.load.aboard.passengers), ...counted("passengers")
  },
  loadForward: hold("bagsForward", forward),
  loadAft: hold("bagsAft", bags => bags - forward(bags)),
  catering: {load: "trolleys", each: TIMES.cateringTrolley.value, open: s => Math.max(0, s.load.wanted.trolleys - s.load.aboard.trolleys), ...counted("trolleys")},
  fuelling: {load: "fuel", each: 1 / KG_PER_SECOND, open: s => Math.min(fuelMissing(s), roomForFuel(s), roomInTanks(s)), ...counted("fuel")}
});

/** Its crew brings what is still missing: it is there or will be called, and nobody has sent it away. */
const willBring = (s, one) => !!s.load.again[one] || !s.load.ended[one] && !(s.ground.services[one] && isOver(s, one));
const toCome = (s, id) => Object.keys(TASKS).filter(one => TASKS[one].load === id && willBring(s, one)).reduce((sum, one) => sum + TASKS[one].open(s), 0);
/** kg that are planned and not on board yet: {payload, fuel}. */
export const kgToCome = s => ({payload: payloadOf(toCome(s, "passengers"), toCome(s, "bags")), fuel: toCome(s, "fuel")});
