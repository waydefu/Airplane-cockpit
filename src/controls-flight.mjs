// SPDX-License-Identifier: GPL-2.0-only
// Control tables: glareshield (FCU knobs, flight directors, autopilot), parking brake, and the levers for flaps,
// speed brake and thrust.
import {hasAc} from "./electrical-logic.mjs";
import {adjustFcu, fcuRoom, fcuText, toggleFlightDirector} from "./fcu-logic.mjs";
import {FLAP_POSITIONS, SPEED_BRAKE_POSITIONS, flapsInPlace, slatsInPlace, selectFlaps, selectSpeedBrake} from "./flight-controls-logic.mjs";
import {NONE, onOff, glareshieldButton, encoder, immovable, multiPosition, twoPosition} from "./controls-kit.mjs";

// `target` is the state field the knob selects and `step` what one detent adds.
const fcuKnob = (id, label, target, step, name, help) => ({
  id, label, group: "fcu", panelLabel: label.slice(4), stepper: name, target, step, help, views: ["fcu"],
  operate: (s, direction) => adjustFcu(s, target, step * direction),
  // Marked as selected: the number is a target, never what the aircraft does.
  grip: {name: "選定" + name, keys: step === 1 ? [-10, -1, 1, 10] : [-1, 1], value: s => fcuText(s, target),
    room: s => fcuRoom(s, target), turn: (s, steps) => adjustFcu(s, target, step * steps)},
  sound: "knob", motion: encoder()
});

const flightDirector = index => {
  const id = "fd" + (index + 1), label = "FD " + (index + 1);
  return {
    id, label, group: "misc", place: [3, 1 + index], views: ["fcu", index ? "firstOfficer" : "captain"],
    help: "在" + (index ? "副駕駛" : "機長") + "的主飛行顯示器顯示飛行指引；目前沒有接上飛行物理。",
    operate: s => toggleFlightDirector(s, index),
    sound: "fcu", motion: glareshieldButton(), active: s => s.fd[index],
    releasedBySystem: s => !hasAc(s),
    legend: s => s.fd[index] ? {text: "FD", tone: "green"} : NONE,
    stateText: s => onOff(s.fd[index]),
    lamps: {[id + "_led"]: s => hasAc(s) && s.fd[index]}
  };
};

function toggleParkingBrake(s) {
  s.parkingBrake = !s.parkingBrake;
  return "PARK BRK → " + (s.parkingBrake ? "ON" : "OFF");
}

export const FLIGHT_CONTROLS = [
  {
    ...twoPosition({id: "ParkBrk", isOn: s => s.parkingBrake, toggle: toggleParkingBrake, kind: "handle", stops: [0, -90]}),
    label: "PARK BRK", group: "misc", place: [2, 2], views: ["aftPedestal"],
    help: "設定或放開停留煞車。",
    sound: "lever",
    stateText: s => s.parkingBrake ? "已設定" : "已放開"
  },
  fcuKnob("spd-sel", "FCU SPD", "speed", 1, "速度", "選定目標速度，這是設定值，不是飛機的實際速度。"),
  fcuKnob("hdg_sel", "FCU HDG", "heading", 1, "航向", "選定目標航向，這是設定值，不是飛機的實際航向。"),
  fcuKnob("alt-sel", "FCU ALT", "altitude", 1000, "高度", "選定目標高度，這是設定值，不是飛機的實際高度。"),
  flightDirector(0), flightDirector(1),
  {
    id: "ap1", label: "AP 1", unavailable: true, views: ["fcu"],
    help: "自動駕駛尚未實作，按下不會有作用。",
    operate: () => "AP 1 尚未實作，不會啟用自動駕駛",
    sound: "fcu", motion: glareshieldButton({denied: true})
  }
];

const FLAP_LEVER_STEP = 14; // degrees per position, a320.flightdeck.xml
const SPEED_BRAKE_TRAVEL = 45;
const speedBrakeIndex = s => Math.round(s.speedBrakeLever * (SPEED_BRAKE_POSITIONS.length - 1));
const surfacesInPlace = s => slatsInPlace(s) && flapsInPlace(s);

const thrustLever = index => {
  const side = index ? "r" : "l";
  return {
    id: "thr_" + side + "_body", label: "THR LEVER " + (index + 1), unavailable: true, views: ["pedestal"],
    parts: ["thr_" + side + "_button"],
    help: "推力手柄尚未實作，一直停在慢車位置；滑行與起飛的推力由示範程式直接給引擎，實際推力看 E/WD 的 N1。",
    operate: () => "推力手柄尚未實作；滑行與起飛的推力由示範程式給",
    sound: "lever", motion: immovable()
  };
};

export const LEVER_CONTROLS = [
  {
    ...multiPosition({
      id: "FlapsLever", positions: FLAP_POSITIONS, position: s => s.flapLever, select: selectFlaps,
      kind: "lever", stops: FLAP_POSITIONS.map((_, i) => -FLAP_LEVER_STEP * i)
    }),
    label: "FLAPS", group: "hyd", place: [3, 2], views: ["pedestal", "aftPedestal"], parts: ["FlapsLever_low"],
    help: "選擇襟翼與縫翼的位置；翼面要有液壓才會動，全程約半分鐘。",
    sound: "lever",
    stateText: s => FLAP_POSITIONS[s.flapLever] + (surfacesInPlace(s) ? "" : "（未到位）")
  },
  {
    ...multiPosition({
      id: "SpdBrk", positions: SPEED_BRAKE_POSITIONS, position: speedBrakeIndex, select: selectSpeedBrake,
      kind: "lever", stops: SPEED_BRAKE_POSITIONS.map((_, i, all) => -SPEED_BRAKE_TRAVEL * i / (all.length - 1))
    }),
    label: "SPEED BRK", group: "hyd", place: [3, 1], views: ["pedestal", "aftPedestal"],
    help: "升起機翼上方的擾流板；沒有液壓時手柄會動，擾流板不會動。",
    sound: "lever"
  },
  thrustLever(0), thrustLever(1)
];
