// SPDX-License-Identifier: GPL-2.0-only
// The only one that lets time pass: one for each page. No DOM: the page calls frame() for every picture and tick() from a
// timer. While the aircraft moves the pictures carry the time, else the timer does; the other call lets nothing pass.
// It knows nothing of the movement: steps, limits and procedures are handed in.
import {alertsOf, newAlerts} from "./alerts-logic.mjs";
import {LONGEST_FRAME, clockSeconds, motionShare, newClock, passFrame, setGoal} from "./clock-logic.mjs";
import {afterStep, endWait, newTime} from "./time-logic.mjs";

const LONGEST_TICK = 120;  // seconds that a parked aircraft makes up after a hidden page
const LATE_TICK = .5;      // a timer later than this was held back by the browser: the time is made up, but not faster than real

/**
 * getState()            the state now; the steps change it in place
 * steps                 {system(s, seconds), motion(s, seconds), pose(s, out)}; the last two are optional.
 *                       system returns a sentence for the user or "", motion a list of calls, pose writes where the aircraft is
 * running(s)            the procedures that go on by themselves, see time-logic.mjs
 * limits(s, running)    how fast time may run now: [{most, why}]
 * needsFrames(s)        the aircraft moves, or may start to within this stage: the pictures carry the time
 * isMoving(s)           it really has speed now: only then a change of the speed of time runs smoothly, else it holds at once
 * onSteps(report)       once per picture at most: {steps, calls, texts, alerts, notes}, notes being what afterStep() returned
 */
export function createRunner({getState, steps, running = () => [], limits = () => [], needsFrames = () => false, isMoving = () => false, onSteps = () => {}}) {
  const clock = newClock(), time = newTime(), before = {}, holds = new Set();
  let until = null;        // ms: real time has been passed on up to here; null: the next call only says what time it is
  let pictures = false, late = false, disposed = false, state = null, report = null, jumps = 0;

  /** What the state asks of the clock. While the aircraft moves the speed runs to its goal, but back to 1 by choice at once. */
  function look() {
    const known = time.alerts, list = running(state), note = afterStep(time, list, limits(state, list), alertsOf(state));
    if (note) report.notes.push(note);
    if (note === "alert") report.alerts.push(...newAlerts(known, time.alerts));
    const wantsReal = time.chosen === 1 && !time.waiting;
    setGoal(clock, late ? 1 : time.factor, !isMoving(state) || wantsReal);
  }
  const inSteps = {
    motion(seconds) {
      steps.pose?.(state, before);
      const calls = steps.motion?.(state, seconds);
      report.steps++;
      if (calls?.length) report.calls.push(...calls);
    },
    system(seconds) {
      const text = steps.system(state, seconds);
      report.steps++;
      if (text) report.texts.push(text);
      look();
      // From here on the pictures carry the time. Nobody saw what is still owed, so it must not move the aircraft.
      if (!pictures && needsFrames(state)) clock.owed = 0;
    }
  };
  function pass(now, options) {
    const seconds = (now - until) / 1000;
    if (!(seconds > 0)) return;
    until = now;
    late = !pictures && seconds > LATE_TICK;
    report = {steps: 0, calls: [], texts: [], alerts: [], notes: []};
    look();
    passFrame(clock, seconds, inSteps, options);
    if (report.steps || report.notes.length) onSteps(report);
  }
  /** False while no time may pass. What goes by meanwhile is never made up, even if nobody called: timers may have been frozen. */
  function ready(now) {
    if (disposed) return false;
    if (until !== null && !holds.size) return true;
    until = Math.max(until ?? now, now);
    return false;
  }

  const runner = {
    /** What the user chose and what holds, see time-logic.mjs. */
    time,
    /** The pose before the last step of movement, to be mixed with the one of the state by `share`. */
    before,
    get share() {return motionShare(clock);},
    /** Simulated seconds since the page was opened. */
    get seconds() {return clockSeconds(clock);},
    /** Grows with every jump: whoever smooths something from picture to picture begins again then. */
    get jumps() {return jumps;},
    /** For every picture, before anything is drawn, with the time stamp of the animation frame (ms). */
    frame(stamp) {
      if (!ready(stamp)) return;
      state = getState();
      if (!needsFrames(state)) return;
      pictures = true;
      pass(stamp, {longest: LONGEST_FRAME, ease: true});
    },
    /** From a timer about four times a second, with performance.now(). */
    tick(now) {
      if (!ready(now)) return;
      state = getState();
      pictures = needsFrames(state);
      // Without pictures the aircraft stands still, and that is not made up later.
      if (pictures) until = Math.max(until, now - LONGEST_FRAME * 1000);
      else pass(now, {longest: LONGEST_TICK});
    },
    /** Holds everything until each reason is taken back. A step may call it as well: the demonstration ends in the air. */
    pause(why) {
      holds.add(why);
      clock.paused = true;
      endWait(time);
    },
    /** Returns whether there was such a hold: only then the clock has to be started again. */
    resume(why) {
      if (!holds.delete(why)) return false;
      clock.paused = holds.size > 0;
      until = null;
      return true;
    },
    /** After the state was replaced or the aircraft put somewhere else: nothing is mixed with, owed to or compared with before. */
    jumped() {
      jumps++;
      clock.owed = 0;
      until = null;
      time.alerts = null;
      endWait(time);
      steps.pose?.(getState(), before);
    },
    dispose() {disposed = true;}
  };
  runner.jumped();
  return runner;
}
