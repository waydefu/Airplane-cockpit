// SPDX-License-Identifier: GPL-2.0-only
// Control table: fuel pumps, cross-feed and centre tank mode.
import {hasAc, hasDc} from "./electrical-logic.mjs";
import {PUMP_TANK, pumpRunning, toggleCentreMode, toggleCrossfeed, toggleFuelPump} from "./fuel-logic.mjs";
import {NONE, OFF, ON, MAN, FAULT, overheadButton} from "./controls-kit.mjs";

const shared = {group: "fuel", views: ["power", "overhead"], sound: "button", motion: overheadButton()};
const TANKS = [["L", "左翼"], ["CTR", "中央"], ["R", "右翼"]];
const CENTRE = 1;

const pump = (id, index) => {
  const tank = PUMP_TANK[index], [mark, name] = TANKS[tank], number = index % 2 + 1;
  const isOn = s => s.fuel.pumps[index];
  // Low pressure. The centre pumps stop by design when that tank is empty, so they do not count as a fault.
  const fault = s => tank !== CENTRE && isOn(s) && hasAc(s) && !pumpRunning(s, index);
  return {
    ...shared, id, label: mark + " TK PUMP " + number, panelLabel: mark + " " + number,
    help: "開關" + name + "油箱的 " + number + " 號燃油泵。",
    operate: s => toggleFuelPump(s, index), active: isOn,
    legend: s => !isOn(s) ? OFF : fault(s) ? FAULT : NONE,
    stateText: s => !isOn(s) ? "關閉" : pumpRunning(s, index) ? "運轉中" : "未運轉",
    lamps: {[id + "1F"]: s => hasDc(s) && fault(s), [id + "2O"]: s => hasDc(s) && !isOn(s)}
  };
};

/** Buttons in the order of PUMP_TANK. */
export const PUMP_BUTTONS = ["LFuelTank1Btn", "LFuelTank2Btn", "CFuelTank1Btn", "CFuelTank2Btn", "RFuelTank1Btn", "RFuelTank2Btn"];
export const FUEL_CONTROLS = [
  ...PUMP_BUTTONS.map(pump),
  {
    ...shared, id: "FuelXFeedBtn", label: "FUEL X FEED", panelLabel: "X FEED",
    help: "打開左右油路之間的交輸活門，讓一側的油供應兩具引擎。",
    operate: toggleCrossfeed, active: s => s.fuel.crossfeed,
    legend: s => s.fuel.crossfeed ? {...ON, tone: "white"} : NONE,
    stateText: s => s.fuel.crossfeed ? "開啟" : "關閉",
    lamps: {FuelXFeedBtn1O: s => hasDc(s) && s.fuel.crossfeed, FuelXFeedBtn2O: s => hasDc(s) && s.fuel.crossfeed}
  },
  {
    ...shared, id: "FuelModeBtn", label: "FUEL MODE SEL", panelLabel: "MODE SEL",
    help: "選擇中央油箱的泵由系統自動停止，或由人員自行控制。",
    operate: toggleCentreMode, active: s => s.fuel.centreManual,
    legend: s => s.fuel.centreManual ? MAN : NONE,
    stateText: s => s.fuel.centreManual ? "手動" : "自動",
    lamps: {FuelModeBtn2O: s => hasDc(s) && s.fuel.centreManual}
  }
];
