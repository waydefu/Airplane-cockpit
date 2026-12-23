// SPDX-License-Identifier: GPL-2.0-only
// The one clock of the simulation. Pure rules; runner.mjs is the only one that lets it run.
// Movement and systems advance in steps that are always equally long and always follow each other in the same order. Faster
// time only makes more of them, so the aircraft ends in exactly the same place, however fast the pictures come.
// What the clock still owes is real time. So a speed that is changed inside a step holds from the next tick on, and a
// warning in the middle of a picture really ends the fast time.

const TICK = .01;                            // seconds; both steps below are whole numbers of ticks
const MOTION_TICKS = 2, SYSTEM_TICKS = 25;
export const MOTION_STEP = TICK * MOTION_TICKS;  // 1/50 s
export const SYSTEM_STEP = TICK * SYSTEM_TICKS;  // 1/4 s, the longest step of sim.mjs
export const FACTORS = Object.freeze([1, 2, 4, 8, 16]);
// A picture that comes later than this, or a hidden page, does not make the aircraft jump: that time is lost, not made up.
export const LONGEST_FRAME = .25;
const DOUBLING_SECONDS = .7;                 // real seconds in which an eased speed doubles or halves, 示意

/** owed: real seconds not yet passed on; speed: how many times faster than real; goal: the speed it is going to. */
export const newClock = () => ({ticks: 0, owed: 0, speed: 1, goal: 1, paused: false});
export const clockSeconds = clock => clock.ticks * TICK;

/** Wants another speed: `atOnce` from the next tick on, otherwise from the next picture on. */
export function setGoal(clock, factor, atOnce) {
  clock.goal = factor;
  if (atOnce) clock.speed = factor;
}
function eased({speed, goal}, seconds) {
  const change = 2 ** (seconds / DOUBLING_SECONDS);
  return goal > speed ? Math.min(goal, speed * change) : Math.max(goal, speed / change);
}

function run(clock, seconds, {motion, system}) {
  clock.owed += seconds;
  // The small allowance keeps rounding from leaving a step behind.
  while (clock.owed * clock.speed >= TICK - 1e-9) {
    clock.owed = Math.max(0, clock.owed - TICK / clock.speed);
    clock.ticks++;
    if (clock.ticks % MOTION_TICKS === 0) motion(MOTION_STEP);
    if (clock.ticks % SYSTEM_TICKS === 0) system(SYSTEM_STEP);
    if (clock.paused) clock.owed = 0;        // a step may stop the clock
  }
}
/**
 * Passes the real time of one picture on: `seconds` since the last one. `steps` = {motion(seconds), system(seconds)}.
 * longest: what is later than this is lost. ease: the speed runs smoothly to its goal, for an aircraft that moves.
 */
export function passFrame(clock, seconds, steps, {longest = LONGEST_FRAME, ease = false} = {}) {
  if (clock.paused || !(seconds > 0)) return;
  const real = Math.min(seconds, longest);
  clock.speed = ease ? eased(clock, real) : clock.goal;
  run(clock, real, steps);
}
/** How far the picture is between the state before the last step of movement (0) and the one after it (1). */
export const motionShare = clock => (clock.ticks % MOTION_TICKS + Math.min(1, clock.owed * clock.speed / TICK)) / MOTION_TICKS;
/** For tests: lets this much simulated time pass at once. */
export function skip(clock, seconds, steps) {
  if (!clock.paused) run(clock, seconds / clock.speed, steps);
}
