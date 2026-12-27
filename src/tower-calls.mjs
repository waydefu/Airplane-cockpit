// SPDX-License-Identifier: GPL-2.0-only
// What the crew and the tower say from the clearance to the take-off. Written for this project in standard phraseology and called
// 示意: no real exchange, invented squawk, no frequency. The real ones out of the news are only for chatter.mjs.
// scripts/build-atc.mjs --set tower renders the voices from here; tower-logic.mjs decides when each is heard.
import {ROLES} from "./atc.mjs";
import {FLIGHT} from "./flight-plan-logic.mjs";
import {weatherReport} from "./weather-logic.mjs";

export const TOWER_NOTICE = "合成語音，示意；依標準用語自撰，非真實塔台通話。應答機碼為虛構，不可用於航行。";
export const TOWER_FILE = "tower.json";
/** The voices are those of the demonstrations; the label says what this is. */
export const TOWER_ROLES = Object.freeze(Object.fromEntries(Object.entries(ROLES)
  .map(([role, {voice, label}]) => [role, Object.freeze({voice, label: label.replace("示範・", "示意・")})])));

const US = FLIGHT.callsign, {from, kt} = weatherReport("clear").wind, degrees = String(from).padStart(3, "0");
const line = (id, role, en, zh, wait) => Object.freeze({id, role, cues: Object.freeze([Object.freeze({en, zh})]), ...(wait && {wait})});
const READS_BACK = [.6, 1.4], ANSWERS = [2, 4]; // seconds, as in atc.mjs

/**
 * By exchange. ask: what the crew says when it begins to wait; answer: the permission, only once the aircraft has it, and
 * what the crew reads back. The tower gives the last one by itself. "take-off" is said in no other one.
 */
export const CALLS = Object.freeze({
  delivery: {ask: [], answer: [
    line("delivery-1", "pilot", `Songshan Delivery, ${US}, stand 88, information Alfa, request clearance to Taitung.`, `松山許可頒發，${US}，88 號停機位，已收到資訊 Alfa，請求前往台東的許可。`),
    line("delivery-2", "delivery", `${US}, cleared to Taitung, flight planned route, runway 10, squawk 2341.`, `${US}，許可前往台東，依飛航計畫航路，跑道 10，應答機 2341。`, ANSWERS),
    line("delivery-3", "pilot", `Cleared to Taitung, flight planned route, runway 10, squawk 2341, ${US}.`, `許可前往台東，依飛航計畫航路，跑道 10，應答機 2341，${US}。`, READS_BACK),
    line("delivery-4", "delivery", `${US}, readback correct.`, `${US}，複誦正確。`, READS_BACK)
  ]},
  pushback: {ask: [
    line("pushback-1", "pilot", `Songshan Ground, ${US}, stand 88, request push-back and start-up.`, `松山地面，${US}，88 號停機位，請求後推與開車。`)
  ], answer: [
    line("pushback-2", "ground", `${US}, push-back and start-up approved, facing west.`, `${US}，核准後推與開車，機頭朝西。`),
    line("pushback-3", "pilot", `Push-back and start-up approved, facing west, ${US}.`, `核准後推與開車，機頭朝西，${US}。`, READS_BACK)
  ]},
  taxi: {ask: [
    line("taxi-1", "pilot", `Songshan Ground, ${US}, request taxi.`, `松山地面，${US}，請求滑行。`)
  ], answer: [
    line("taxi-2", "ground", `${US}, taxi to holding point runway 10.`, `${US}，滑行到跑道 10 等待點。`),
    line("taxi-3", "pilot", `Taxi to holding point runway 10, ${US}.`, `滑行到跑道 10 等待點，${US}。`, READS_BACK)
  ]},
  lineUp: {ask: [
    line("lineup-1", "pilot", `Songshan Tower, ${US}, holding point runway 10, ready for departure.`, `松山塔台，${US}，在跑道 10 等待點，準備好離場。`)
  ], answer: [
    line("lineup-2", "tower", `${US}, runway 10, line up and wait.`, `${US}，跑道 10，進跑道等待。`),
    line("lineup-3", "pilot", `Runway 10, lining up and waiting, ${US}.`, `跑道 10，進跑道等待，${US}。`, READS_BACK)
  ]},
  takeoff: {ask: [], answer: [
    line("takeoff-1", "tower", `${US}, wind ${degrees} degrees, ${kt} knots, runway 10, cleared for take-off.`, `${US}，風向 ${degrees} 度，風速 ${kt} 節，跑道 10，許可起飛。`),
    line("takeoff-2", "pilot", `Runway 10, cleared for take-off, ${US}.`, `跑道 10，許可起飛，${US}。`, READS_BACK)
  ]}
});
/** The same for being handed on, which no stage of the departure waits for: see handover-logic.mjs. The real call names a frequency too; here nobody does. */
export const HANDOVERS = Object.freeze({
  toTower: {ask: [], answer: [
    line("totower-1", "ground", `${US}, contact Songshan Tower.`, `${US}，請聯絡松山塔台。`),
    line("totower-2", "pilot", `Songshan Tower, ${US}.`, `松山塔台，${US}。`, READS_BACK)
  ]},
  toApproach: {ask: [], answer: [
    line("toapproach-1", "tower", `${US}, contact Taipei Approach.`, `${US}，請聯絡台北近場台。`),
    line("toapproach-2", "pilot", `Taipei Approach, ${US}.`, `台北近場台，${US}。`, READS_BACK)
  ]}
});
export const TOWER_LINES = Object.freeze([...Object.values(CALLS), ...Object.values(HANDOVERS)].flatMap(({ask, answer}) => [...ask, ...answer]));
