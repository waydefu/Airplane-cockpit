// SPDX-License-Identifier: GPL-2.0-only
// Waiting times of one unit each: the self test after power, and the warm-up after an engine start. Every function returns
// a new state and changes nothing. Durations are in timing-logic.mjs. Not connected to the simulator yet.
import {TIMES, TIME_SLACK, usableSeconds} from "./timing-logic.mjs";

export const SELF_TESTS = Object.freeze(["displayTest", "warningComputerTest", "mcduTest", "guidanceComputerTest", "fcuTest", "standbyTest"]);
// Only the displays are known to keep a passed test over a short loss. 示意: every other unit repeats it.
const keptFor = key => (key === "displayTest" ? TIMES.displayOffKeeps.value : 0);

const advanced = (elapsed, seconds, end) => (elapsed + seconds >= end - TIME_SLACK ? end : elapsed + seconds);

export const newSelfTest = () => Object.freeze({powered: false, passed: false, elapsed: 0, offFor: 0});

/** `key` is one of SELF_TESTS. A test that was interrupted starts again. */
export function stepSelfTest(test, seconds, powered, key) {
  const dt = usableSeconds(seconds), duration = TIMES[key].value;
  if (!powered) return Object.freeze({...test, powered: false, offFor: Math.min(test.offFor + dt, duration + keptFor(key))});
  const keeps = test.powered || (test.passed && test.offFor < keptFor(key) - TIME_SLACK);
  const elapsed = advanced(keeps ? test.elapsed : 0, dt, duration);
  return Object.freeze({powered: true, passed: elapsed === duration, elapsed, offFor: 0});
}

export const selfTestReady = test => test.powered && test.passed;
/** The running test, or null. */
export function selfTestProgress(test, key) {
  if (!test.powered || test.passed) return null;
  const duration = TIMES[key].value;
  return {id: key, share: test.elapsed / duration, remaining: duration - test.elapsed};
}

export const newWarmUp = () => Object.freeze({running: false, elapsed: 0});

/** `running`: the engine is stable at idle or above. A stop starts the count again (warm engines are not told apart). */
export function stepWarmUp(warm, seconds, running) {
  if (!running) return newWarmUp();
  return Object.freeze({running: true, elapsed: advanced(warm.elapsed, usableSeconds(seconds), TIMES.engineWarmUp.value)});
}

export const warmedUp = warm => warm.running && warm.elapsed === TIMES.engineWarmUp.value;
export function warmUpProgress(warm) {
  const duration = TIMES.engineWarmUp.value;
  if (!warm.running || warm.elapsed === duration) return null;
  return {id: "warmUp", share: warm.elapsed / duration, remaining: duration - warm.elapsed};
}
