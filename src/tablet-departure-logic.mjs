// SPDX-License-Identifier: GPL-2.0-only
// Tablet page 離場: what our own take-off program sets out with. The numbers are those that the demonstration really flies;
// they are no performance calculation, and the page says so. What is not known is XX. As long as no button starts the
// departure, the page says that too.
// Its last parts are the take-off briefing, see tablet-briefing-logic.mjs. Its second part is the last load sheet: before it comes, what it waits for; then the paper itself, never what was only chosen.
import {plannedTakeoff} from "./departure-logic.mjs";
import {shownPlan, thrustLimit} from "./displays-ewd-logic.mjs";
import {RUNWAY} from "./airport-logic.mjs";
import {totalFuel} from "./fuel-logic.mjs";
import {EMPTY_KG, GREATEST_KG, bagsAboard, isShort} from "./load-logic.mjs";
import {EACH_KG, sheetNeeds, sheetWeights} from "./loadsheet-logic.mjs";
import {BRIEFING_PARTS, RATING} from "./tablet-briefing-logic.mjs";
import {tons} from "./tablet-kit-logic.mjs";
import {TAKEOFF_FLAPS, aircraftMass} from "./takeoff-speeds-logic.mjs";

const flapLever = {id: "FlapsLever"};

function planRows(s) {
  const plan = shownPlan(s), flying = !!s.motion.plan, unknown = value => plan ? value(plan) : "XX", tone = plan ? "" : "amber";
  return [
    {label: "計畫", value: flying ? "已固定：開始起飛時的數值" : plan ? "隨燃油、襟翼與天氣改變" : plannedTakeoff(s).refusal, tone: flying ? "green" : tone,
      go: plan || TAKEOFF_FLAPS.includes(s.flapLever) ? undefined : flapLever}, // fuel comes from the tab 地勤
    {label: "目前重量", value: tons(aircraftMass(s)) + " 公噸（示意）", tone: ""},
    {label: "V1／VR／V2", value: unknown(({v1, vr, v2}) => [v1, vr, v2].join("／") + " 節"), tone},
    {label: "襟翼、推力", value: unknown(({flapsText}) => flapsText + "，" + RATING[thrustLimit(s)]), tone, go: flying ? undefined : flapLever},
    {label: "跑道 10", value: unknown(({wet}) => (wet ? "濕" : "乾") + "，長 " + Math.round(RUNWAY.length) + " 公尺"), tone}
  ];
}

const have = (label, value, done) => ({label, value, tone: "", done});
/** done: nobody brings any more. That is not the same as complete: they may have been sent away early. */
const howFar = (s, id, done, [coming, complete, ended]) => !done ? coming : isShort(s, id) ? ended : complete;
/** What it waits for, as it is now. */
function comingRows(s) {
  const is = sheetNeeds(s), {passengers} = s.load.aboard;
  return [
    have("旅客", "機上 " + Math.floor(passengers) + " 人，" + howFar(s, "passengers", is.passengers, ["還沒到齊", "到齊了", "不再上了"]), is.passengers),
    have("行李", "已裝 " + Math.floor(bagsAboard(s)) + " 件，" + howFar(s, "bags", is.bags, ["還沒裝完", "", "不再裝了，"]) + (!is.bags ? "" : is.holds ? "貨艙門已關" : "貨艙門還開著"), is.bags && is.holds),
    have("燃油", tons(totalFuel(s)) + " 公噸，" + howFar(s, "fuel", is.fuel, ["還沒加完", "加好了", "不再加了"]), is.fuel),
    {label: "載重表", value: "上面都打勾才送來", tone: ""}
  ];
}
const TAKEN = {captain: "已接受", radio: "用無線電（示意）"};
function sheetRows(s) {
  const {passengers, bagsForward, bagsAft, fuel, edition, by} = s.loadsheet, {zeroFuel, all} = sheetWeights(s.loadsheet);
  return [
    {label: "旅客", value: passengers + " 人，每人 " + EACH_KG.passenger + " 公斤", tone: ""},
    {label: "行李", value: "前 " + bagsForward + "、後 " + bagsAft + " 件，每件 " + EACH_KG.bag + " 公斤", tone: ""},
    {label: "零油重量（不含油）", value: tons(zeroFuel) + " 公噸，空機 " + tons(EMPTY_KG), tone: ""},
    {label: "總重（含油）", value: tons(all) + " 公噸，油 " + tons(fuel) + "，最多 " + tons(GREATEST_KG), tone: ""},
    {label: (by === "radio" ? "收到載重表" : "機長接受") + (edition > 1 ? "（第 " + edition + " 版）" : ""), value: TAKEN[by] || "點這裡接受", tone: by ? "" : "act", done: !!by, touch: by ? undefined : {accept: true}}
  ];
}
const PARTS = [
  {title: "起飛計畫", rows: planRows},
  {title: "最後載重表", rows: s => s.loadsheet.out ? sheetRows(s) : comingRows(s), note: "人、行李、空機的重量是示意，沒有算重心"},
  ...BRIEFING_PARTS
];
const OWN = PARTS.length - BRIEFING_PARTS.length;

export const DEPARTURE_PAGE = {
  id: "departure", on: true, title: "離場", parts: PARTS.map(part => part.title),
  note: "後推到爬升為示範。計畫值示意，非性能計算", notes: PARTS.map(part => part.note),
  counts: PARTS.map((_, i) => i < OWN ? [i + 1, OWN] : [i - OWN + 1, BRIEFING_PARTS.length]), // the briefing is a thing of its own
  rows: (s, part) => PARTS[part].rows(s)
};
