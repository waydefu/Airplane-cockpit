// SPDX-License-Identifier: GPL-2.0-only
// The take-off briefing: three parts of the tablet page 離場, read one after the other. What today is like, how we take off, what if. Only what is so
// now and what this site can do; what it does not have (speeds before the flaps are set, failures) is said in so many words.
import {FOOT} from "./air-logic.mjs";
import {RUNWAY} from "./airport-logic.mjs";
import {BRIEFING} from "./briefing-logic.mjs";
import {shownPlan, thrustLimit} from "./displays-ewd-logic.mjs";
import {END_HEIGHT} from "./takeoff-speeds-logic.mjs";
import {NO_DATA} from "./tablet-kit-logic.mjs";
import {LOW_VISIBILITY, cloudText, degrees, distance, runwayWindText} from "./tablet-weather-logic.mjs";
import {weatherReport} from "./weather-logic.mjs";

export const RATING = Object.freeze({FLX: "FLX 減推力", TOGA: "TOGA 全推力", CLB: "CLB 爬升推力"});
const row = (label, value, tone = "") => ({label, value, tone});
/** The way to the next part, as wide as the tablet. */
const on = (part, value) => ({label: "下一頁", value, tone: "act", touch: {part: BRIEFING.part + part, of: BRIEFING.page}});

function todayRows(s) {
  const {id, wet} = s.departure.conditions, r = weatherReport(id), runway = row("跑道 10", (wet ? "濕" : "乾") + "，長 " + Math.round(RUNWAY.length).toLocaleString("en-US") + " 公尺");
  return [
    ...r ? [
      row("風", degrees(r.wind.from) + " 度 " + r.wind.kt + " 節，" + runwayWindText(r.wind)),
      row("能見度", distance(r.visibility), r.visibility < LOW_VISIBILITY ? "amber" : ""),
      row("雲", cloudText(r), r.fogTop !== null ? "amber" : "")
    ] : [row("天氣", NO_DATA, "amber")],
    runway, on(1, "怎麼起飛")
  ];
}
function wayRows(s) {
  const plan = shownPlan(s), end = Math.min(END_HEIGHT, s.departure.conditions.ceiling ?? Infinity) / FOOT;
  return [
    row("襟翼、推力", plan ? plan.flapsText + "，" + RATING[thrustLimit(s)] : "手柄現在在 " + s.flapLever + "，要放 1 到 3"),
    row("V1／VR／V2", plan ? [plan.v1, plan.vr, plan.v2].join("／") + " 節" : "襟翼放好才有"),
    row("起飛後", "直飛，到約 " + (Math.round(end / 100) * 100).toLocaleString("en-US") + " 呎示範結束"),
    row("FCU 高度", "設在 " + s.altitude.toLocaleString("en-US") + " 呎"),
    on(2, "萬一")
  ];
}
function whatIfRows(s) {
  const {id, wet} = s.departure.conditions, r = weatherReport(id), low = !!r && r.visibility < LOW_VISIBILITY;
  return [
    row("今天要注意", (r ? low ? "能見度低，" : "能見度好，" : "") + (wet ? "跑道濕" : "跑道乾"), low || wet ? "amber" : ""),
    row("V1 之前", "可以放棄起飛，煞車停下"),
    row("V1 之後", "不能再停，繼續起飛"),
    row("引擎故障", "這裡沒有做，不會發生")
  ];
}
/** For tablet-departure-logic.mjs: {title, rows(s), note}. */
export const BRIEFING_PARTS = Object.freeze([
  {title: "起飛簡報：今天", rows: todayRows, note: "模擬天氣，和窗外、通播相同"},
  {title: "起飛簡報：怎麼起飛", rows: wayRows, note: "示範的計畫值，示意，不是性能計算"},
  {title: "起飛簡報：萬一", rows: whatIfRows, note: "示意：真的由兩位機師一起談"}
]);
