// SPDX-License-Identifier: GPL-2.0-only
// The people of the push-back after the aircraft has taxied off: they watch it until it is far away, then they walk behind their
// tractor across the service road, wait beside it, and are gone when nobody can see them any more. Pure rules. 示意: places and metres.
//
// Everything follows from the metres of the aircraft, like the tractor in tug-logic.mjs: they are all that a saved flight keeps, so
// it shows the same at every speed of time. When the aircraft stops, whoever walks stops too and looks what is the matter.
import {makePath} from "./ground-path-logic.mjs";
import {TAXI_SPEEDS} from "./tow-route-logic.mjs";
import {wrap} from "./tug-drive-logic.mjs";

const RAD = Math.PI / 180;
/** Metres of the aircraft after the end of the push-back: from here on they go, and from here on nobody is there. */
export const SEES_OFF = 212, GONE = 750;
const PACE = 1.4;                        // m/s, while the aircraft taxies as the demonstration does
const TURNING = 1.1;                     // metres walked while somebody turns round
/** Seconds later than the first, the places [u, v] on the way, and where he looks in the end, in degrees of the runway frame: towards taxiway CC. */
const WAYS = Object.freeze({
  rightWatcher: Object.freeze({after: 0, through: [[1391.6, 226]], to: [1392.6, 238], looks: 170}),
  headset: Object.freeze({after: 1.5, through: [[1429, 226]], to: [1403, 238.5], looks: 170}),
  leftWatcher: Object.freeze({after: 1, through: [[1456, 226]], to: [1405.5, 240.5], looks: 170})
});

/** Metres that somebody has walked by the time the aircraft has gone each metre from SEES_OFF on. */
function walkedBy(route, limits) {
  const metres = [0];
  for (let i = 1, row = 0; i <= GONE - SEES_OFF; i++) {
    while (route.s[row + 1] <= route.pushEnd + SEES_OFF + i) row++;
    metres.push(metres[i - 1] + PACE / Math.min(TAXI_SPEEDS.straight, limits[row]));
  }
  return Float64Array.from(metres);
}
const spot = [0, 0, 0];
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

/**
 * For one route: (who, way, speed, out) writes where the person is, into what newPersonPlace() makes, and returns true; false while
 * he still stands where stood[who] = [u, v, heading in radians] says. Makes no list or object.
 */
export function crewLeaves(route, limits, stood) {
  const table = walkedBy(route, limits), last = table.length - 1;
  const ways = Object.fromEntries(Object.entries(WAYS).map(([who, {after, through, to, looks}]) => {
    const [u, v, heading] = stood[who], points = [[u, v], ...through, to];
    const towards = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
    const path = makePath(points.map((point, i) => {
      const into = i ? towards(points[i - 1], point) : towards(point, points[1]), out = i < points.length - 1 ? towards(point, points[i + 1]) : into;
      return [...point, into + wrap((out - into) * RAD) / 2 / RAD];
    }));
    return [who, {path, late: after * PACE, heading, looks: looks * RAD}];
  }));
  return (who, way, speed, out) => {
    const gone = way - route.pushEnd - SEES_OFF;
    out.gone = gone > GONE - SEES_OFF;
    if (gone <= 0) return false;
    const {path, late, heading, looks} = ways[who], at = Math.min(last, gone), i = Math.min(last - 1, Math.floor(at));
    const walked = Math.max(0, table[i] + (table[i + 1] - table[i]) * (at - i) - late), beyond = walked - path.total;
    path.at(Math.min(walked, path.total), spot);
    out.u = spot[0];
    out.v = spot[1];
    out.walked = Math.min(walked, path.total);
    out.walking = speed > 0 && walked > 0 && beyond < 0;
    const along = heading + wrap(spot[2] * RAD - heading) * ease(walked / TURNING);
    out.heading = along + wrap(looks - along) * ease(beyond / TURNING);
    return true;
  };
}
