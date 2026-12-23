// SPDX-License-Identifier: GPL-2.0-only
// Tablet page 離場: what our own take-off program sets out with. The numbers are those that the demonstration really flies;
// they are no performance calculation, and the page says so. What is not known is XX. As long as no button starts the
// departure, the page says that too.
import {plannedTakeoff} from "./departure-logic.mjs";
import {shownPlan, thrustLimit} from "./displays-ewd-logic.mjs";
import {RUNWAY} from "./airport-logic.mjs";
import {TAKEOFF_FLAPS, aircraftMass} from "./takeoff-speeds-logic.mjs";

const tons = s => (Math.round(aircraftMass(s) / 100) / 10).toFixed(1);
const RATING = {FLX: "FLX 減推力", TOGA: "TOGA 全推力", CLB: "CLB 爬升推力"};
const flapLever = {id: "FlapsLever"};

function rows(s) {
  const plan = shownPlan(s), flying = !!s.motion.plan, unknown = value => plan ? value(plan) : "XX", tone = plan ? "" : "amber";
  return [
    {label: "計畫", value: flying ? "已固定：開始起飛時的數值" : plan ? "隨燃油、襟翼與天氣改變" : plannedTakeoff(s).refusal, tone: flying ? "green" : tone,
      go: plan || TAKEOFF_FLAPS.includes(s.flapLever) ? undefined : flapLever}, // fuel comes from the tab 地勤
    {label: "目前重量", value: tons(s) + " 公噸（示意）", tone: ""},
    {label: "V1／VR／V2", value: unknown(({v1, vr, v2}) => [v1, vr, v2].join("／") + " 節"), tone},
    {label: "襟翼、推力", value: unknown(({flapsText}) => flapsText + "，" + RATING[thrustLimit(s)]), tone, go: flying ? undefined : flapLever},
    {label: "跑道 10", value: unknown(({wet}) => (wet ? "濕" : "乾") + "，長 " + Math.round(RUNWAY.length) + " 公尺"), tone}
  ];
}

export const DEPARTURE_PAGE = {
  id: "departure", on: true, title: "離場", parts: ["起飛計畫"],
  note: "後推與滑行未實作。計畫值示意，非性能計算",
  rows
};
