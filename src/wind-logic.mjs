// SPDX-License-Identifier: GPL-2.0-only
// The wind at the airport: one source for pictures, sound and words. Pure functions of the weather and the time.
//
// The time is real time, performance.now() / 1000, the same for everybody who asks: then a gust bends the wing in the
// moment in which it is heard. The speed of time does not change it, as it does not change voices.
// Flight is computed with the mean wind only, never with a gust: otherwise a take-off at 16 times the speed would end
// somewhere else than one in real time.
import {KNOT} from "./air-logic.mjs";

/**
 * from: degrees true, as the tower says it here; mean and gust: kt. gust is null where nobody would report one, which takes
 * 10 kt more than the mean (ICAO Annex 3, read in summaries only). 示意: chosen for the picture, not the climate of Songshan.
 */
export const WINDS = Object.freeze({
  clear: Object.freeze({from: 90, mean: 4, gust: null}),
  cloudy: Object.freeze({from: 90, mean: 10, gust: null}),
  rain: Object.freeze({from: 90, mean: 14, gust: 25}),
  fog: Object.freeze({from: 90, mean: 3, gust: null})
});
const PERIOD = 3600;                     // s: every frequency below fits into it, so the hour goes over into the next one
const FLUTTER = .12, SWING = 8;          // share of the mean, and degrees, by which any wind changes. 示意
const CHANGE = 5;                        // s from one weather to the next

const TURN = 2 * Math.PI;
const inPeriod = t => (t % PERIOD + PERIOD) % PERIOD;
/**
 * Something that never stands still and never repeats within the hour: a sum of sines, -1 to 1. `tones` are
 * [turns in an hour, share, phase]; whole numbers of turns only.
 */
export function restless(tones) {
  if (!tones.every(([turns]) => Number.isInteger(turns))) throw Error("the hour would not close");
  const whole = tones.reduce((sum, [, share]) => sum + share, 0);
  return t => {
    const hour = inPeriod(t) / PERIOD;
    let sum = 0;
    for (const [turns, share, phase] of tones) sum += share * Math.sin(TURN * turns * hour + phase);
    return sum / whole;
  };
}
const slow = restless([[211, 1, 0], [487, .6, 1.3], [1171, .3, 4.1]]);

/** {from, mean: kt, speed: kt now, gust: 0 to 1, how much of a gust is blowing} */
export function windAt(weather, t, out = {}) {
  const {from, mean, gust} = WINDS[weather] || WINDS.clear, flutter = mean * (1 + FLUTTER * slow(t + 900));
  const share = gust === null ? 0 : Math.max(0, slow(t)) ** 2;
  out.from = from + SWING * slow(t + 1800);
  out.mean = mean;
  out.speed = flutter + (gust === null ? 0 : (gust - mean * (1 + FLUTTER)) * share);
  out.gust = share;
  return out;
}

/** The same with a gentle change of five seconds when the weather changes. */
export function createWind(weather = "clear") {
  let now = weather, before = weather, since = -Infinity;
  const old = {};
  return {
    get weather() {return now;},
    setWeather(id, t) {
      if (id === now) return;
      before = now; now = id; since = t;
    },
    at(t, out = {}) {
      windAt(now, t, out);
      const share = (t - since) / CHANGE;
      if (share >= 1) return out;
      windAt(before, t, old);
      const k = Math.max(0, share);
      for (const key of ["from", "mean", "speed", "gust"]) out[key] = old[key] + (out[key] - old[key]) * k;
      return out;
    }
  };
}
/** The part of a wind that blows against an aircraft on this heading, and across it from the right: kt or m/s, as given. */
export const headwindOf = (from, speed, heading) => speed * Math.cos((from - heading) * Math.PI / 180);
export const crosswindOf = (from, speed, heading) => speed * Math.sin((from - heading) * Math.PI / 180);
export const metresPerSecond = knots => knots * KNOT;
