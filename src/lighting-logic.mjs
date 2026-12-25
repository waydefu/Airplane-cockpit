// SPDX-License-Identifier: GPL-2.0-only
// Interior lights: dome, annunciator dimming and the four dimmer knobs. Pure rules, no three.js and no DOM.
import {hasAc, hasDc} from "./electrical-logic.mjs";

export const DOME_POSITIONS = Object.freeze(["OFF", "DIM", "BRT"]);
export const ANNUNCIATOR_POSITIONS = Object.freeze(["DIM", "BRT", "TEST"]);
/** The levels a dimmer knob stops at in this demonstrator; the real one turns freely. */
export const LIGHT_LEVELS = Object.freeze(["0%", "20%", "40%", "60%", "80%", "100%"]);
const BRIGHTEST = LIGHT_LEVELS.length - 1;

// 燈光需要供電：頂燈由 DC，整體背光、泛光與告示燈測試由對應匯流排供應（簡化）。
const DC_LIGHTS = new Set(["flood", "pedestalFlood"]);
const powered = (s, key) => DC_LIGHTS.has(key) ? hasDc(s) : hasAc(s);

export function effectiveLighting(s) {
  const level = key => powered(s, key) ? s.lights[key] : 0;
  return {
    panel: level("panel"), overhead: level("overhead"), flood: level("flood"), pedestalFlood: level("pedestalFlood"),
    dome: hasDc(s) ? s.dome / 2 : 0,
    annunciator: hasDc(s) ? ANNUNCIATOR_POSITIONS[s.annunciator] : "OFF"
  };
}

/** After dark, when the panel is drawn darker with its names lit. The same hours as isNight() of environment-logic.mjs. */
export const isDark = hours => hours < 5.25 || hours >= 19;
/** The same for a clock text such as "19:30"; an unknown time is day. */
export const darkAt = time => Boolean(time) && isDark(Number(time.slice(0, 2)) + Number(time.slice(3)) / 60);

const DIMMED = .3;                              // 示意
const DIM_IN = ["holding", "askLineUp", "liningUp", "askTakeoff", "lineUp"], DIM_PHASES = ["roll", "rotate", "climb"];
/**
 * How bright the cabin is lit, 0 to 1. The cabin crew dims it (示意): in the dark, from the holding position until the climb
 * thrust is set, so that eyes get used to the night. dark: only the drawn state knows the time; whoever has another one says it.
 */
export function cabinLight(s, dark = darkAt(s.scene?.localText)) {
  if (!hasAc(s)) return 0;
  const {stage} = s.departure;
  return dark && (DIM_IN.includes(stage) || stage === "takeoff" && DIM_PHASES.includes(s.motion.phase)) ? DIMMED : 1;
}

const unlit = supplied => supplied ? "" : "（無電源，不會點亮）";

export function selectDome(s, position) {
  s.dome = position;
  return "DOME LT → " + DOME_POSITIONS[position] + unlit(hasDc(s));
}

export function selectAnnunciator(s, position) {
  s.annunciator = position;
  return "ANN LT → " + ANNUNCIATOR_POSITIONS[position] + unlit(hasDc(s));
}

/** `key` is a field of s.lights, which holds knob positions from 0 to 1, not measured brightness. */
export const lightLevel = (s, key) => Math.round(s.lights[key] * BRIGHTEST);
export function selectLight(s, key, level, label) {
  s.lights[key] = level / BRIGHTEST;
  return label + " → " + LIGHT_LEVELS[level] + unlit(powered(s, key));
}
