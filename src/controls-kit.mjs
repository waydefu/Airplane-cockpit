// SPDX-License-Identifier: GPL-2.0-only
// Building blocks for the control tables (controls-*.mjs): how a control moves and what its lamp says.
// The fields of an entry are described in docs/ARCHITECTURE.zh-TW.md.

// Lamp texts. Airbus "dark cockpit": a normal, automatic state shows no light.
export const NONE = Object.freeze({text: "", tone: "none"});
export const OFF = Object.freeze({text: "OFF", tone: "white"});
export const ON = Object.freeze({text: "ON", tone: "blue"});
export const AVAIL = Object.freeze({text: "AVAIL", tone: "green"});
export const FAULT = Object.freeze({text: "FAULT", tone: "amber"});
export const MAN = Object.freeze({text: "MAN", tone: "white"});
export const onOff = value => value ? "開啟" : "關閉";

export const OVERHEAD_PUSH = Object.freeze([-.36500, .93101, 0]); // XML translate axis (-.13646,0,.904695)→(-.14011,0,.914005)
export const GLARESHIELD_PUSH = Object.freeze([-.96043, -.27854, 0]); // XML (-.366265,·,.481225)→(-.375885,·,.478435)
// XML 的頂板按鍵行程為 0.75 mm、遮光罩按鍵 1.5 mm；手機上看不出來，這裡刻意放大。
// `cover` 表示真機的按鍵上有護蓋；護蓋本身沒有模擬。
export const overheadButton = ({cover = false} = {}) => ({kind: "button", push: OVERHEAD_PUSH, travel: .0022, denied: false, cover});
export const glareshieldButton = ({denied = false} = {}) => ({kind: "button", push: GLARESHIELD_PUSH, travel: .0024, denied});

// 角度採右手定則。XML 的大小照用；撥桿與停留煞車的正負號以面板印字（ON／TEST／BRT 在後方、PARK BRK ON 為順時針）
// 校正並經截圖確認。range 是 angle 可能的最小與最大值，陰影烘焙用它決定活動部件掃過的範圍。
export const turning = (kind, range, angle) => ({kind, range, angle, denied: false});
export const encoder = () => ({kind: "encoder", angle: null, denied: false});
// 功能未實作的手柄：只做「推了但推不動」的小幅回彈（nudge 是方向），不留在新位置。
export const immovable = ({nudge = 1} = {}) => ({...turning("lever", [0, 0], () => 0), nudge, denied: true});

/** What a control physically is. Everything that draws, sounds or moves a control goes by motion.kind. */
export const KINDS = Object.freeze({
  button: "按鍵，可能有燈號",
  knob: "有固定位置的旋鈕",
  dimmer: "亮度旋鈕，有兩個止點",
  encoder: "可以一直轉的旋鈕，只選擇數值",
  switch: "撥動開關，兩段或三段",
  lever: "沿著槽移動的手柄",
  handle: "轉動的拉柄"
});

/**
 * The fields of a control with fixed positions, two or more. `position(state)` gives the index now set and
 * `select(state, index)` moves there and returns the sentence for the user. `stops` are the degrees of the positions in
 * the 3D model. Knobs, dimmers and handles list their positions clockwise, switches and levers from front to back:
 * on the overhead panel the back is the upper end, on the pedestal the front is.
 * A plain tap moves on in the same direction and turns back at the end stop, so touch reaches every position;
 * direction -1 goes one step back. state.sweep remembers the direction.
 * selectFirst: in the 3D cockpit a tap only selects the control, which is then slid or set in the bar: the field `grip`,
 * see grip-logic.mjs. A control with two positions is switched by the tap unless its entry says otherwise.
 */
export const multiPosition = ({id, positions, position, select, kind, stops, selectFirst = positions.length > 2}) => ({
  id, positions, position, select, ...selectFirst && {grip: {positions, position, select}},
  motion: {...turning(kind, [Math.min(...stops), Math.max(...stops)], s => stops[position(s)]), stops: Object.freeze(stops)},
  operate(s, direction) {
    const now = position(s), sweep = s.sweep[id] || 1, last = positions.length - 1;
    let step = direction < 0 ? -sweep : sweep;
    if (now + step < 0 || now + step > last) step = -step;
    if (direction >= 0) s.sweep[id] = step;
    const told = select(s, now + step);
    if (direction >= 0 && position(s) === now) s.sweep[id] = -step; // refused: the next tap goes the other way
    return told;
  },
  stateText: s => positions[position(s)]
});

const OFF_ON = Object.freeze(["OFF", "ON"]);
/** The same for a control that is only on or off: `toggle(state)` changes it and may refuse. */
export const twoPosition = ({isOn, toggle, positions = OFF_ON, ...rest}) => {
  const on = positions.indexOf("ON"), position = s => isOn(s) ? on : 1 - on;
  return {
    ...multiPosition({...rest, positions, position, select: (s, index) => index === position(s) ? "已在 " + positions[index] : toggle(s)}),
    stateText: s => onOff(isOn(s))
  };
};
/** The `grip` of a knob that shows a value instead of naming every position: `positions` are the texts of its steps. */
export const steppedValue = ({name, positions, position, select}) => ({
  name, keys: [-1, 1], value: s => positions[position(s)],
  room: s => [position(s), positions.length - 1 - position(s)],
  turn: (s, steps) => select(s, position(s) + steps)
});
