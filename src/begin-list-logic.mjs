// SPDX-License-Identifier: GPL-2.0-only
// Where a flight can begin, and the words for it: the only list. The start screen and the restart in the cockpit show it
// (begin-choice.mjs); begin-state-logic.mjs, which is fetched only when it is needed, makes the aircraft for each one.

/** The first one is what a visitor gets who chooses nothing. */
export const COLD = "cold";
/**
 * label: on the button of the choice. from: in "從…開始". lead: what the aircraft is like there and what comes next, on the start screen (of the cold one it is
 * in index.html). guided: the
 * guide has something to ask for there; elsewhere it is over and the bar of the departure goes on.
 */
export const BEGINNINGS = Object.freeze([
  {id: COLD, label: "冷艙", from: "冷艙", guided: true},
  {id: "boarded", label: "登機完成", from: "登機完成", lead: "旅客都坐好了，行李、餐點和油也上來了，慣性系統已校準。接著準備後推。", guided: true},
  {id: "push", label: "準備後推", from: "準備後推", lead: "艙門關好，地勤已淨空，飛機由 APU 供電。按「開始後推」就出發，引擎在推出時啟動。", guided: false},
  {id: "runway", label: "跑道頭", from: "跑道頭", lead: "兩具引擎運轉中，飛機對正松山機場跑道 10，正在等塔台許可。開好燈就起飛。", guided: false}
].map(Object.freeze));
export const beginningById = id => BEGINNINGS.find(one => one.id === id) || BEGINNINGS[0];

/** On the main button while there is a flight to go on with, and on the one in the cockpit: a third of a phone wide, room for six characters. */
export const beginText = id => "從" + beginningById(id).from + "開始";
export const RESTART = {wait: "正在準備…", yes: "確定重新開始", ask: "目前的飛行會不見，再按一次就重新開始", done: id => "已從" + beginningById(id).from + "重新開始"};
export const restartText = id => id === COLD ? "重設為冷艙" : "跳到" + beginningById(id).from;
/** Before a saved flight is given up. when: whenText() of state-save-logic.mjs. */
export const LOSS = {title: "要放棄上次的飛行嗎？", text: when => "上次離開：" + when + "。重新開始就找不回那次的進度。", yes: id => "放棄，" + beginText(id)};
export const PREPARING = "正在準備飛機…", NOT_THERE = "這個起點沒有載入成功，請確認網路後再按一次。也可以選「冷艙」。";
/** Why there is no aircraft: the program has not come, or the rules do not get there. */
export const failText = error => error?.stuckAt ? "到不了這個起點，卡在「" + error.stuckAt + "」。可以先選「冷艙」。" : NOT_THERE;
