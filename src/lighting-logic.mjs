// SPDX-License-Identifier: GPL-2.0-only
// Interior lights: dome, annunciator dimming and the four dimmer knobs. Pure rules, no three.js and no DOM.
import {hasAc, hasDc} from "./electrical-logic.mjs";

export const DOME_POSITIONS = Object.freeze(["OFF", "DIM", "BRT"]);
export const ANNUNCIATOR_POSITIONS = Object.freeze(["DIM", "BRT", "TEST"]);
const KNOB_STEPS = 5;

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

const cycle = (value, direction, count) => ((value + (direction < 0 ? -1 : 1)) % count + count) % count;
const unlit = supplied => supplied ? "" : "（無電源，不會點亮）";

export function selectDome(s, position) {
  s.dome = position;
  return "DOME LT → " + DOME_POSITIONS[s.dome] + unlit(hasDc(s));
}

export const turnDome = (s, direction) => selectDome(s, cycle(s.dome, direction, DOME_POSITIONS.length));

export function selectAnnunciator(s, position) {
  s.annunciator = position;
  return "ANN LT → " + ANNUNCIATOR_POSITIONS[s.annunciator] + unlit(hasDc(s));
}

export const turnAnnunciator = (s, direction) => selectAnnunciator(s, cycle(s.annunciator, direction, ANNUNCIATOR_POSITIONS.length));

export const lightPercent = (s, key) => Math.round(s.lights[key] * 100) + "%";

// `key` is a field of s.lights. The value is the knob position (0–1), not a measured brightness.
const detent = (s, key) => Math.round(s.lights[key] * KNOB_STEPS);
function setLightKnob(s, key, to, label) {
  s.lights[key] = to / KNOB_STEPS;
  return label + " → " + lightPercent(s, key) + unlit(powered(s, key));
}
/** The single button of the phone panel: from the brightest position it starts again at the darkest. */
export const turnLightKnob = (s, key, direction, label) => setLightKnob(s, key, cycle(detent(s, key), direction, KNOB_STEPS + 1), label);
/** The knob itself: stops at both ends. */
export const stepLightKnob = (s, key, steps, label) => setLightKnob(s, key, Math.min(KNOB_STEPS, Math.max(0, detent(s, key) + steps)), label);
export const lightKnobRoom = (s, key) => [detent(s, key), KNOB_STEPS - detent(s, key)];
