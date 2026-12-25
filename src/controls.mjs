// SPDX-License-Identifier: GPL-2.0-only
// The control registry: the only list of cockpit controls. The simulator, the phone panel, 3D picking, feedback,
// sound, asset scripts and tests all read it. To add a control, add one entry to a controls-*.mjs table;
// the fields are described in docs/ARCHITECTURE.zh-TW.md.
import {NONE} from "./controls-kit.mjs";
import {POWER_CONTROLS, GENERATOR_CONTROLS, BLEED_CONTROLS} from "./controls-power.mjs";
import {FLIGHT_CONTROLS, LEVER_CONTROLS} from "./controls-flight.mjs";
import {CABIN_SIGN_CONTROLS, SIGN_CONTROLS, INTERIOR_LIGHT_CONTROLS} from "./controls-lights.mjs";
import {ENGINE_CONTROLS, MANUAL_START_CONTROLS} from "./controls-engine.mjs";
import {HYDRAULIC_CONTROLS} from "./controls-hydraulic.mjs";
import {FUEL_CONTROLS} from "./controls-fuel.mjs";
import {EXTERIOR_LIGHT_CONTROLS} from "./controls-exterior-lights.mjs";
import {ECAM_CONTROLS} from "./controls-ecam.mjs";

// The order is also the order of the axes in cockpit.opt.json: append, or rebuild that asset.
export const CONTROLS = Object.freeze([
  ...POWER_CONTROLS, ...SIGN_CONTROLS, ...FLIGHT_CONTROLS, ...ENGINE_CONTROLS, ...INTERIOR_LIGHT_CONTROLS,
  ...GENERATOR_CONTROLS, ...BLEED_CONTROLS, ...MANUAL_START_CONTROLS, ...HYDRAULIC_CONTROLS, ...LEVER_CONTROLS,
  ...FUEL_CONTROLS, ...EXTERIOR_LIGHT_CONTROLS, ...ECAM_CONTROLS, ...CABIN_SIGN_CONTROLS
].map(entry => Object.freeze(entry)));

/** Tabs of the phone panel, in order. A control appears in the tab named by its `group`; without one it is 3D only.
 * Within a tab the order is that of the list above. Where that is not how the controls sit on the aircraft, every control
 * of the tab has a `place`: [row, column] on the plate, which is three columns wide. */
export const CONTROL_GROUPS = Object.freeze([
  {id: "elec", title: "電力"}, {id: "apu", title: "APU"}, {id: "irs", title: "慣性"},
  {id: "eng", title: "引擎"}, {id: "hyd", title: "液壓襟翼"}, {id: "fuel", title: "燃油"},
  {id: "fcu", title: "FCU"}, {id: "light", title: "燈光"}, {id: "exterior", title: "外燈"},
  {id: "ecam", title: "ECAM"}, {id: "misc", title: "其他"}
]);

export const controlsOfGroup = group => CONTROLS.filter(c => c.group === group)
  .sort((a, b) => a.place ? a.place[0] - b.place[0] || a.place[1] - b.place[1] : 0);

const byId = new Map(CONTROLS.map(c => [c.id, c]));
export const controlById = id => byId.get(id) || null;

/** An object keyed by control id, for code that needs one property of every control. */
export const mapControls = value => Object.freeze(Object.fromEntries(CONTROLS.map(c => [c.id, value(c)])));

export const CONTROL_LABELS = mapControls(c => c.label);
/** Knobs that select a target value, keyed by the state field they set. */
export const ENCODER_BY_TARGET = Object.freeze(Object.fromEntries(CONTROLS.filter(c => c.target).map(c => [c.target, c])));

// Meshes named like a control plus a short suffix are part of it: lamps ("BatteryBtn11F"), a painted mark or an LED.
// Longest id first, so that a control whose id begins with another one wins its own parts.
const SUBPART = /^(?:[A-Za-z0-9]{1,3}|\.mark|_led)$/;
const longestFirst = [...byId.keys()].sort((a, b) => b.length - a.length);
const extraParts = new Map(CONTROLS.flatMap(c => (c.parts || []).map(name => [name, c.id])));

/** The id of the control a mesh belongs to, or null. */
export function controlOfPart(name) {
  if (byId.has(name)) return name;
  if (extraParts.has(name)) return extraParts.get(name);
  return longestFirst.find(id => name.startsWith(id) && SUBPART.test(name.slice(id.length))) || null;
}

/** A lamp beside a switch belongs to it, but does not turn with it. */
export const standsStill = name => {const c = controlById(controlOfPart(name)); return !!c?.lamps && name in c.lamps && c.motion.kind === "switch";};

/** Lamp text of a push button in the phone panel. Nothing else has a lamp. */
export const legend = (state, id) => controlById(id)?.legend?.(state) || NONE;
/** Plain-language state under that button; a dark lamp alone would be ambiguous to newcomers. */
export const stateText = (state, id) => controlById(id)?.stateText?.(state) || "";
