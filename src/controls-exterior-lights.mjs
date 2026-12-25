// SPDX-License-Identifier: GPL-2.0-only
// Control table: exterior light switches and windshield wipers. BEACON is in controls-lights.mjs.
import {LANDING_POSITIONS, NAV_LOGO_POSITIONS, NOSE_POSITIONS, STROBE_POSITIONS, WIPER_POSITIONS,
  selectLanding, selectNavLogo, selectNose, selectStrobe, selectWiper, toggleTurnoff, toggleWing} from "./exterior-lights-logic.mjs";
import {multiPosition, twoPosition} from "./controls-kit.mjs";

const shared = {group: "exterior", views: ["apu", "overhead"], sound: "switch"};
// Overhead switches point aft for ON. Angles from a320.flightdeck.xml.
const threeWay = (id, label, place, positions, position, select, help, travel = 30) => ({
  ...shared, ...multiPosition({id, positions, position, select, kind: "switch", stops: [travel, 0, -travel]}), label, place, help
});
const twoWay = (id, label, place, field, toggle, help) => ({
  ...shared, label, place, help,
  ...twoPosition({
    id, isOn: s => s.exteriorLights[field], toggle, kind: "switch", stops: [30, -30]
  })
});
const landing = (id, label, side) => threeWay(id, label, [3, 1 + side], LANDING_POSITIONS,
  s => s.exteriorLights.landing[side], (s, position) => selectLanding(s, side, position), (side ? "右" : "左") + "側落地燈：收起、放出不亮，或放出並點亮；收到起飛許可後才開。");
const wiper = (id, label, side) => ({
  ...shared, label, place: [4, 1 + side],
  ...multiPosition({
    id, positions: WIPER_POSITIONS, position: s => s.wipers[side],
    select: (s, position) => selectWiper(s, side, position), kind: "knob", stops: [0, 65, 130]
  }),
  help: "切換" + (side ? "右" : "左") + "側擋風玻璃雨刷的速度。"
});

export const EXTERIOR_LIGHT_CONTROLS = [
  threeWay("StrobeLtSwtch", "STROBE", [1, 1], STROBE_POSITIONS, s => s.exteriorLights.strobe, selectStrobe, "翼尖與機尾的白色閃光燈：AUTO 離地就閃、落地就停；進跑道之前轉到 ON。"),
  twoWay("WingLtSwtch", "WING", [1, 3], "wing", toggleWing, "照亮機翼前緣，方便檢查結冰。"),
  {...threeWay("NavLogoLtSwtch", "NAV & LOGO", [2, 1], NAV_LOGO_POSITIONS, s => s.exteriorLights.navLogo, selectNavLogo, "左紅右綠的航行燈與垂直尾翼照明，停機位上有電就開；1 和 2 各用一組燈，亮起來一樣。", 35),
    stateText: s => ["關閉", "第 1 組", "第 2 組"][s.exteriorLights.navLogo]},
  {...twoWay("TurnoffLtSwtch", "RWY TURN OFF", [2, 2], "turnoff", toggleTurnoff, "照亮機頭兩側的地面，轉彎時使用；地勤走開後才開。"), panelLabel: "TURN OFF"},
  landing("LandingLtSwtch", "LAND L", 0), landing("LandingLtRSwtch", "LAND R", 1),
  threeWay("NoseLtSwtch", "NOSE", [3, 3], NOSE_POSITIONS, s => s.exteriorLights.nose, selectNose, "鼻輪支柱上的燈：TAXI 只亮滑行燈，地勤走開後才開；T.O 加亮起飛燈，收到起飛許可後才開。"),
  wiper("LeftWiperKnb", "WIPER L", 0), wiper("RightWiperKnb", "WIPER R", 1)
];
