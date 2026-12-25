// SPDX-License-Identifier: GPL-2.0-only
// Control table: interior lights, beacon and cabin signs.
import {DOME_POSITIONS, ANNUNCIATOR_POSITIONS, LIGHT_LEVELS, selectDome, selectAnnunciator, selectLight, lightLevel} from "./lighting-logic.mjs";
import {EMERGENCY_POSITIONS, NO_SMOKING_POSITIONS, emergencyOffLamp, emergencyText, noSmokingText, selectEmergencyLights, selectNoSmoking,
  toggleSeatBelts} from "./signs-logic.mjs";
import {multiPosition, steppedValue, twoPosition} from "./controls-kit.mjs";

const toggle = (field, label) => s => {
  s[field] = !s[field];
  return label + " → " + (s[field] ? "ON" : "OFF");
};
const twoWaySwitch = (id, label, field, group, place, help, change = toggle(field, label)) => ({
  ...twoPosition({id, isOn: s => s[field], toggle: change, kind: "switch", stops: [30, -30]}),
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
  twoWaySwitch("BeaconLtSwtch", "BEACON", "beacon", "exterior", [1, 2], "開關機身上下的紅色防撞燈，推出與啟動引擎之前打開。"),
  twoWaySwitch("SeatBeltSwtch", "SEAT BELTS", "seatbelts", "misc", [1, 1], "開關客艙的繫好安全帶標示，加完油、推出前打開。", toggleSeatBelts)
];
const signSwitch = (id, label, positions, field, select, column, help, stateText) => ({
  ...multiPosition({id, positions, position: s => s[field], select, kind: "switch", stops: [30, 0, -30]}),
  label, group: "misc", place: [1, column], views: ["apu", "overhead"], help, sound: "switch", stateText
});
export const CABIN_SIGN_CONTROLS = [
  signSwitch("NoSmokingSwtch", "NO SMOKING", NO_SMOKING_POSITIONS, "noSmoking", selectNoSmoking, 2,
    "開關客艙的禁菸標示：AUTO 在起落架放下時亮、收起時熄；標示的提示音尚未實作。", noSmokingText),
  {
    ...signSwitch("EmerExtLtSwtch", "EMER EXIT LT", EMERGENCY_POSITIONS, "emergencyLights", selectEmergencyLights, 3,
      "開關緊急出口燈：平常在 ARM，斷電時自動亮；客艙裡的燈光畫面尚未實作。", emergencyText),
    parts: ["EmerExtLtBtn2O"], lamps: {EmerExtLtBtn2O: emergencyOffLamp}
  }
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
