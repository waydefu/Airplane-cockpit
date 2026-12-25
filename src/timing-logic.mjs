// SPDX-License-Identifier: GPL-2.0-only
// The one table of real aircraft and ground-handling durations: value, unit, certainty and source key. Facts only; the
// keys and the list of uncertain entries are in docs/REFERENCES.zh-TW.md section 9. The page
// uses the times of the inertial units, the APU and the ground services; most others still wait to be connected.
// Certainty: 高, 中, 低–中, 低 or 示意 (no source found, our own choice). No original A320neo/LEAP FCOM or AMM was
// read; the computer self-test times come from simulators or unofficial material. Treat 低–中, 低 and 示意 as
// illustrative. UNOFFICIAL: material seen on the web that cannot be cited.

const t = (value, unit, certainty, source) => Object.freeze({value, unit, certainty, source});
const points = list => Object.freeze(list.map(point => Object.freeze(point)));

export const TIMES = Object.freeze({
  // Inertial reference. The full alignment depends on latitude, see alignSeconds.
  alignAtEquator: t(300, "s", "低", "F3"),        // divided by cos(latitude) up to alignFormulaMaxLatitude
  alignFormulaMaxLatitude: t(60, "°", "低", "F3"),
  alignHighLatitude: t(600, "s", "低", "F3"),     // above the formula range
  alignPolarMinLatitude: t(73, "°", "低", "F3"),
  alignPolar: t(1020, "s", "低", "F3"),
  attitudeValid: t(30, "s", "示意", "UNOFFICIAL"), // FlyByWire uses 28
  airDataValid: t(3, "s", "低", "SIM"),          // only simulators give a number, 0 to 18
  headingValid: t(300, "s", "示意", "UNOFFICIAL"), // FlyByWire: below 120 s of alignment left, 211 at Songshan
  onBatDelay: t(2, "s", "示意", "UNOFFICIAL"),     // FlyByWire uses 10.5
  onBatLamp: t(5, "s", "低", "F1"),               // FlyByWire uses 5.5
  fastAlign: t(30, "s", "示意", "UNOFFICIAL"),     // FlyByWire uses 180
  fastAlignWindow: t(5, "s", "低", "F3"),

  // Self tests after power.
  displayTest: t(15, "s", "低", "F3"),            // PFD, ND, E/WD, SD; FlightGear uses 35 to 40
  displayTestLongest: t(40, "s", "中", "R6"),    // waiting for automatic recovery after a fault
  displayOffKeeps: t(10, "s", "低", "SIM"),      // a shorter loss does not repeat the test
  warningComputerTest: t(50, "s", "低", "F2"),    // FlyByWire's code uses 5
  mcduTest: t(45, "s", "示意", "UNOFFICIAL"),
  guidanceComputerTest: t(120, "s", "示意", "UNOFFICIAL"), // FlyByWire uses 30
  fcuTest: t(10, "s", "示意", "UNOFFICIAL"),       // FlyByWire uses 4
  standbyTest: t(90, "s", "低", "F3"),            // ISIS, counted from the batteries
  apuPageHold: t(10, "s", "高", "F2"),           // APU page stays after AVAIL

  // APU, all from the APS3200.
  apuSelfTest: t(3, "s", "低", "F1"),             // while the flap opens
  apuFlapOpen: t(20, "s", "示意", "UNOFFICIAL"),   // simulators: 6 to 12
  apuStarterToIgnition: t(1.5, "s", "中", "R2"), // the speed curve starts after this
  apuStartToAvail: t(46, "s", "中", "R2"),       // flap already open
  apuStartN: t(points([[0, 0], [2, 11], [5, 20], [10, 29], [15, 36], [20, 45], [25, 56], [30, 67], [35, 77], [40, 88], [43, 96], [45, 100]]),
    "[s, % N]", "中", "R2"),
  apuCooldown: t(120, "s", "低", "F3"),           // from the moment the bleed closes; the FlyByWire page says 60
  apuSpoolDown: t(50, "s", "低–中", "R2"),
  apuStopN: t(points([[0, 100], [1, 78], [2, 61], [3, 48], [5, 32], [7, 23], [10, 17], [15, 11], [20, 8], [30, 4], [40, 2], [49, 0]]),
    "[s, % N]", "低–中", "R2"),
  apuFlapCloseN: t(7, "% N", "低", "F1"),        // flap closes and a new start is possible below this
  apuFlapClose: t(20, "s", "低", "STUDY"),

  // Engine, LEAP-1A26. N2 marks and the time after ENG MASTER at which this simulation reaches them.
  engineStart: t(53.5, "s", "高", "R7"),         // unchanged; published 50 to 60 in total, the points between are 低
  engineFuelOnAt: t(11.75, "s", "低", "F1"),
  engineIgnitionN2Min: t(16, "% N2", "低", "F1"),
  engineIgnitionN2Max: t(20, "% N2", "低", "F1"),
  engineLightOffAt: t(16.25, "s", "低", "F1"),
  starterCutoutN2: t(63, "% N2", "中", "R9"),
  starterCutoutAt: t(47, "s", "中", "R9"),
  ignitionOffN2: t(55, "% N2", "低–中", "R8"),
  ignitionOffAt: t(40, "s", "低–中", "R8"),
  coldMotoring: t(0, "s", "低", "R8"),           // warm-engine motoring is not simulated
  engineWarmUp: t(300, "s", "中", "R8"),         // cold engine, idle and taxi count
  engineWarmUpWarm: t(180, "s", "中", "R8"),
  engineCoolDown: t(180, "s", "中", "R8"),       // before shutdown; a reminder only
  engineSpinDown: t(40.5, "s", "示意", "OWN"),   // to 1 % N2; simulators differ twofold
  engineStopped: t(47, "s", "示意", "OWN"),
  engineNoAirAbort: t(10, "s", "示意", "OWN"),
  egtCoolingTau: t(90, "s", "示意", "OWN"),
  oilWarmingTau: t(150, "s", "示意", "OWN"),

  // Bleed air, hydraulics, surfaces, doors and gear.
  ductPressure: t(1, "s", "低", "F1"),
  apuBleedValve: t(1, "s", "低", "F1"),
  crossBleedValve: t(5, "s", "低", "F1"),
  packReopen: t(60, "s", "低", "R10"),           // disputed, 30 or 20 to 90; packs stay shut between the two starts
  hydraulicPressureUp: t(6, "s", "低", "F1"),    // simulators: 5 to 20
  ptuAfterCargoDoor: t(40, "s", "低–中", "R2"),
  slatsToOne: t(13.3, "s", "低", "F1"),
  slatsToFull: t(20, "s", "低", "F1"),
  flapsToFull: t(34, "s", "示意", "F1"),         // simulators contradict each other, 15 or 34
  spoilerTravel: t(1.4, "s", "低", "F1"),
  surfaceDroop: t(20, "s", "示意", "OWN"),
  surfaceRecover: t(3, "s", "示意", "OWN"),
  doorTravel: t(5, "s", "示意", "OWN"),
  cargoDoorTravel: t(20, "s", "示意", "OWN"),
  gearExtend: t(16, "s", "高", "R11"),           // published 15 to 17
  gearRetract: t(10, "s", "低", "SIM"),

  // Ground services: getting into place (with door and hook-up), work, leaving.
  powerArrive: t(49, "s", "中", "R12"),
  powerWork: t(1, "s", "中", "R12"),
  powerLeave: t(50, "s", "中", "R12"),
  stairsArrive: t(120, "s", "高", "A4"),
  stairsLeave: t(90, "s", "高", "A4"),
  boardingRate: t(12, "人/分/門", "高", "A4"),
  deboardingBridgeRate: t(20, "人/分", "高", "A4"),
  deboardingStairsRate: t(18, "人/分", "高", "A4"),
  lastSeatingAndCount: t(120, "s", "高", "A4"),
  cargoArrive: t(120, "s", "高", "A4"),
  cargoContainer: t(90, "s", "高", "A4"),        // to unload one, and again to load one
  cargoForwardContainers: t(3, "個", "高", "A4"),
  cargoAftContainers: t(4, "個", "高", "A4"),
  cargoLeave: t(90, "s", "高", "A4"),
  bulkLoadRate: t(120, "kg/分", "高", "A4"),     // loose bags into the hold
  fuelArrive: t(150, "s", "高", "A4"),
  fuelRate: t(1250, "L/分", "高", "A4"),
  fuelWork: t(300, "s", "高", "A4"),             // 5,000 kg, about 6,250 l, at the highest rate
  fuelLeave: t(150, "s", "高", "A4"),
  cateringArrive: t(120, "s", "高", "A4"),
  cateringTrolley: t(72, "s", "高", "A4"),
  cateringTrolleysFront: t(4, "台", "高", "A4"), // door 1R
  cateringTrolleysAft: t(7, "台", "高", "A4"),   // door 4R
  cateringDoorMove: t(120, "s", "高", "A4"),
  cateringLeave: t(90, "s", "高", "A4"),
  clearanceArrive: t(14, "s", "示意", "OWN"),
  clearanceWork: t(5, "s", "示意", "OWN"),
  clearanceLeave: t(1, "s", "示意", "OWN"),
  towArrive: t(31, "s", "中", "R12"),
  towPrepare: t(103, "s", "中", "R12"),
  pushback: t(89, "s", "中", "R12"),             // a mean; the real time follows from distance and speed
  towDisconnect: t(83, "s", "中", "R12"),
  turnaroundFull: t(2640, "s", "高", "A4"),      // 44 minutes, to check totals only
  turnaroundOutstation: t(1320, "s", "高", "A4")
});

/** Seconds of a full inertial alignment at this latitude (degrees). */
export function alignSeconds(latitude) {
  const degrees = Math.abs(latitude);
  if (degrees > TIMES.alignPolarMinLatitude.value) return TIMES.alignPolar.value;
  if (degrees > TIMES.alignFormulaMaxLatitude.value) return TIMES.alignHighLatitude.value;
  return Math.round(TIMES.alignAtEquator.value / Math.cos(degrees * Math.PI / 180));
}

/** True for a value that must be shown as illustrative. */
export const illustrative = key => TIMES[key].certainty.startsWith("低") || TIMES[key].certainty === "示意";

/** 251.2 → "4:12" */
export function countdown(seconds) {
  const left = Math.ceil(seconds - TIME_SLACK);
  return Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
}

/** Slack for sums of many small time steps, in seconds. */
export const TIME_SLACK = 1e-6;
/** A time step the rules can use: finite and not negative. */
export const usableSeconds = seconds => (Number.isFinite(seconds) && seconds > 0 ? seconds : 0);
