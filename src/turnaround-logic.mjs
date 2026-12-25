// SPDX-License-Identifier: GPL-2.0-only
// The loading of the aircraft as a whole, for the guide, the tablet and the departure: whom to call, who is still at work and how far. Pure rules.
// The services are run by ground-logic.mjs, the numbers come from load-logic.mjs. Whoever has been sent away is not asked for again.
import {PURSER} from "./departure-texts.mjs";
import {engineTurning} from "./engine-logic.mjs";
import {SERVICES, serviceById} from "./ground-services.mjs";
import {broughtIn, secondsLeft} from "./ground-time-logic.mjs";
import {LOADS, TASKS} from "./load-logic.mjs";

/** In the order in which the guide calls them, after the stairs: that of the panel, so that it goes down the list once. The passengers are the last. */
export const LOADING = Object.freeze(SERVICES.map(({id}) => id).filter(id => TASKS[id]));
const SHORT = Object.freeze({fuelling: "加油", loadForward: "前艙行李", loadAft: "後艙行李", catering: "餐車", boarding: "旅客"});

const isOpen = (s, id) => !s.load.ended[id] && TASKS[id].open(s) > 0;
const goes = stay => !stay || stay.phase === "leaving" || stay.next === "leaving";
/** Nobody can come up: the stairs are not there, or leave. */
export const noStairs = s => goes(s.ground.services.stairs);
/** The services that the user has neither called nor sent away: ids, stairs first if the passengers need them. Nobody may come to a turning engine. */
export function toCall(s) {
  if (engineTurning(s, 0) || engineTurning(s, 1)) return [];
  const {services} = s.ground, missing = LOADING.filter(id => isOpen(s, id) && !services[id]);
  const {boarding} = services, comes = boarding ? boarding.phase === "arriving" || boarding.next === "arriving" || boarding.next === "active" : missing.includes("boarding");
  return comes && noStairs(s) ? ["stairs", ...missing] : missing;
}
/** The purser asks whether the passengers may come: the stairs are there, and nobody has answered yet. */
export const asksToBoard = s => s.ground.services.stairs?.phase === "active" && toCall(s).includes("boarding");
export const PURSER_ASKS = "座艙長：「" + PURSER.mayBoard + "」";
/** Everybody has come and sits: the purser asks whether the doors may be shut. */
export const seated = s => s.load.aboard.passengers > 0 && !!s.load.ended.boarding && !s.ground.services.boarding;
export const PURSER_CLOSES = "座艙長：「" + PURSER.mayClose + "」";
export const asksToClose = s => s.departure.stage === "parked" && seated(s);
/** Those who still bring something, the slowest first. The passengers who have come in count until they sit. */
export const atWork = s => LOADING.filter(id => s.ground.services[id] && (id === "boarding" && s.ground.services[id].docked || !s.load.ended[id]))
  .map(id => [id, secondsLeft(s, serviceById(id), s.ground.services[id])]).sort((a, b) => b[1] - a[1]).map(([id]) => id);

/** "56／144": how many of this visit have come in; "" when that says nothing. */
export function countText(s, id) {
  const stay = s.ground.services[id];
  if (!stay?.amount || stay.phase !== "active") return "";
  const {kg, step, unit} = LOADS[TASKS[id].load], tell = amount => Math.floor(amount + 1e-6).toLocaleString("en-US");
  const came = broughtIn(serviceById(id), stay);
  return tell(kg === 1 ? Math.floor(came / step * 5) * step / 5 : came) + "／" + tell(stay.amount) + (kg === 1 ? " " + unit : "");
}
/** One of those at work in a few words: 旅客 56／144. */
function workText(s, id) {
  const stay = s.ground.services[id];
  if (stay.phase === "active") return SHORT[id] + " " + countText(s, id);
  if (stay.phase === "leaving") return SHORT[id] + (id === "boarding" ? "入座中" : "收尾中");
  return SHORT[id] + (stay.wait && !stay.wait.includes("通過") ? "（" + stay.wait + "）" : "準備中");
}
export const workingText = s => atWork(s).map(id => workText(s, id)).join("、");
/** Fuel is still to come or flows: the APU is started and the seat belt signs are switched on after it. */
export const fuelToCome = s => toCall(s).includes("fuelling") || !!s.load.again.fuelling || atWork(s).includes("fuelling");
/** What the guide waits for before it lets the passengers come: {id, text} of a service, or null. First the fuel, then the people, as usual. */
export function boardingAfter(s) {
  if (toCall(s)[0] !== "boarding") return null;
  if (atWork(s).includes("fuelling")) return {id: "fuelling", text: "先加油，再請旅客登機：" + workText(s, "fuelling")};
  return asksToBoard(s) ? null : {id: "stairs", text: "等待登機梯靠妥，座艙長會問可不可以登機"};
}
