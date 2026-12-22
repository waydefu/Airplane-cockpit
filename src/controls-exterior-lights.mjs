// SPDX-License-Identifier: GPL-2.0-only
// Control table: exterior light switches and windshield wipers. BEACON is in controls-lights.mjs.
import {LANDING_POSITIONS, NAV_LOGO_POSITIONS, NOSE_POSITIONS, STROBE_POSITIONS, WIPER_POSITIONS,
  selectLanding, selectNavLogo, selectNose, selectStrobe, selectWiper, toggleExteriorLight} from "./exterior-lights-logic.mjs";
import {multiPosition, twoPosition} from "./controls-kit.mjs";

const shared = {group: "exterior", views: ["apu", "overhead"], sound: "switch"};
// Overhead switches point aft for ON. Angles from a320.flightdeck.xml.
const threeWay = (id, label, positions, position, select, help, travel = 30) => ({
  ...shared, ...multiPosition({id, positions, position, select, kind: "switch", stops: [travel, 0, -travel]}), label, help
});
const twoWay = (id, label, field, help) => ({
  ...shared, label, help,
  ...twoPosition({
    id, isOn: s => s.exteriorLights[field], toggle: s => toggleExteriorLight(s, field, label), kind: "switch", stops: [30, -30]
  })
});
const landing = (id, label, side) => threeWay(id, label, LANDING_POSITIONS,
  s => s.exteriorLights.landing[side], (s, position) => selectLanding(s, side, position), (side ? "右" : "左") + "側落地燈：收起、放出不亮，或放出並點亮。");
const wiper = (id, label, side) => ({
  ...shared, label,
  ...multiPosition({
    id, positions: WIPER_POSITIONS, position: s => s.wipers[side],
    select: (s, position) => selectWiper(s, side, position), kind: "knob", stops: [0, 65, 130]
  }),
  help: "切換" + (side ? "右" : "左") + "側擋風玻璃雨刷的速度。"
});

export const EXTERIOR_LIGHT_CONTROLS = [
  threeWay("StrobeLtSwtch", "STROBE", STROBE_POSITIONS, s => s.exteriorLights.strobe, selectStrobe, "翼尖白色閃光燈；自動位置要離地後才會閃。"),
  twoWay("WingLtSwtch", "WING", "wing", "照亮機翼前緣，方便檢查結冰。"),
  threeWay("NavLogoLtSwtch", "NAV & LOGO", NAV_LOGO_POSITIONS, s => s.exteriorLights.navLogo, selectNavLogo, "左紅右綠的航行燈與垂直尾翼照明，兩個位置各用一組燈。", 35),
  {...twoWay("TurnoffLtSwtch", "RWY TURN OFF", "turnoff", "照亮機頭兩側的地面，轉彎時使用。"), panelLabel: "TURN OFF"},
  landing("LandingLtSwtch", "LAND L", 0), landing("LandingLtRSwtch", "LAND R", 1),
  threeWay("NoseLtSwtch", "NOSE", NOSE_POSITIONS, s => s.exteriorLights.nose, selectNose, "鼻輪支柱上的滑行燈與起飛燈。"),
  wiper("LeftWiperKnb", "WIPER L", 0), wiper("RightWiperKnb", "WIPER R", 1)
];
