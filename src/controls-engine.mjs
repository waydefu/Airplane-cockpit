// SPDX-License-Identifier: GPL-2.0-only
// Control tables: ENG MASTER 1/2, the mode selector and the two manual start buttons.
import {hasDc} from "./electrical-logic.mjs";
import {ENGINE_MODES, engineRunning, engineStarting, runningText, selectEngineMode, toggleEngineMaster, toggleManualStart} from "./engine-logic.mjs";
import {ACCESS_ADVICE, accessOpenText} from "./access-logic.mjs";
import {startBlockedBy} from "./ground-logic.mjs";
import {openStartCheck} from "./start-checks-logic.mjs";
import {startedEarly} from "./start-talk-logic.mjs";
import {NONE, ON, overheadButton, multiPosition, twoPosition} from "./controls-kit.mjs";

// Degrees between ON and OFF, a320.flightdeck.xml. The model is drawn with both levers at ON, the front position.
const LEVER_TRAVEL = 55;

/**
 * Asks the ground crew before anything turns an engine. On the real aircraft the switch would still move;
 * refusing it is our own choice, because nobody here can shout at the pilot.
 */
function withClearArea(s, index, action) {
  const blocker = startBlockedBy(s, index);
  if (blocker) return "引擎 " + (index + 1) + " 周圍未淨空：" + blocker + "，不能啟動" + (accessOpenText(s, index) ? "。" + ACCESS_ADVICE : "");
  const wasStarting = engineStarting(s, index), message = action(s, index);
  const open = wasStarting || !engineStarting(s, index) ? "" : openStartCheck(s)?.open(s) || startedEarly(s, index);
  return message + (open && "。注意：" + open);
}

function engineState(s, i) {
  const e = s.engines[i];
  if (e.fault) return "啟動失敗";
  if (engineRunning(s, i)) return runningText(e.n1);
  if (engineStarting(s, i)) return "N2 " + Math.floor(e.n2) + "%";
  return e.phase === "stopping" ? "停轉中" : s.engineMasters[i] ? "未啟動" : "關閉";
}

const master = (index, id, off) => ({
  ...twoPosition({
    id, positions: ["ON", "OFF"], isOn: s => s.engineMasters[index], kind: "lever", stops: [0, off],
    selectFirst: true, // two positions only, but it stops an engine: on the real lever one has to pull first
    toggle: s => s.engineMasters[index] ? toggleEngineMaster(s, index) : withClearArea(s, index, toggleEngineMaster)
  }),
  label: "ENG MASTER " + (index + 1), panelLabel: "MASTER " + (index + 1), group: "eng", place: [1, 1 + 2 * index], views: ["aftPedestal", "pedestal"],
  help: "供油並啟動 " + (index + 1) + " 號引擎；要先有引氣，並把 ENG MODE 轉到 IGN/START。",
  sound: "lever",
  stateText: s => engineState(s, index)
});

export const ENGINE_CONTROLS = [
  master(0, "Lcutoff", LEVER_TRAVEL), master(1, "Rcutoff", -LEVER_TRAVEL), // the two axes in the model point in opposite directions
  {
    ...multiPosition({
      id: "eng_mode", positions: ENGINE_MODES, position: s => s.engineMode + 1, select: selectEngineMode, kind: "knob", stops: [-53, 0, 53]
    }),
    label: "ENG MODE", group: "eng", place: [1, 2], views: ["aftPedestal", "pedestal"],
    help: "引擎啟動前轉到 IGN/START，兩具都穩定後轉回 NORM。",
    sound: "switch"
  }
];

const manualStart = index => {
  const id = "Eng" + (index + 1) + "ManStartBtn";
  return {
    id, label: "MAN START " + (index + 1), panelLabel: "MAN ST " + (index + 1), group: "eng", place: [4, 1 + 2 * index], views: ["apu", "overhead"],
    help: "由人員控制 " + (index + 1) + " 號引擎的起動機，用於手動啟動或只轉動引擎；真機有護蓋，本模擬沒有做。",
    operate: s => s.manualStarts[index] ? toggleManualStart(s, index) : withClearArea(s, index, toggleManualStart),
    sound: "button", motion: overheadButton({cover: true}), active: s => s.manualStarts[index], releasedBySystem: () => true,
    legend: s => s.manualStarts[index] ? ON : NONE,
    stateText: s => s.manualStarts[index] ? "起動中" : "關閉",
    lamps: {[id + "2O"]: s => hasDc(s) && s.manualStarts[index]}
  };
};
export const MANUAL_START_CONTROLS = [manualStart(0), manualStart(1)];
