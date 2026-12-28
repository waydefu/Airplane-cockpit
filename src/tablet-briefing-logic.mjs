// SPDX-License-Identifier: GPL-2.0-only
// The take-off briefing: three parts of the tablet page 離場, read one after the other. What today is like, how we take off, what if. Only what is so
// now, or planned and called a plan, and what this site can do; what it does not have (failures) is said in so many words.
import {FOOT} from "./air-logic.mjs";
import {RUNWAY} from "./airport-logic.mjs";
import {BRIEFING} from "./briefing-logic.mjs";
import {expectedTakeoff} from "./departure-logic.mjs";
import {shownPlan, thrustLimit} from "./displays-ewd-logic.mjs";
import {FLAP_POSITIONS} from "./flight-controls-logic.mjs";
import {kgToCome} from "./load-logic.mjs";
import {END_HEIGHT, TAKEOFF_FLAPS, ratingOf} from "./takeoff-speeds-logic.mjs";
import {NO_DATA} from "./tablet-kit-logic.mjs";
import {LOW_VISIBILITY, cloudText, degrees, distance, runwayWindText} from "./tablet-weather-logic.mjs";
import {visibilityText, weatherReport} from "./weather-logic.mjs";

export const RATING = Object.freeze({FLX: "FLX 減推力", TOGA: "TOGA 全推力", CLB: "CLB 爬升推力"});
const row = (label, value, tone = "") => ({label, value, tone});
const TITLES = ["今天", "怎麼起飛", "萬一"], fullTitle = part => BRIEFING.title + "：" + TITLES[part];
/** The way to the next part, as wide as the tablet. */
const on = part => ({label: "下一頁", value: TITLES[part], tone: "act", touch: {part: BRIEFING.part + part, of: BRIEFING.page, title: fullTitle(part)}});

function todayRows(s) {
  const {id, wet} = s.departure.conditions, r = weatherReport(id), runway = row("跑道 10", (wet ? "濕" : "乾") + "，長 " + Math.round(RUNWAY.length).toLocaleString("en-US") + " 公尺");
  return [
    ...r ? [
      row("風", degrees(r.wind.from) + " 度 " + r.wind.kt + " 節，" + runwayWindText(r.wind)),
      row("能見度", distance(r.visibility), r.visibility < LOW_VISIBILITY ? "amber" : ""),
      row("雲", cloudText(r), r.fogTop !== null ? "amber" : "")
    ] : [row("天氣", NO_DATA, "amber")],
    runway, on(1)
  ];
}
const speedText = ({v1, vr, v2}) => [v1, vr, v2].join("／") + " 節";
/** What the displays have too, once the lever is set. */
function setRows(s, plan) {
  const {payload, fuel} = kgToCome(s);
  return [row("襟翼、推力", plan.flapsText + "，" + RATING[thrustLimit(s)]), row("V1／VR／V2", speedText(plan) + (payload + fuel >= 1 ? "，照現在重量" : ""))];
}
/** Before that, what is planned; it says that the lever is somewhere else. */
function plannedRows(s) {
  const plan = expectedTakeoff(s), {flapLever} = s, lever = TAKEOFF_FLAPS.includes(flapLever) ? "" : flapLever ? "，手柄在 " + FLAP_POSITIONS[flapLever] : "，手柄還沒放";
  return [
    row("計畫：襟翼、推力", plan ? plan.flapsText + "，" + RATING[ratingOf(plan)] + lever : NO_DATA, plan ? "" : "amber"),
    row("計畫：V1／VR／V2", plan ? speedText(plan) : "燃油不夠", plan ? "" : "amber")
  ];
}
function wayRows(s) {
  const plan = shownPlan(s), end = Math.min(END_HEIGHT, s.departure.conditions.ceiling ?? Infinity) / FOOT;
  return [
    ...plan ? setRows(s, plan) : plannedRows(s),
    row("起飛後", "直飛，到約 " + (Math.round(end / 100) * 100).toLocaleString("en-US") + " 呎示範結束"),
    row("FCU 高度", "設在 " + s.altitude.toLocaleString("en-US") + " 呎"),
    on(2)
  ];
}
function whatIfRows(s) {
  const {id, wet} = s.departure.conditions, r = weatherReport(id), isFar = !r || visibilityText(r.visibility).more;
  const worth = [r?.event?.zh, !isFar && "能見度 " + distance(r.visibility), wet && "跑道濕"].filter(Boolean);
  return [
    row("今天要注意", worth.join("，") || "天氣沒有特別的", worth.length ? "amber" : ""),
    row("V1 之前", "可以放棄起飛，煞車停下"),
    row("V1 之後", "不能再停，繼續起飛"),
    row("引擎故障", "這裡沒有做，不會發生"),
    {label: "看完了", value: "退回", tone: "act", touch: {finish: true}}
  ];
}
/** For tablet-departure-logic.mjs: {title, rows(s), note}. */
export const BRIEFING_PARTS = Object.freeze([
  {title: fullTitle(0), rows: todayRows, note: "模擬天氣，和窗外、通播相同"},
  {title: fullTitle(1), rows: wayRows, note: "示範的計畫值，示意，不是性能計算"},
  {title: fullTitle(2), rows: whatIfRows, note: "示意：真的由兩位機師一起談"}
]);
