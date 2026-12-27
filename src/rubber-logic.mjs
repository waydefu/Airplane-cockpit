// SPDX-License-Identifier: GPL-2.0-only
// The rubber that wheels leave beside the lines of the taxiways and stands: one map of the airport, calculated when it is first needed,
// nothing is downloaded. Both the picture of the ground (environment-ground.mjs) and the pavement (pavement.mjs) read it, once for a
// pixel that is drawn anyway: so the tracks go on where one ends and the other begins, and nothing transparent lies over the ground.
//
// The lines are published or from the chart (pavement-logic.mjs, painted-lines-logic.mjs). How dark and how uneven the rubber is, is 示意.
import {TRACK} from "./aircraft-size-logic.mjs";
import {RUNWAY} from "./airport-logic.mjs";
import {STAND} from "./environment-logic.mjs";
import {fbm} from "./noise-logic.mjs";
import {leadIns} from "./painted-lines-logic.mjs";
import {centreLines} from "./pavement-logic.mjs";
import {TURN} from "./scene-frame-logic.mjs";

const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x, smooth = (a, b, x) => {x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x);};
/** Linear colour. */
export const RUBBER = Object.freeze([.046, .0437, .0373]);
/** Metres in which it begins at the end of a line, where another one goes on. */
const FADE = 15;
/** Metres beside a line beyond which there is none. */
export const REACH = 6.5;
/**
 * How much of the ground rubber covers, 0 to 1. side: metres beside the line, along: metres on it, seed: another one for each line,
 * ahead: metres before the place on a stand where the flight deck stops, negative behind it, or null: the main wheels stop far behind it, the nose wheel just before it.
 * On the way to a stand there is more: there they are slow, brake and turn. Not every aircraft rolls on the same track: two soft bands, in some places hardly there, and never the same on both sides.
 */
export function filmAt(side, along, seed, ahead = null) {
  if (side > REACH || side < -REACH) return 0;
  const much = ahead === null ? 1 : 1.4, stop = ahead ?? -1e3;
  const t = side - (fbm(along * .021, seed, 2, 52) - .5) * .9, off = Math.abs(t), main = (off - TRACK / 2) / .85, nose = t / .85;
  const streak = smooth(.15, .85, fbm(along * .03 + seed, t * .8, 2, 53)), often = smooth(.22, .78, fbm(along * .045 + seed * 3.1, t < 0 ? 0 : 9, 2, 54));
  const wheels = (.23 * Math.exp(-main * main) + .035 * Math.exp(-off * off / 14)) * (1 - smooth(-15.5, -12, stop)), front = .11 * Math.exp(-nose * nose) * (1 - smooth(-4, -1.5, stop));
  return much * (wheels * (.35 + .9 * often) + .8 * front) * (.5 + .6 * streak) * (1 - smooth(REACH - 1.5, REACH, off));
}

/** The map: runway frame, u and v of its first corner, metres of a point, points. It covers all centre lines of pavement-logic.mjs. */
export const MAP = Object.freeze({u: 10, v: 10, metres: .77, width: 2048, height: 608});
/** 255 is this much rubber: more than there is anywhere. */
export const MOST = .45;
/** [{line: [[u, v]], stop: metres from its end to the flight deck of a stand, or none}] */
export const rubberLines = () => [...centreLines().map(line => ({line})), ...leadIns()];

/** height rows of width values. Where lines meet, the darker one counts: aircraft go one way or the other, and it is not twice as dark. */
export function rubberMap(lines = rubberLines()) {
  const {u: U, v: V, metres, width, height} = MAP, map = new Uint8Array(width * height);
  const near = new Float32Array(width * height).fill(1e9), sides = new Float32Array(width * height), alongs = new Float32Array(width * height), touched = [];
  lines.forEach(({line, stop = null}, number) => {
    let far = 0;
    for (let i = 1; i < line.length; i++) {
      const [x, y] = line[i - 1], [X, Y] = line[i], long = Math.hypot(X - x, Y - y), p = (X - x) / long, q = (Y - y) / long;
      if (!long) continue;
      for (let from = 0; from < long; from += 12) { // in pieces: little of the box around a short one lies beside it
        const to = Math.min(long, from + 12), ends = [[x + p * from, y + q * from], [x + p * to, y + q * to]];
        const [left, right] = [0, 1].map(k => Math.round((Math[k ? "max" : "min"](ends[0][0], ends[1][0]) + (k ? REACH : -REACH) - U) / metres));
        const [top, low] = [0, 1].map(k => Math.round((Math[k ? "max" : "min"](ends[0][1], ends[1][1]) + (k ? REACH : -REACH) - V) / metres));
        for (let j = Math.max(1, top); j <= Math.min(height - 2, low); j++) for (let k = Math.max(1, left); k <= Math.min(width - 2, right); k++) {
          const a = U + (k + .5) * metres - x, b = V + (j + .5) * metres - y, on = a * p + b * q, t = Math.max(from, Math.min(to, on)), d = Math.hypot(a - p * t, b - q * t), n = j * width + k;
          if (d > REACH || d >= near[n] || i === 1 && on < 0 || i === line.length - 1 && on > long) continue;
          if (near[n] > 1e8) touched.push(n);
          near[n] = d; sides[n] = b * p - a * q < 0 ? -d : d; alongs[n] = far + t;
        }
      }
      far += long;
    }
    for (const n of touched) {
      const left = far - alongs[n], fade = smooth(0, FADE, alongs[n]) * (stop === null ? smooth(0, FADE, left) : 1);
      const film = fade * filmAt(sides[n], alongs[n], 3 + 7 * number, stop === null ? null : -left - stop);
      map[n] = Math.max(map[n], Math.round(255 * Math.min(1, film / MOST)));
      near[n] = 1e9;
    }
    touched.length = 0;
  });
  return map;
}

const f = x => x.toFixed(7), along = [-Math.cos(TURN), Math.sin(TURN)], across = [-Math.sin(TURN), -Math.cos(TURN)], W = MAP.width * MAP.metres, H = MAP.height * MAP.metres;
/** GLSL. rubberOn(p): how much there is at p in the scene, 0 to 1. RUBBER: its colour. */
export const RUBBER_ON = /*glsl*/`
uniform sampler2D uRubber;const vec3 RUBBER=vec3(${RUBBER.map(f).join(",")});
float rubberOn(vec2 p){return ${f(MOST)}*texture2D(uRubber,vec2(${f((RUNWAY.length / 2 + STAND.along - MAP.u) / W)}+dot(p,vec2(${along.map(x => f(x / W)).join(",")})),
  ${f((STAND.right - MAP.v) / H)}+dot(p,vec2(${across.map(x => f(x / H)).join(",")})))).r;}`;
