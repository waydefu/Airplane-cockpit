// SPDX-License-Identifier: GPL-2.0-only
// The painted line that the nose wheel follows from the end of the push-back to the runway: where an aircraft beside it
// belongs, how far off it is and what comes next. Pure rules, made from the one route of tow-route-logic.mjs.
import {noseWheelOf} from "./aircraft-size-logic.mjs";
import {TURNING, ourRoute} from "./tow-route-logic.mjs";

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const COARSE = 8;                        // rows, about 4 m
const SHORTEST_TURN = 3;                 // metres: less is only the end of the turn before

let built = null;                        // always the same, so it is no part of the state
/** {count, way, u, v, direction, turns}: the line row by row, and its turns as {from, to, side}, side 1 to the right. */
export function noseLine() {
  if (built) return built;
  const {route} = ourRoute(), way = [], u = [], v = [], direction = [], turns = [];
  for (let i = 0; i < route.count; i++) {
    if (route.s[i] < route.pushEnd + .01) continue;
    const at = noseWheelOf({u: route.u[i], v: route.v[i], heading: route.heading[i]}), side = Math.abs(route.noseWheel[i]) > TURNING ? Math.sign(route.noseWheel[i]) : 0;
    way.push(route.s[i]); u.push(at[0]); v.push(at[1]); direction.push(route.heading[i] + route.noseWheel[i]);
    if (side && turns.at(-1)?.side === side && turns.at(-1).to === way.at(-2)) turns.at(-1).to = way.at(-1);
    else if (side) turns.push({from: way.at(-1), to: way.at(-1), side});
  }
  return built = Object.freeze({count: way.length, way, u, v, direction, turns: turns.filter(({from, to}) => to - from > SHORTEST_TURN)});
}

/** The place on the line closest to a nose wheel at u, v, between `from` and `to` metres: {way, off, direction}; off: metres to the right of it. */
export function nearestOnLine([u, v], from, to, out = {}) {
  const line = noseLine();
  const metres = (line.way.at(-1) - line.way[0]) / (line.count - 1), rowOf = way => Math.max(0, Math.min(line.count - 1, Math.round((way - line.way[0]) / metres)));
  let best = 0, least = Infinity;
  const look = (first, last, step) => {
    for (let i = first; i <= last; i += step) {
      const distance = (line.u[i] - u) ** 2 + (line.v[i] - v) ** 2;
      if (distance < least) {least = distance; best = i;}
    }
  };
  const first = rowOf(from), last = rowOf(to);
  look(first, last, COARSE);             // the line bends so little that the closest row is beside the closest of these
  look(Math.max(first, best - COARSE), Math.min(last, best + COARSE), 1);
  const along = line.direction[best], ahead = Math.cos(along) * (u - line.u[best]) + Math.sin(along) * (v - line.v[best]);
  out.way = Math.max(from, Math.min(to, line.way[best] + Math.max(-1, Math.min(1, ahead))));
  out.off = Math.cos(along) * (v - line.v[best]) - Math.sin(along) * (u - line.u[best]);
  out.direction = directionAt(out.way);
  return out;
}
/** The direction of the line at `way`. */
export function directionAt(way) {
  const line = noseLine(), f = Math.max(0, Math.min(line.count - 1.001, (way - line.way[0]) / (line.way.at(-1) - line.way[0]) * (line.count - 1))), i = Math.floor(f);
  return line.direction[i] + (line.direction[i + 1] - line.direction[i]) * (f - i);
}
/** The turn that goes on at `way` or comes next, or undefined. */
export const nextTurn = way => noseLine().turns.find(({to}) => to > way);
/** The smallest angle from one direction to another. */
export const between = (from, to) => wrap(to - from);
