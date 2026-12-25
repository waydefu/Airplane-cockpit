// SPDX-License-Identifier: GPL-2.0-only
// The checklists that the first officer reads on the way: before the start, after it and before the take-off. This demonstration's own short lists, 示意.
// The user answers with one press and is held to what the aircraft really does; what does not match is named. Nothing waits for them: the
// departure goes on by itself, and the rest of a list can be left to the first officer. Pure rules; the state is s.departure.check.
import {startLeft} from "./departure-logic.mjs";
import {FLAP_POSITIONS, flapsInPlace, slatsInPlace} from "./flight-controls-logic.mjs";
import {checkItem} from "./tablet-checklist-logic.mjs";

/** An item that the tablet has as well: its state is judged in one place. */
const shared = (id, answer, name) => {const {label, done, now, go} = checkItem(id); return Object.freeze({id, name: name || label, answer, done, now, go});};
const FLAPS = Object.freeze({id: "flaps", name: "襟翼", answer: "已設定", go: () => ({id: "FlapsLever"}),
  done: s => s.flapLever >= 1 && s.flapLever <= 3 && flapsInPlace(s) && slatsInPlace(s), now: s => "手柄 " + FLAP_POSITIONS[s.flapLever] + (flapsInPlace(s) && slatsInPlace(s) ? "" : "，尚未到位")});
const SPEED_BRAKE = Object.freeze({id: "speedBrake", name: "減速板", answer: "已收好", go: () => ({id: "SpdBrk"}),
  done: s => s.speedBrakeLever === 0, now: s => s.speedBrakeLever === 0 ? "已收好" : "沒有收好"});

/** stages: while they last the list can be read; from: seconds in the first of them; ready: what it is about has been done. */
export const CHECKLISTS = Object.freeze([
  {id: "beforeStart", title: "啟動前檢查單", from: 10, stages: ["coupling", "askPushback"],
    items: [shared("brake", "已設定"), shared("doors", "已關閉"), shared("signs", "已打開", "客艙標示"), shared("inertial", "已校準"), shared("pumps", "已打開")]},
  {id: "afterStart", title: "啟動後檢查單", from: 6, ready: s => !startLeft(s).length, stages: ["uncoupling", "afterStart"], // over before the taxi clearance: then the bar must not lie over the lights
    items: [shared("mode", "NORM"), shared("generators", "供電中"), shared("external", "已關閉"), shared("apu", "已關閉")]},
  {id: "beforeTakeoff", title: "起飛前檢查單", from: 0, stages: ["holding", "askLineUp", "liningUp", "askTakeoff"],
    items: [FLAPS, SPEED_BRAKE, shared("signs", "已打開", "客艙標示"), shared("engines", "運轉中", "兩具引擎")]}
].map(list => Object.freeze({...list, items: Object.freeze(list.items)})));
export const COMPLETE = "檢查單完成";

const listAt = s => CHECKLISTS.find(({stages}) => stages.includes(s.departure.stage));
/** {list, at, asked}: which item is read now; at is behind the last one when the list is done. null: no list belongs here. asked: it has been answered, but the aircraft is not so. */
export function checkNow(s) {
  const list = listAt(s), {stage, seconds, check} = s.departure;
  if (!list || stage === list.stages[0] && seconds < list.from || list.ready && !list.ready(s)) return null;
  return check?.id === list.id ? {list, at: check.at, asked: check.asked} : {list, at: 0, asked: false};
}
/** A space between Chinese and what is written in Latin letters or figures. */
const beside = (a, b) => a + (/\w$/.test(a) === /^\w/.test(b) ? "" : " ") + b;
const wrong = (s, item) => beside(item.name, "不符：") + beside("現在", item.now(s));
/** The user answers the item that is read. Returns what they are told. */
export function answerCheck(s) {
  const now = checkNow(s), item = now?.list.items[now.at];
  if (!item) return "";
  const ok = !!item.done(s), at = now.at + (ok ? 1 : 0);
  s.departure.check = {id: now.list.id, at, asked: !ok};
  return !ok ? wrong(s, item) : at === now.list.items.length ? now.list.title + "：完成" : "";
}
/** The first officer looks at the rest alone, and says what does not match. */
export function leaveCheck(s) {
  const now = checkNow(s);
  if (!now?.list.items[now.at]) return "";
  const {list, at} = now, bad = list.items.slice(at).filter(item => !item.done(s));
  s.departure.check = {id: list.id, at: list.items.length, asked: false, left: true, bad: bad.length};
  return "副機長：「" + (bad.length ? bad.map(item => wrong(s, item)).join("；") : COMPLETE) + "」";
}
/** For the bar: {detail, answer, go, asked}, or null while nothing is read. go: the control that does not match, after an answer that was not so. */
export function checkView(s) {
  const now = checkNow(s), item = now?.list.items[now.at];
  if (!item) return null;
  const off = now.asked && !item.done(s), {list, at} = now;
  return {detail: list.title + " " + (at + 1) + "／" + list.items.length + "　" + (off ? wrong(s, item) : "副機長：「" + item.name + "？」"), answer: item.answer, go: off && item.go(s).id || "", asked: now.asked};
}
