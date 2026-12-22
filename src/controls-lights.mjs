// SPDX-License-Identifier: GPL-2.0-only
// Control table: interior lights, beacon and cabin signs.
import {DOME_POSITIONS, ANNUNCIATOR_POSITIONS, turnDome, turnAnnunciator, turnLightKnob, lightPercent,
  lightKnobRoom, selectAnnunciator, selectDome, stepLightKnob} from "./lighting-logic.mjs";
import {OFF, ON, onOff, turning} from "./controls-kit.mjs";

const toggle = (field, label) => s => {
  s[field] = !s[field];
  return label + " → " + (s[field] ? "ON" : "OFF");
};
const twoWaySwitch = (id, label, field, group, help) => ({
  id, label, group, views: ["apu", "overhead"], help,
  operate: toggle(field, label),
  sound: "switch", motion: turning("switch", [-30, 30], s => s[field] ? -30 : 30),
  legend: s => s[field] ? ON : OFF,
  stateText: s => onOff(s[field])
});
// `light` names the field of state.lights this knob sets.
const dimmer = (id, label, panelLabel, light, name, views) => ({
  id, label, panelLabel, group: "light", views, light,
  help: "調整" + name + "的亮度。",
  operate: (s, direction) => turnLightKnob(s, light, direction, label),
  grip: {name, keys: [-1, 1], value: s => lightPercent(s, light),
    room: s => lightKnobRoom(s, light), turn: (s, steps) => stepLightKnob(s, light, steps, label)},
  sound: "knob", motion: turning("knob", [-125, 125], s => -125 + 250 * s.lights[light]),
  legend: s => ({text: lightPercent(s, light), tone: "white"}),
  stateText: () => name
});

export const SIGN_CONTROLS = [
  twoWaySwitch("BeaconLtSwtch", "BEACON", "beacon", "exterior", "開關機身上下的紅色防撞燈。"),
  twoWaySwitch("SeatBeltSwtch", "SEAT BELTS", "seatbelts", "misc", "開關客艙的繫好安全帶標示。")
];

export const INTERIOR_LIGHT_CONTROLS = [
  {
    id: "DomeLtSwtch", label: "DOME LT", panelLabel: "DOME", group: "light", views: ["apu", "overhead"],
    help: "切換座艙頂燈的亮度。",
    operate: turnDome,
    grip: {positions: DOME_POSITIONS, position: s => s.dome, select: selectDome},
    sound: "switch", motion: turning("switch", [-30, 30], s => (1 - s.dome) * 30),
    legend: s => ({text: DOME_POSITIONS[s.dome], tone: "white"}),
    stateText: () => "頂燈"
  },
  {
    id: "AnnunciatorLtSwtch", label: "ANN LT", group: "light", views: ["apu", "overhead"],
    help: "切換指示燈亮度，TEST 會點亮所有燈號。",
    operate: turnAnnunciator,
    grip: {positions: ANNUNCIATOR_POSITIONS, position: s => s.annunciator, select: selectAnnunciator},
    sound: "switch", motion: turning("switch", [-30, 30], s => (1 - s.annunciator) * 30),
    legend: s => ({text: ANNUNCIATOR_POSITIONS[s.annunciator], tone: "white"}),
    stateText: () => "指示燈"
  },
  dimmer("OHPMarkLtKnb", "OVHD INTEG LT", "OVHD", "overhead", "頂板背光", ["apu"]),
  dimmer("integ_lt", "MAIN PNL INTEG LT", "MAIN PNL", "panel", "主面板背光", ["pedestal", "aftPedestal"]),
  dimmer("flood_lt_main", "MAIN PNL FLOOD LT", "FLOOD", "flood", "主面板泛光", ["pedestal", "aftPedestal"]),
  dimmer("flood_lt_ped", "PED FLOOD LT", "PED FLOOD", "pedestalFlood", "操縱台泛光", ["pedestal", "aftPedestal"])
];
