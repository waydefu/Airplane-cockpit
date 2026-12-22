// SPDX-License-Identifier: GPL-2.0-only
// Control tables: ENG MASTER 1/2, the mode selector and the two manual start buttons.
import {hasDc} from "./electrical-logic.mjs";
import {ENGINE_MODES, engineRunning, engineStarting, selectEngineMode, toggleEngineMaster, toggleManualStart} from "./engine-logic.mjs";
import {startBlockedBy} from "./ground-logic.mjs";
import {openStartCheck} from "./start-checks-logic.mjs";
import {NONE, OFF, ON, FAULT, turning, overheadButton, multiPosition} from "./controls-kit.mjs";

// Degrees between ON and OFF, a320.flightdeck.xml. The model is drawn with both levers at ON.
const LEVER_TRAVEL = 55;

/**
 * Asks the ground crew before anything turns an engine. On the real aircraft the switch would still move;
 * refusing it is our own choice, because nobody here can shout at the pilot.
 */
function withClearArea(s, index, action) {
  const blocker = startBlockedBy(s, index);
  if (blocker) return "引擎 " + (index + 1) + " 周圍未淨空：" + blocker + "，不能啟動";
  const wasStarting = engineStarting(s, index), message = action(s, index);
  const open = !wasStarting && engineStarting(s, index) && openStartCheck(s);
  return message + (open ? "。注意：" + open.open(s) : "");
}

function engineState(s, i) {
  const e = s.engines[i];
  if (e.fault) return "啟動失敗";
  if (engineRunning(s, i)) return "慢車";
  if (engineStarting(s, i)) return "N2 " + Math.floor(e.n2) + "%";
  return e.phase === "stopping" ? "停轉中" : s.engineMasters[i] ? "未啟動" : "關閉";
}

const moveMaster = (s, index) => s.engineMasters[index] ? toggleEngineMaster(s, index) : withClearArea(s, index, toggleEngineMaster);
const master = (index, id, off) => ({
  id, label: "ENG MASTER " + (index + 1), panelLabel: "MASTER " + (index + 1), group: "eng", views: ["aftPedestal", "pedestal"],
  help: "供油並啟動 " + (index + 1) + " 號引擎；要先有引氣，並把 ENG MODE 轉到 IGN/START。",
  operate: s => moveMaster(s, index),
  // Two positions only, but it stops an engine: on the real lever one has to pull first, here to select it.
  grip: {positions: ["OFF", "ON"], position: s => s.engineMasters[index] ? 1 : 0, select: s => moveMaster(s, index)},
  sound: "lever", motion: turning("lever", [Math.min(0, off), Math.max(0, off)], s => s.engineMasters[index] ? 0 : off),
  legend: s => s.engines[index].fault ? FAULT : s.engineMasters[index] ? ON : OFF,
  stateText: s => engineState(s, index)
});

export const ENGINE_CONTROLS = [
  master(0, "Lcutoff", LEVER_TRAVEL), master(1, "Rcutoff", -LEVER_TRAVEL), // the two axes in the model point in opposite directions
  {
    ...multiPosition({id: "eng_mode", positions: ENGINE_MODES, position: s => s.engineMode + 1, select: selectEngineMode}),
    label: "ENG MODE", group: "eng", views: ["aftPedestal", "pedestal"],
    help: "引擎啟動前轉到 IGN/START，兩具都穩定後轉回 NORM。",
    sound: "switch", motion: turning("knob", [-53, 53], s => 53 * s.engineMode)
  }
];

const manualStart = index => {
  const id = "Eng" + (index + 1) + "ManStartBtn";
  return {
    id, label: "MAN START " + (index + 1), panelLabel: "MAN ST " + (index + 1), group: "eng", views: ["apu", "overhead"],
    help: "由人員控制 " + (index + 1) + " 號引擎的起動機，用於手動啟動或只轉動引擎。",
    operate: s => s.manualStarts[index] ? toggleManualStart(s, index) : withClearArea(s, index, toggleManualStart),
    sound: "button", motion: overheadButton(), active: s => s.manualStarts[index], releasedBySystem: () => true,
    legend: s => s.manualStarts[index] ? ON : NONE,
    stateText: s => s.manualStarts[index] ? "起動中" : "關閉",
    lamps: {[id + "2O"]: s => hasDc(s) && s.manualStarts[index]}
  };
};
export const MANUAL_START_CONTROLS = [manualStart(0), manualStart(1)];
