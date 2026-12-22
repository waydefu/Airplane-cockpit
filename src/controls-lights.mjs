// SPDX-License-Identifier: GPL-2.0-only
// Control table: interior lights, beacon and cabin signs.
import {DOME_POSITIONS, ANNUNCIATOR_POSITIONS, LIGHT_LEVELS, selectDome, selectAnnunciator, selectLight, lightLevel} from "./lighting-logic.mjs";
import {multiPosition, steppedValue, twoPosition} from "./controls-kit.mjs";

const toggle = (field, label) => s => {
  s[field] = !s[field];
  return label + " → " + (s[field] ? "ON" : "OFF");
};
const twoWaySwitch = (id, label, field, group, place, help) => ({
  ...twoPosition({id, isOn: s => s[field], toggle: toggle(field, label), kind: "switch", stops: [30, -30]}),
  label, group, place, views: ["apu", "overhead"], help, sound: "switch"
});
const threeWaySwitch = (id, label, positions, field, select, column, name, help) => ({
  ...multiPosition({id, positions, position: s => s[field], select, kind: "switch", stops: [30, 0, -30]}),
  label, group: "light", place: [1, column], views: ["apu", "overhead"], help, sound: "switch",
  stateText: () => name
});
const DIMMER_TRAVEL = 250; // degrees between the end stops
// `light` names the field of state.lights this knob sets.
const dimmer = (id, label, panelLabel, light, place, name, views) => {
  const levels = {positions: LIGHT_LEVELS, position: s => lightLevel(s, light), select: (s, level) => selectLight(s, light, level, label)};
  return {
    ...multiPosition({
      id, ...levels, kind: "dimmer", stops: LIGHT_LEVELS.map((_, i, all) => DIMMER_TRAVEL / (all.length - 1) * i - DIMMER_TRAVEL / 2)
    }),
    grip: steppedValue({name, ...levels}), // a brightness, not six keys
    label, panelLabel, group: "light", place, views, light, sound: "knob",
    help: "調整" + name + "的亮度。",
    stateText: () => name
  };
};

export const SIGN_CONTROLS = [
  twoWaySwitch("BeaconLtSwtch", "BEACON", "beacon", "exterior", [1, 2], "開關機身上下的紅色防撞燈。"),
  twoWaySwitch("SeatBeltSwtch", "SEAT BELTS", "seatbelts", "misc", [1, 1], "開關客艙的繫好安全帶標示。")
];

export const INTERIOR_LIGHT_CONTROLS = [
  {...threeWaySwitch("DomeLtSwtch", "DOME LT", DOME_POSITIONS, "dome", selectDome, 2, "頂燈", "切換座艙頂燈的亮度。"), panelLabel: "DOME"},
  threeWaySwitch("AnnunciatorLtSwtch", "ANN LT", ANNUNCIATOR_POSITIONS, "annunciator", selectAnnunciator, 3, "指示燈",
    "切換指示燈亮度，TEST 會點亮所有燈號。"),
  dimmer("OHPMarkLtKnb", "OVHD INTEG LT", "OVHD", "overhead", [1, 1], "頂板背光", ["apu"]),
  dimmer("integ_lt", "MAIN PNL INTEG LT", "MAIN PNL", "panel", [2, 2], "主面板背光", ["pedestal", "aftPedestal"]),
  dimmer("flood_lt_main", "MAIN PNL FLOOD LT", "FLOOD", "flood", [2, 1], "主面板泛光", ["pedestal", "aftPedestal"]),
  dimmer("flood_lt_ped", "PED FLOOD LT", "PED FLOOD", "pedestalFlood", [2, 3], "操縱台泛光", ["pedestal", "aftPedestal"])
];
