// SPDX-License-Identifier: GPL-2.0-only
// The one clock while the aircraft moves. Pure rules.
// Movement and systems advance in steps that are always equally long and always follow each other in the same order. Faster
// time only makes more of them, so the aircraft ends in exactly the same place, however fast the pictures come.
// A clock is plain data: saved in the middle and loaded again, it goes on as if nothing had happened.

const TICK = .01;                            // seconds; both steps below are whole numbers of ticks
const MOTION_TICKS = 2, SYSTEM_TICKS = 25;
export const MOTION_STEP = TICK * MOTION_TICKS;  // 1/50 s
export const SYSTEM_STEP = TICK * SYSTEM_TICKS;  // 1/4 s, the longest step of sim.mjs
export const FACTORS = Object.freeze([1, 2, 4]);
// A picture that comes later than this, or a hidden page, does not make the aircraft jump: that time is lost, not made up.
export const LONGEST_FRAME = .25;

export const newClock = () => ({ticks: 0, owed: 0, factor: 1, paused: false});
export const clockSeconds = clock => clock.ticks * TICK;

function run(clock, seconds, {motion, system}) {
  clock.owed += seconds;
  // The small allowance keeps rounding from leaving a step behind.
  while (clock.owed >= TICK - 1e-9) {
    clock.owed = Math.max(0, clock.owed - TICK);
    clock.ticks++;
    if (clock.ticks % MOTION_TICKS === 0) motion(MOTION_STEP);
    if (clock.ticks % SYSTEM_TICKS === 0) system(SYSTEM_STEP);
    if (clock.paused) clock.owed = 0;        // a step may stop the clock
  }
}
/** Passes the time of one picture on: `seconds` since the last one. `steps` = {motion(seconds), system(seconds)}. */
export function passFrame(clock, seconds, steps) {
  if (clock.paused || !(seconds > 0)) return;
  run(clock, Math.min(seconds, LONGEST_FRAME) * clock.factor, steps);
}
/** For tests: lets this much time pass at once. */
export function skip(clock, seconds, steps) {
  if (!clock.paused) run(clock, seconds, steps);
}
