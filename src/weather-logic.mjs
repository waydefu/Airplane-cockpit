// SPDX-License-Identifier: GPL-2.0-only
// The weather at Songshan as it is reported: the one answer for the spoken ATIS (atc.mjs) and the weather page of the
// tablets. Nothing is kept twice: clouds come from the table that the sky is drawn from (sky-logic.mjs), visibility from the
// view outside (environment-logic.mjs), wind, temperature and QNH from the air the aircraft moves in (air-logic.mjs).
// The weather is made up, 示意. Pure rules.
import {REPORTED, WIND} from "./air-logic.mjs";
import {trueBearing} from "./airport-logic.mjs";
import {WEATHERS, magneticHeading} from "./environment-logic.mjs";
import {FEET, FOG_SLAB, PRESETS, ceiling} from "./sky-logic.mjs";

/** °C, 示意: the wetter the weather, the closer to the temperature. */
const DEWPOINT = Object.freeze({clear: 12, few: 13, scattered: 14, broken: 14, cloudy: 15, rain: 17, fog: 18});
/** Falling or lying weather: in English for the radio, in Chinese for the page. */
const EVENT = Object.freeze({rain: Object.freeze({en: "moderate rain", zh: "中雨"}), fog: Object.freeze({en: "fog", zh: "有霧"})});
/** Amount of clouds in reports: in words, and in eighths of the sky as the symbol on a chart fills its circle. */
export const AMOUNTS = Object.freeze({
  FEW: Object.freeze({en: "Few", zh: "稀雲", eighths: 2}), SCT: Object.freeze({en: "Scattered", zh: "疏雲", eighths: 4}),
  BKN: Object.freeze({en: "Broken", zh: "裂雲", eighths: 6}), OVC: Object.freeze({en: "Overcast", zh: "密雲", eighths: 8})
});
export const KINDS = Object.freeze({Ci: "卷雲", Ac: "高積雲", As: "高層雲", Ns: "雨層雲", Sc: "層積雲", St: "層雲", Cu: "積雲"});

const FAR = 10000, CAVOK_ABOVE = 5000; // m; ft: ICAO Annex 3
/** Metres as a report gives them: rounded down in steps that grow with the distance, and never more than 10 km. ICAO Annex 3. */
export function reportedVisibility(metres) {
  const step = metres < 800 ? 50 : metres < 5000 ? 100 : 1000;
  return metres >= FAR ? FAR : Math.floor(metres / step) * step;
}

/** How a report writes them: {number, unit: "m" | "km", more}, more for 10 km and beyond. */
export const visibilityText = metres => metres < 5000 ? {number: metres, unit: "m", more: false} : {number: metres / 1000, unit: "km", more: metres >= FAR};

/**
 * What is reported for a weather of the page, or null for a name that is none.
 * wind {from, kt}: degrees magnetic; visibility: metres, 10000 stands for that and more; event {en, zh} or null;
 * layers [{amount, kind, feet}] from the lowest up, empty while fog hides the sky; ceiling: feet of the lowest layer that
 * covers more than half of the sky, or null; fogTop: feet, or null; cavok: nothing of all this matters to a flight.
 */
export function weatherReport(id) {
  if (!Object.hasOwn(PRESETS, id)) return null;
  const visibility = reportedVisibility(WEATHERS[id].visibility), event = EVENT[id] || null, fog = id === "fog";
  const layers = fog ? [] : PRESETS[id].layers;
  return {
    id, wind: WIND, celsius: REPORTED.celsius, dewpoint: DEWPOINT[id], qnh: REPORTED.qnh, visibility, event, layers,
    ceiling: fog ? null : ceiling(id), fogTop: fog ? Math.round(FOG_SLAB[1] / FEET / 100) * 100 : null,
    cavok: !event && visibility >= FAR && layers.every(l => l.feet >= CAVOK_ABOVE)
  };
}

/** The reported wind on runway 10, knots: {head, cross}; head is negative with the wind from behind. Less than a knot from the side is none. */
export function runwayWind({from, kt}) {
  const angle = (from - magneticHeading(trueBearing(0))) * Math.PI / 180;
  return {head: Math.round(kt * Math.cos(angle)) + 0, cross: Math.floor(Math.abs(kt * Math.sin(angle)))};
}
