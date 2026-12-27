// SPDX-License-Identifier: GPL-2.0-only
// The cabin before the take-off: on the way to the runway the purser reports that it is ready, and the captain answers. Without the
// report nobody asks for the runway. Pure rules. 示意: our own words and seconds; what the cabin crew does meanwhile is not shown.
//
// It is not saved: in a flight that is opened again on the way or at the holding point the report comes once more. Later than that
// the runway has been asked for, which nobody does without the report: it counts as given. After the clearance it would come too late.
import {CABIN_REPORT} from "./departure-texts.mjs";

const TAXIED = 60, AT_HOLDING = 3;         // seconds of taxiing after which the cabin is ready, and at the holding point at the latest
const ANSWERS = 3.5, OVER = 8;             // seconds after the report
export const NOT_REPORTED = -1, REPORTED_BEFORE = OVER;

/** s.departure.cabin: seconds since the report, or NOT_REPORTED. */
export const cabinReported = s => s.departure.cabin >= 0;
export function advanceCabinReport(s, seconds) {
  const d = s.departure;
  if (cabinReported(s)) d.cabin += seconds;
  else if (d.stage === "taxi" && d.seconds >= TAXIED || d.stage === "holding" && d.seconds >= AT_HOLDING) d.cabin = 0;
}
/** What the bar shows of it, or "". */
export function cabinReportText(s) {
  const {cabin} = s.departure;
  return !cabinReported(s) || cabin >= OVER ? "" : cabin < ANSWERS ? "座艙長：「" + CABIN_REPORT.ready + "」" : "機長：「" + CABIN_REPORT.answer + "」";
}
