// SPDX-License-Identifier: GPL-2.0-only
// Control table: hydraulic pumps and the power transfer unit.
import {hasDc} from "./electrical-logic.mjs";
import {bluePumpRunning, toggleBluePump, toggleEnginePump, togglePtu, toggleYellowPump, yellowPumpRunning} from "./hydraulic-logic.mjs";
import {engineRunning} from "./engine-logic.mjs";
import {NONE, OFF, ON, overheadButton} from "./controls-kit.mjs";

const shared = {group: "hyd", views: ["power", "overhead"], sound: "button", motion: overheadButton()};
// Buttons that are normally in: only OFF is lit. The FAULT lamps stay dark on the ground while nothing is wrong.
const normallyOn = (id, isOn) => ({
  ...shared, id, active: isOn,
  legend: s => isOn(s) ? NONE : OFF,
  lamps: {[id + "2O"]: s => hasDc(s) && !isOn(s)}
});

const enginePump = (id, colour, index) => ({
  ...normallyOn(id, s => s.hydraulics.enginePumps[colour]),
  place: index ? [2, 1] : [1, 1], label: "ENG " + (index + 1) + " PUMP", panelLabel: "ENG " + (index + 1) + (index ? " 黃" : " 綠"),
  help: "讓 " + (index + 1) + " 號引擎帶動" + (index ? "黃" : "綠") + "色液壓系統的泵。",
  operate: s => toggleEnginePump(s, colour),
  stateText: s => !s.hydraulics.enginePumps[colour] ? "關閉" : engineRunning(s, index) ? "運轉中" : "引擎未轉"
});

export const HYDRAULIC_CONTROLS = [
  enginePump("GreenEngPump2", "green", 0),
  {
    ...normallyOn("BlueElecPump", s => s.hydraulics.bluePump),
    place: [1, 2], label: "BLUE ELEC PUMP", panelLabel: "ELEC 藍",
    motion: overheadButton({cover: true}),
    help: "藍色液壓系統的電動泵；在自動位置時，任一引擎運轉就會啟動；真機有護蓋，本模擬沒有做。",
    operate: toggleBluePump,
    stateText: s => !s.hydraulics.bluePump ? "關閉" : bluePumpRunning(s) ? "運轉中" : "自動"
  },
  enginePump("YellowEngPump", "yellow", 1),
  {
    ...shared, id: "YellowElecPump", place: [2, 2], label: "YELLOW ELEC PUMP", panelLabel: "ELEC 黃",
    help: "用電動泵為黃色液壓系統加壓，引擎沒開時也能放襟翼。",
    operate: toggleYellowPump, active: s => s.hydraulics.yellowElecPump,
    legend: s => s.hydraulics.yellowElecPump ? {...ON, tone: "white"} : NONE,
    stateText: s => yellowPumpRunning(s) ? "運轉中" : s.hydraulics.yellowElecPump ? "等待供電" : "關閉",
    lamps: {YellowElecPump2O: s => hasDc(s) && s.hydraulics.yellowElecPump}
  },
  {
    ...normallyOn("PTU2", s => s.hydraulics.ptu),
    place: [1, 3], label: "PTU", help: "動力傳輸裝置：用黃色或綠色系統的壓力，推動另一個系統。",
    operate: togglePtu,
    stateText: s => !s.hydraulics.ptu ? "關閉" : s.hydraulics.ptuRunning ? "運轉中" : "自動"
  }
];
