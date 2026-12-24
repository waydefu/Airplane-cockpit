// SPDX-License-Identifier: GPL-2.0-only
// System display (lower ECAM screen): which page is shown, the common frame, and the table of pages.
// To add a page: write {fields, paint} in one of the displays-sd-*-logic modules and register it in PAGES.
import {engineRunning, engineStarting} from "./engine-logic.mjs";
import {TAKEOFF_PHASES} from "./takeoff-program-logic.mjs";
import {COLORS as C, LINES, readFields, textWidth} from "./displays-pen-logic.mjs";
import {APU_PAGE, BLEED_PAGE, ELEC_PAGE} from "./displays-sd-power-logic.mjs";
import {ENGINE_PAGE, FUEL_PAGE, HYDRAULIC_PAGE} from "./displays-sd-engine-logic.mjs";
import {DOOR_PAGE, FLIGHT_CONTROL_PAGE, WHEEL_PAGE} from "./displays-sd-aircraft-logic.mjs";

const PAGES = Object.freeze({
  ENG: ENGINE_PAGE, BLEED: BLEED_PAGE, ELEC: ELEC_PAGE, HYD: HYDRAULIC_PAGE, FUEL: FUEL_PAGE, APU: APU_PAGE,
  DOOR: DOOR_PAGE, WHEEL: WHEEL_PAGE, "F/CTL": FLIGHT_CONTROL_PAGE
});
export const SD_PAGES = Object.freeze(Object.keys(PAGES));

const eitherEngine = (s, test) => test(s, 0) || test(s, 1);

/** From the roll until the demonstration ends the engines are what counts; an aircraft that gives up looks at its brakes. */
const inTakeoff = ({phase}) => TAKEOFF_PHASES.includes(phase) && phase !== "stopping" && phase !== "stopped";

/** The page the system would choose. The APU page comes with MASTER; `holdApu` keeps it for a while after AVAIL. */
function automaticPage(s, holdApu) {
  if (inTakeoff(s.motion)) return "ENG";
  if (s.engineMode !== 0 || eitherEngine(s, engineStarting)) return "ENG";
  if (s.apuAvailable ? holdApu : s.apuMaster) return "APU";
  return eitherEngine(s, engineRunning) ? "WHEEL" : "DOOR";
}
export const sdPage = (s, holdApu = false) => s.sdPage || automaticPage(s, holdApu);
export const sdFields = page => PAGES[page].fields;

export function sdModel(s, holdApu) {
  const page = sdPage(s, holdApu);
  return {page, time: s.scene?.timeText || "", ...readFields(PAGES[page].fields, s)};
}

/** "14 H 32" from a scene time such as "14:32". */
export function clockText(raw) {
  const match = /(?:^|\D)(\d{1,2}):(\d{2})/.exec(raw || "");
  return match ? match[1].padStart(2, "0") + " H " + match[2] : "";
}

function frame(p, m) {
  const {line, text} = p, time = clockText(m.time);
  text(m.page, 16, 24, 19, C.white);
  line(C.white, LINES.scale, 14, 40, 18 + textWidth(m.page, 19), 40);
  line(C.scale, LINES.frame, 8, 436, 504, 436);
  for (const x of [164, 338]) line(C.scale, LINES.frame, x, 436, x, 488);
  // Air temperatures and gross weight are not simulated.
  [["TAT", 452], ["SAT", 474]].forEach(([name, y]) => {
    text(name, 16, y, 12, C.white);
    text("XX", 74, y, 13, C.amber);
    text("°C", 116, y, 11, C.cyan);
  });
  if (time) text(time, 251, 463, 18, C.green, .5);
  text("GW", 352, 463, 13, C.white);
  text("-----", 396, 463, 14, C.cyan);
  text("KG", 474, 463, 11, C.cyan);
  p.mark();
}

export function paintSd(p, m) {
  frame(p, m);
  PAGES[m.page].paint(p, m);
}
