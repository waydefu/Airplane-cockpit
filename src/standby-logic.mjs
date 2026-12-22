// SPDX-License-Identifier: GPL-2.0-only
// The standby instrument (ISIS): it runs on battery power and shows nothing useful until it has found the horizon.
// Pure rules.
import {hasDc} from "./electrical-logic.mjs";

/** Counted from the moment the first battery is connected; see REFERENCES. The real time also depends on the motion of the aircraft. */
export const ISIS_INIT_SECONDS = 90;

export const initialStandby = () => ({isisSeconds: 0}); // how long the instrument has had power, up to the end of its preparation
export const isisReady = s => s.standby.isisSeconds >= ISIS_INIT_SECONDS;
export const isisStarting = s => hasDc(s) && !isisReady(s);
export const isisSecondsLeft = s => Math.ceil(ISIS_INIT_SECONDS - s.standby.isisSeconds);

export function advanceStandby(s, seconds) {
  if (isisStarting(s)) s.standby.isisSeconds = Math.min(ISIS_INIT_SECONDS, s.standby.isisSeconds + seconds);
}
/** Without power it forgets everything at once. */
export function settleStandby(s) {
  if (!hasDc(s)) s.standby.isisSeconds = 0;
}
