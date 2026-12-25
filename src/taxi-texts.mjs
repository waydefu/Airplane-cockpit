// SPDX-License-Identifier: GPL-2.0-only
// Every sentence (zh-TW) of taxiing by hand. Words only: the rules that choose them are in taxi-control-logic.mjs and
// taxi-view-logic.mjs. Metres come in as numbers.

export const WHO = Object.freeze({hand: "你在操作", program: "示範程式操作", waiting: "示範程式操作，碰操縱板就換你", joining: "示範程式操作，開回黃線"});
export const TAXI_BUTTONS = Object.freeze({byHand: "手動滑行", byProgram: "交給自動", towBack: "拖回黃線"});

/** What to do next, by hand. */
export const GUIDE_TEXT = Object.freeze({
  begin: "跟著黃線走：操縱板往上推是推力",
  line: "沿黃線前進",
  left: "前方左轉", right: "前方右轉", turningLeft: "沿黃線左轉", turningRight: "沿黃線右轉",
  hold: "前方是等待點，在標線前停下",
  waiting: "在等待點停好，等許可",
  offLeft: "偏在黃線左邊，往右修正", offRight: "偏在黃線右邊，往左修正",
  fast: "太快了，先煞車",
  slides: "轉彎太快，鼻輪在滑，先煞車",
  align: "對正跑道中心線後停下",
  passed: "超過起飛位置了",
  reversed: "機頭朝反方向，路線在後面"
});
export const NOTE_HAND = "放開：鼻輪回正、推力慢車，飛機會繼續滾。轉向、抓地力與速度上限為示意。";
export const NOTE_PASSED = "可以按「拖回黃線」回到起飛位置前。";
export const NOTE_REVERSED = "地方夠大就慢慢掉頭，不夠就停下來按「拖回黃線」。";
export const OVERRAN = "你衝過了等待點的標線，已煞停。真實情況要立刻告訴塔台；示範會從這裡等許可。";
const TOW = "按「拖回黃線」，省略拖行過程直接放回去。";
/** Why the aircraft stands and cannot go on by itself: m.trouble of taxi-hand-logic.mjs to [title, what helps]. */
export const TROUBLE_TEXT = Object.freeze({
  grass: ["輪子離開鋪面，陷住了", TOW],
  CC: ["沒有許可就越過滑行道 CC 的等待點，已煞停", "這條路不通往起飛的位置。" + TOW],
  W: ["沒有許可就越過等待點，煞停中", OVERRAN],
  runway: ["太快了，再不煞車會衝進跑道，自動煞車中", "慢到停得下來就會放開煞車。"],
  astray: ["進了跑道但沒有對正，不能起飛", TOW]
});
/** Names of what is solid: `what` of taxi-ground-logic.mjs. */
const NEAR_TEXT = Object.freeze({aircraft: "停著的飛機", fence: "圍籬", building: "建築", thing: "燈柱或地勤裝備", stand: "機位旁的地勤車輛", people: "推機人員", vehicles: "車輛道路", tug: "航機拖車"});
const GO_ON = "按「繼續滑行」，往另一邊轉再慢慢前進。";
const TURN_AWAY = "往另一邊轉再慢慢前進。轉不出去就", TAKE_IT = "示範程式停在這裡。可以按「手動滑行」轉開，或";
const ON_RUNWAY = {W: "沒有許可就進了跑道，已煞停", CC: "沒有許可就從 CC 進了跑道，已煞停"};
/** Something solid can be steered clear of; from the other troubles only the tow leads on. */
export const canTurnAway = trouble => Boolean(trouble) && !TROUBLE_TEXT[trouble];
/** by: "join" when the demonstration steers; stopped: the user has pressed stop as well; onRunway: a part of the aircraft is over the runway. */
export const troubleText = (trouble, {by = "hand", onRunway = false, stopped = false} = {}) =>
  onRunway && ON_RUNWAY[trouble] ? [ON_RUNWAY[trouble], TROUBLE_TEXT[trouble][1]] : TROUBLE_TEXT[trouble] || ["太靠近" + NEAR_TEXT[trouble] + "，自動煞停", stopped ? GO_ON : (by === "join" ? TAKE_IT : TURN_AWAY) + TOW];

/** Why the demonstration cannot take over: whyNotJoin() of taxi-join-logic.mjs. */
export const JOINS = Object.freeze({
  grass: "輪子不在鋪面上", beyond: "飛機已越過等待點的標線", narrow: "從這裡轉回黃線會離開鋪面", solid: "從這裡轉回黃線會太靠近障礙物",
  late: "剩下的跑道不夠對正", fast: "現在太快，來不及停下，請先煞車"
});
export const joinText = why => "自動接不回黃線：" + JOINS[why] + (why === "fast" ? "。" : "。可以自己開回去，或按「拖回黃線」。");
export const TAXI_ANSWERS = Object.freeze({
  taken: "換你操作", soon: "碰到操縱板就換你操作，現在還是示範程式在開", given: "交給示範程式操作", givenJoin: "交給示範程式：它會開回黃線再往前",
  towed: "已放回黃線上（省略拖行過程）", notNow: "後推完成、等滑行許可時才能選手動滑行"
});
export const offText = (metres, right) => "偏" + (right ? "右 " : "左 ") + metres + " 公尺";
export const nextText = (what, metres) => what + "還有 " + metres + " 公尺";
