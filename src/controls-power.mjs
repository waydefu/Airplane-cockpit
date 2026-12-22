// SPDX-License-Identifier: GPL-2.0-only
// Control tables: batteries, ground power, APU and inertial selectors; engine generators; bleed air and packs.
import {hasAc, hasDc, toggleBattery, toggleExternalPower, toggleApuGenerator,
  generatorOnline, toggleGenerator, toggleBusTie} from "./electrical-logic.mjs";
import {CROSS_BLEED_POSITIONS, packFlowing, selectCrossBleed, toggleEngineBleed, togglePack} from "./bleed-logic.mjs";
import {toggleApuMaster, startApu, toggleApuBleed, apuStartPercent} from "./apu-logic.mjs";
import {NONE, OFF, ON, AVAIL, FAULT, onOff, overheadButton, turning, multiPosition} from "./controls-kit.mjs";

const battery = index => {
  const id = "BatteryBtn" + (index + 1), label = "BAT " + (index + 1);
  return {
    id, label, group: "elec", views: ["power"],
    help: "把 " + (index + 1) + " 號電池接上直流電，冷艙從這裡開始。",
    operate: s => toggleBattery(s, index),
    sound: "button", motion: overheadButton(), active: s => s.batteries[index],
    legend: s => s.batteries[index] ? NONE : OFF,
    stateText: s => s.batteries[index] ? "自動" : "關閉",
    lamps: {[id + "2O"]: s => hasDc(s) && !s.batteries[index]}
  };
};

// s.ir 是旋鈕的機械位置，沒有電也能轉；慣性資料是否有效另外看供電。
function turnInertial(s, index) {
  s.ir[index] = !s.ir[index];
  return "ADIRS " + (index + 1) + " → " + (s.ir[index] ? "NAV（示意）" : "OFF") + (s.ir[index] && !hasAc(s) ? "（無 AC 電源，尚未運作）" : "");
}
const inertial = index => ({
  id: "IR" + (index + 1) + "ModeKnb", label: "ADIRS " + (index + 1), group: "irs", panelLabel: "IR " + (index + 1), views: ["overhead"],
  help: "選擇第 " + (index + 1) + " 組慣性系統的模式，轉到 NAV 後立即可用，本模擬沒有對準程序。",
  operate: s => turnInertial(s, index),
  sound: "switch", motion: turning("knob", [-35, 0], s => s.ir[index] ? 0 : -35),
  legend: s => s.ir[index] ? {text: "NAV", tone: "white"} : OFF,
  stateText: s => s.ir[index] ? (hasAc(s) ? "導航" : "等待供電") : "關閉"
});

export const POWER_CONTROLS = [
  battery(0), battery(1),
  {
    id: "ExtPwrBtn", label: "EXT PWR", group: "elec", views: ["power"],
    help: "使用地面電源車的電力，機上螢幕會亮起。",
    operate: toggleExternalPower,
    sound: "button", motion: overheadButton(), active: s => s.externalPower,
    legend: s => s.externalPower ? ON : s.externalConnected ? AVAIL : NONE,
    stateText: s => s.externalPower ? "供電中" : s.externalConnected ? "可接通" : "未連接",
    // 地面電源接上插座時 AVAIL 由外部電源本身點亮，冷艙也看得到。
    lamps: {
      ExtPwrBtn1A: s => s.externalConnected && !s.externalPower,
      ExtPwrBtn2O: s => s.externalConnected && s.externalPower
    }
  },
  {
    id: "APUMasterBtn", label: "APU MASTER", group: "apu", panelLabel: "MASTER SW", views: ["apu"],
    help: "打開機尾輔助動力（APU）的主開關，之後才能啟動。",
    operate: toggleApuMaster,
    sound: "button", motion: overheadButton(), active: s => s.apuMaster,
    legend: s => s.apuMaster ? ON : NONE,
    stateText: s => onOff(s.apuMaster),
    lamps: {APUMasterBtn2O: s => hasDc(s) && s.apuMaster}
  },
  {
    id: "APUStartBtn", label: "APU START", group: "apu", panelLabel: "START", views: ["apu"],
    help: "啟動 APU，就緒後會亮起 AVAIL。",
    operate: startApu,
    sound: "button", motion: overheadButton(), active: s => s.apuStarting, releasedBySystem: () => true,
    legend: s => s.apuAvailable ? AVAIL : s.apuStarting ? ON : NONE,
    stateText: s => s.apuAvailable ? "已就緒" : s.apuStarting ? "啟動 " + apuStartPercent(s) + "%" : "未啟動",
    lamps: {APUStartBtn1A: s => hasDc(s) && s.apuAvailable, APUStartBtn2O: s => hasDc(s) && s.apuStarting}
  },
  {
    id: "APUGenBtn", label: "APU GEN", group: "apu", views: ["power"],
    help: "讓 APU 的發電機供應全機交流電。",
    operate: toggleApuGenerator,
    sound: "button", motion: overheadButton(), active: s => s.apuGenerator,
    legend: s => s.apuGenerator ? NONE : OFF,
    stateText: s => s.apuGenerator ? "自動" : "關閉",
    lamps: {APUGenBtn2O: s => hasDc(s) && !s.apuGenerator}
  },
  {
    id: "APUBleedBtn", label: "APU BLEED", group: "apu", views: ["apu"],
    help: "把 APU 的壓縮空氣送進機上管路。",
    operate: toggleApuBleed,
    sound: "button", motion: overheadButton(), active: s => s.apuBleed, releasedBySystem: s => !s.apuAvailable,
    legend: s => s.apuBleed ? ON : NONE,
    stateText: s => onOff(s.apuBleed),
    lamps: {APUBleedBtn2O: s => hasDc(s) && s.apuBleed}
  },
  inertial(0), inertial(1), inertial(2)
];

const generatorFault = (s, i) => s.generators[i] && !generatorOnline(s, i);
const generator = index => {
  const id = "Gen" + (index + 1) + "Btn", label = "GEN " + (index + 1);
  return {
    id, label, group: "elec", views: ["power", "overhead"],
    help: "讓 " + (index + 1) + " 號引擎的發電機供電；引擎運轉後才會送電。",
    operate: s => toggleGenerator(s, index),
    sound: "button", motion: overheadButton(), active: s => s.generators[index],
    legend: s => !s.generators[index] ? OFF : hasDc(s) && generatorFault(s, index) ? FAULT : NONE,
    stateText: s => !s.generators[index] ? "關閉" : generatorOnline(s, index) ? "供電中" : "引擎未轉",
    lamps: {[id + "1F"]: s => hasDc(s) && generatorFault(s, index), [id + "2O"]: s => hasDc(s) && !s.generators[index]}
  };
};

export const GENERATOR_CONTROLS = [
  generator(0), generator(1),
  {
    id: "BusTieBtn", label: "BUS TIE", group: "elec", views: ["power", "overhead"],
    help: "連接左右兩條交流匯流排；關閉後外部電源與 APU 都送不進來。",
    operate: toggleBusTie,
    sound: "button", motion: overheadButton(), active: s => s.busTie,
    legend: s => s.busTie ? NONE : OFF,
    stateText: s => s.busTie ? "自動" : "斷開",
    lamps: {BusTieBtn2O: s => hasDc(s) && !s.busTie}
  }
];

const offLamp = (id, isOn) => ({[id + "2O"]: s => hasDc(s) && !isOn(s)});
const engineBleed = index => {
  const id = "Eng" + (index + 1) + "BleedBtn", isOn = s => s.engineBleeds[index];
  return {
    id, label: "ENG " + (index + 1) + " BLEED", panelLabel: "ENG " + (index + 1) + " BLD", group: "eng", views: ["apu", "overhead"],
    help: "讓 " + (index + 1) + " 號引擎供應壓縮空氣，用於空調或啟動另一具引擎。",
    operate: s => toggleEngineBleed(s, index),
    sound: "button", motion: overheadButton(), active: isOn,
    legend: s => isOn(s) ? NONE : OFF,
    stateText: s => isOn(s) ? "自動" : "關閉",
    lamps: offLamp(id, isOn)
  };
};
const pack = index => {
  const id = "ACPack" + (index + 1) + "Btn", isOn = s => s.packs[index];
  return {
    id, label: "PACK " + (index + 1), group: "eng", views: ["apu", "overhead"],
    help: "開關 " + (index + 1) + " 號空調組件；引擎啟動時會自動暫停，把空氣讓給起動機。",
    operate: s => togglePack(s, index),
    sound: "button", motion: overheadButton(), active: isOn,
    legend: s => isOn(s) ? NONE : OFF,
    stateText: s => !isOn(s) ? "關閉" : packFlowing(s, index) ? "送風中" : "沒有氣流",
    lamps: offLamp(id, isOn)
  };
};

export const BLEED_CONTROLS = [
  engineBleed(0), engineBleed(1),
  {
    ...multiPosition({id: "XbleedKnb", positions: CROSS_BLEED_POSITIONS, position: s => s.crossBleed, select: selectCrossBleed}),
    label: "X BLEED", group: "eng", views: ["apu", "overhead"],
    help: "連接左右引氣管路；用一具運轉中的引擎啟動另一具時要轉到 OPEN。",
    sound: "switch", motion: turning("knob", [-50, 50], s => (s.crossBleed - 1) * 50)
  },
  pack(0), pack(1)
];
