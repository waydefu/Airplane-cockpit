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
export const overheadButton = () => ({kind: "button", push: OVERHEAD_PUSH, travel: .0022, denied: false});
export const glareshieldButton = ({denied = false} = {}) => ({kind: "button", push: GLARESHIELD_PUSH, travel: .0024, denied});

// 角度採右手定則。XML 的大小照用；撥桿與停留煞車的正負號以面板印字（ON／TEST／BRT 在後方、PARK BRK ON 為順時針）
// 校正並經截圖確認。range 是 angle 可能的最小與最大值，陰影烘焙用它決定活動部件掃過的範圍。
export const turning = (kind, range, angle) => ({kind, range, angle, denied: false});
export const encoder = () => ({kind: "encoder", angle: null, denied: false});
// 功能未實作：只做「推了但推不動」的小幅回彈，不留在新位置。
export const guarded = ({nudge = 1} = {}) => ({kind: "guarded", range: [0, 0], angle: () => 0, nudge, denied: true});

/**
 * The fields of a control with several fixed positions. `position(state)` gives the index now set and
 * `select(state, index)` moves there and returns the sentence for the user.
 * A plain tap moves on in the same direction and turns back at the end stop, so touch reaches every position;
 * direction -1 goes one step back. state.sweep remembers the direction.
 * `grip` makes the 3D cockpit select the control first and then slide it or choose a position, see grip-logic.mjs.
 */
export const multiPosition = ({id, positions, position, select}) => ({
  id, positions, position, select, grip: {positions, position, select},
  operate(s, direction) {
    const now = position(s), sweep = s.sweep[id] || 1, last = positions.length - 1;
    let step = direction < 0 ? -sweep : sweep;
    if (now + step < 0 || now + step > last) step = -step;
    if (direction >= 0) s.sweep[id] = step;
    return select(s, now + step);
  },
  stateText: s => positions[position(s)]
});
