// SPDX-License-Identifier: GPL-2.0-only
// Control table: the ECAM keys that choose a page of the lower display. PRESS, COND, ALL, STS, RCL, CLR, T.O CONFIG
// and EMER CANC have no function yet and answer as view-only parts.
import {hasAc} from "./electrical-logic.mjs";
import {NONE, glareshieldButton} from "./controls-kit.mjs";

const SELECTED = Object.freeze({text: "SEL", tone: "green"});

/** Pressing the key of the page already chosen returns to the automatic page. */
function choosePage(s, page) {
  if (!hasAc(s)) return "顯示器沒有交流電";
  s.sdPage = s.sdPage === page ? "" : page;
  return s.sdPage ? "系統顯示器 → " + page : "系統顯示器 → 自動選頁";
}
const key = (id, page, shows) => ({
  id, label: "ECAM " + page, panelLabel: page, group: "ecam", views: ["pedestal"],
  help: "在下方系統顯示器顯示" + shows + "，再按一次回到自動選頁。",
  operate: s => choosePage(s, page),
  sound: "fcu", motion: {...glareshieldButton(), push: [-.164006, -.986459, 0]}, // the keys sit on the pedestal and go down
  active: s => s.sdPage === page, releasedBySystem: s => !hasAc(s),
  legend: s => s.sdPage === page ? SELECTED : NONE,
  stateText: s => s.sdPage === page ? "顯示中" : "",
  lamps: {[id + "_led"]: s => hasAc(s) && s.sdPage === page}
});

export const ECAM_CONTROLS = [
  key("ecam_eng", "ENG", "引擎頁"), key("ecam_bleed", "BLEED", "引氣頁"), key("ecam_elec", "ELEC", "電力頁"),
  key("ecam_hyd", "HYD", "液壓頁"), key("ecam_fuel", "FUEL", "燃油頁"), key("ecam_apu", "APU", "APU 頁"),
  key("ecam_door", "DOOR", "艙門頁"), key("ecam_wheel", "WHEEL", "機輪頁"), key("ecam_fctl", "F/CTL", "飛行控制頁")
];
