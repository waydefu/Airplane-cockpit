// SPDX-License-Identifier: GPL-2.0-only
// What is being waited for, in the order that matters to the user, and the words of the small countdown in the corner and
// of the list behind it. Pure rules; wait-chip.mjs draws them. What goes on comes from procedures-logic.mjs, how long it
// takes from timing-logic.mjs, and the speed of time from time-view-logic.mjs.
import {engineRunning} from "./engine-logic.mjs";
import {SERVICES, serviceById} from "./ground-services.mjs";
import {irPhase, irSecondsLeft} from "./inertial-logic.mjs";
import {heldUp} from "./procedures-logic.mjs";
import {countdown} from "./timing-logic.mjs";

/** Short names: the chip is hardly wider than a thumb. Anything else keeps the words of its procedure. */
const NAMES = Object.freeze({
  apu: "APU", inertial: "慣導", engine1: "1 號引擎", engine2: "2 號引擎", power: "電源線", stairs: "登機梯", loadForward: "前貨艙",
  loadAft: "後貨艙", fuelling: "加油", catering: "空廚", boarding: "旅客登機", clearance: "淨空檢查"
});
const nameOf = ({id, text}) => NAMES[id] || text;
const TOO_SHORT = Object.freeze(["doors", "flaps"]); // done before anybody has read about them
const LEAST_SECONDS = 10;                            // the same for the end of something that nobody has seen yet
/** Real time holds while an engine starts, so there is nothing to hurry. */
const isEngine = id => id === "engine1" || id === "engine2";

/**
 * Out of runningProcedures(): [{id, name, time, left, share, canWait, waits, wanted}], first what the user waits for
 * (waiting: its id), then what the guide waits for (wanted), then what is ready soonest. known: ids that are shown
 * already; they stay until they are done. Without a known time it says so instead of guessing.
 */
export function going(running, {waiting = "", wanted = "", known = []} = {}) {
  const rank = ({id, left}) => id === waiting ? -2 : id === wanted ? -1 : left ?? Infinity;
  return running.filter(({id, left}) => !TOO_SHORT.includes(id) && (left === null || left >= LEAST_SECONDS || [...known, waiting, wanted].includes(id)))
    .map((thing, at) => ({thing, at, rank: rank(thing)})).sort((a, b) => a.rank === b.rank ? a.at - b.at : a.rank - b.rank)
    .map(({thing}) => ({
      id: thing.id, name: nameOf(thing), time: thing.left === null ? "進行中" : countdown(thing.left), left: thing.left, share: thing.share,
      canWait: !isEngine(thing.id), waits: thing.id === waiting, wanted: thing.id === wanted
    }));
}
/** Vehicles that do not get on without the user: [{id, name, reason}]. */
export const stuck = s => SERVICES.map(({id}) => ({id, name: NAMES[id], reason: heldUp(s, id)})).filter(({reason}) => reason);

/**
 * "" or what is said of something that has just gone from the list. Most of it can end without being done: the state has
 * to show that it is. A crew that is gone has left; whether it was sent away before the end, nobody knows any more.
 */
export function finishedText(s, id) {
  if (id === "apu") return s.apuAvailable ? "APU 好了" : s.apu.phase === "off" ? "APU 已停" : "";
  if (id === "inertial") {
    const used = [0, 1, 2].filter(i => s.ir[i]);
    return used.length && !irSecondsLeft(s) && used.every(i => ["nav", "att"].includes(irPhase(s, i))) ? "慣導好了" : "";
  }
  if (isEngine(id)) {
    const i = id === "engine1" ? 0 : 1;
    return engineRunning(s, i) ? NAMES[id] + "好了" : s.engines[i].phase === "off" && !s.engines[i].fault ? NAMES[id] + "已停" : "";
  }
  if (id === "clearance") return s.ground.startClearance ? "可以開車了" : "";
  const service = serviceById(id), stay = service && s.ground.services[id];
  if (!service) return "";
  if (!stay && id === "boarding") return s.load.aboard.passengers > 0 ? service.texts.done : "旅客登機已取消";
  if (!stay) return service.crew + "已離開";
  return service.stays && stay.phase === "active" ? NAMES[id] + "好了" : "";
}

/**
 * The countdown in the corner: {shown, name, time, more, tone, share, speed}. list: from going(); stuck: from stuck(); pace:
 * from paceOf(). ready: what the guide has waited for is done, a press leads on; news: something else is.
 * tone: "ready", "stuck" (only the user gets it on), "fast" or "". share: 0-1 or null. speed: "" in plain real time.
 */
export function chipView({list, stuck, pace, ready = "", news = ""}) {
  const others = list.length + stuck.length, plus = n => n > 0 ? "＋" + n : "", speed = pace.tone ? pace.speed : "";
  if (ready || news) return {shown: true, name: ready || news, time: ready ? "跳到下一個" : "", more: plus(others), tone: "ready", share: 1, speed};
  const [first] = list, tone = pace.tone === "fast" ? "fast" : "";
  if (first) return {shown: true, name: first.name, time: first.time, more: plus(others - 1), tone, share: first.share, speed};
  if (stuck.length) return {shown: true, name: stuck[0].name, time: "要你處理", more: plus(others - 1), tone: "stuck", share: null, speed};
  return {shown: speed !== "", name: "時間", time: "", more: "", tone, share: null, speed};
}
