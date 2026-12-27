// SPDX-License-Identifier: GPL-2.0-only
// Tablet page 天氣: what weather-logic.mjs reports for the weather that is set, the same as the ATIS says and the windows
// show. Each row has a symbol of tablet-marks-logic.mjs. Not a forecast and not of today, and the page says so.
import {NO_DATA} from "./tablet-kit-logic.mjs";
import {AMOUNTS, KINDS, runwayWind, visibilityText, weatherReport} from "./weather-logic.mjs";

const feet = n => n.toLocaleString("en-US") + " 呎";
export const degrees = n => String(n).padStart(3, "0");
export const LOW_VISIBILITY = 5000; // m: below it the value is amber. Our own choice, near the usual limit for flying by sight

export function distance(metres) {
  const {number, unit, more} = visibilityText(metres);
  return number.toLocaleString("en-US") + (unit === "km" ? " 公里" : " 公尺") + (more ? "以上" : "");
}
/** The clouds in one line: the lowest, and the layer that counts as the ceiling. */
export function cloudText({cavok, layers, ceiling, fogTop}) {
  if (fogTop !== null) return "霧遮住天空";
  if (cavok) return "只有很高的薄雲";
  const lowest = "最低 " + feet(layers[0].feet);
  return lowest + "，" + (ceiling === null ? "沒有雲幕" : "雲幕 " + feet(ceiling));
}
/** The symbol of the sky as a whole is that of its fullest layer. */
const cover = ({layers, fogTop}) => fogTop !== null ? {kind: "fog"} : {kind: "cover", eighths: Math.max(...layers.map(l => AMOUNTS[l.amount].eighths))};

function now(r) {
  return [
    {label: "風", value: degrees(r.wind.from) + " 度，" + r.wind.kt + " 節", mark: {kind: "wind", from: r.wind.from}},
    {label: "能見度", value: distance(r.visibility) + (r.event ? "，" + r.event.zh : ""), tone: r.visibility < LOW_VISIBILITY ? "amber" : "", mark: {kind: "sight"}},
    {label: "雲", value: cloudText(r), tone: r.fogTop !== null ? "amber" : "", mark: cover(r)},
    {label: "溫度", value: r.celsius + "°C，露點 " + r.dewpoint + "°C", mark: {kind: "temperature"}},
    {label: "氣壓 QNH", value: r.qnh + " hPa", mark: {kind: "pressure"}}
  ];
}
/** The wind of the report, along and across runway 10. */
export function runwayWindText(wind) {
  const {head, cross} = runwayWind(wind);
  return (head < 0 ? "順風 " : "逆風 ") + Math.abs(head) + " 節" + (cross ? "，側風 " + cross + " 節" : "");
}
/** From the top down, as they lie in the sky; the runway is below them. */
function layersAndRunway(r, wet) {
  const layers = [...r.layers].reverse().map(({amount, kind, feet: base}) =>
    ({label: AMOUNTS[amount].zh + " " + amount, value: KINDS[kind] + "，雲底 " + feet(base), mark: {kind: "cover", eighths: AMOUNTS[amount].eighths}}));
  if (r.fogTop !== null) layers.push({label: "霧", value: "從地面到約 " + feet(r.fogTop), tone: "amber", mark: {kind: "fog"}});
  return [
    ...layers,
    {label: "跑道 10", value: (wet ? "濕，" : "乾，") + runwayWindText(r.wind), mark: {kind: "runway"}}
  ];
}

export const WEATHER_PAGE = {
  id: "weather", on: true, title: "天氣", parts: ["松山現在", "雲層與跑道"],
  note: "模擬天氣，和窗外、通播相同",
  rows(s, part) {
    const {id, wet} = s.departure.conditions, report = weatherReport(id);
    return !report ? [{label: "松山天氣", value: NO_DATA, tone: "amber"}] : part ? layersAndRunway(report, wet) : now(report);
  }
};
