// SPDX-License-Identifier: GPL-2.0-only
// Tablet page 航班: which flight this is, what is planned for it, what is really in the tanks, and the next thing to do. The
// plan comes from flight-plan-logic.mjs and is always called 計畫; the fuel on board and the next thing come from the state.
import {openNeeds, stageText} from "./departure-logic.mjs";
import {FLIGHT, PEOPLE, plannedFuel, plannedTimes} from "./flight-plan-logic.mjs";
import {totalFuel} from "./fuel-logic.mjs";
import {nextStep} from "./guide.mjs";
import {irSecondsLeft} from "./inertial-logic.mjs";
import {CHECKLIST_PAGE} from "./tablet-checklist-logic.mjs";
import {NO_DATA, tons} from "./tablet-kit-logic.mjs";
import {PHASES} from "./tablet-phase-logic.mjs";

const ACTION = /^(?:請|把|打開|關閉|接|啟動|確認|先)/;
/** The clause that says what to do, or the first one: without the reason, and without a countdown that would paint the tablet all the time. */
export function shortly(sentence) {
  const clauses = sentence.split(/[，。：]/).filter(Boolean);
  return (clauses.find(clause => ACTION.test(clause)) || clauses[0]).replace(/（.*?）/g, "").replace(/^請/, "");
}
const wayTo = ({service, id, control}) => service ? {service: true} : id || control ? {id: id || control} : undefined;

/** {value, tone, go}: what the guide, the checklist after the flight or the stage of the departure asks for now. */
export function nextThing(s) {
  if (s.departure.stage !== "parked") {
    const [open] = openNeeds(s);
    return open ? {value: shortly(open.text), tone: "act", go: wayTo(open)} : {value: shortly(stageText(s)), tone: ""};
  }
  if (s.tablet.phase === "shutdown") {
    const open = CHECKLIST_PAGE.rows(s, PHASES.shutdown.part).find(row => !row.done);
    return open ? {value: "關車檢查：" + open.label, tone: "act", go: open.go} : {value: "關車檢查已完成", tone: "green"};
  }
  const step = nextStep(s);
  if (step) return step.waiting ? {value: "等待：" + shortly(step.text), tone: ""} : {value: shortly(step.text), tone: "act", go: wayTo(step)};
  return irSecondsLeft(s) ? {value: "等待：慣性系統校準", tone: ""} : {value: "引導完成。後推與滑行未實作", tone: "green"};
}

function fuelOnBoard(s) {
  const kg = totalFuel(s), missing = plannedFuel - kg, enough = missing <= 0;
  return {
    value: tons(kg) + " 公噸，" + (enough ? "足夠" : "還差 " + tons(Math.max(100, missing)) + " 公噸"), tone: enough ? "green" : "amber",
    share: Math.min(1, Math.round(kg / plannedFuel * 50) / 50), go: {service: true}
  };
}
function timeRows(s) {
  const times = plannedTimes(s.scene?.localText);
  return [["計畫後推", "offBlock"], ["計畫起飛", "takeoff"], ["計畫抵達", "arrival"]].map(([label, key]) =>
    ({label, value: times ? times[key] : NO_DATA, tone: times ? "" : "amber"}));
}
const place = ({name, icao}) => name + " " + icao;
const PARTS = [
  {title: "這一班", rows: s => [
    {label: "班號", value: FLIGHT.callsign + "（虛構）"},
    {label: "航線", value: place(FLIGHT.from) + " → " + place(FLIGHT.to)},
    {label: "機型", value: FLIGHT.type},
    {label: "計畫人數", value: "旅客 " + PEOPLE.passengers + "，組員 " + PEOPLE.crew},
    {label: "下一件事", ...nextThing(s)}
  ]},
  {title: "油量與時間", rows: s => [
    {label: "計畫燃油", value: tons(plannedFuel) + " 公噸"},
    {label: "機上燃油", ...fuelOnBoard(s)},
    ...timeRows(s)
  ]}
];

export const FLIGHT_PAGE = {
  id: "flight", on: true, title: "航班", parts: PARTS.map(part => part.title),
  note: "虛構航班。計畫值都是示意",
  rows: (s, part) => PARTS[part].rows(s)
};
