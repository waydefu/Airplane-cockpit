// SPDX-License-Identifier: GPL-2.0-only
// The vehicles that drive past the parked aircraft: one common way round over the service roads of src/airport-logic.mjs, on the right,
// and where each vehicle is on it. Pure rules in the runway frame, metres and seconds. That they drive just this way is 示意.
//
// The way: along the road at the noses of stands 86 to 90, over taxiway E, behind the tails of stands 4 to 12, round beside stand 12,
// under the bridges before the terminal and back. It crosses neither our push-back from stand 88 nor N1, CC or W.
// One place is not on a road: at u 1296 the road at the noses ends. The plan of 2016 draws open concrete there, a gap 25 m wide between
// two islands, which leads to CC. No other road begins on this side of CC, so all vehicles turn round in the gap: 示意.
// A push-back from a stand before the terminal crosses the outer road: then somebody has to hold the vehicles there too.
import {makeRoute, runwayPose} from "./environment-logic.mjs";

// Corners [u, v, radius] of the lane on the right, 2 m beside the middle of the road.
const CORNERS = [
  [1500, 292], [1612, 292, 9], [1622.4, 341.7], [1631.4, 374.8], [1639.3, 398.6], [1641.8, 410.8, 8],                  // road at the noses, link
  [1599.4, 423.6], [1539.4, 442.1], [1489.6, 456.5], [1469.8, 459.5], [1439.8, 462.5], [1379.8, 467], [1299.8, 473.5], [1239.8, 478], // outer road
  [1159.9, 483.5], [1099.9, 487.5], [1005.4, 492.9, 9],
  [1009, 520.2], [1011.6, 576.2, 9],                                                                                                  // beside stand 12
  [1058.2, 575.2, 15], [1076.7, 584.2, 15], [1097.1, 583.6], [1142.1, 581], [1180.1, 578.4], [1240.1, 574.7], [1300.1, 571.7], [1350.1, 568.5], // under the bridges
  [1400.1, 565.2], [1450.1, 562.2], [1500.3, 559], [1520.7, 553.1], [1538.7, 545.6, 8],
  [1536.7, 530], [1534.7, 500], [1532.7, 470], [1532.7, 448.3, 8],                                                                    // beside stand 4
  [1540.6, 445.9], [1600.6, 427.4], [1647.6, 413.3, 8],
  [1644.7, 397.4], [1636.8, 373.3], [1627.8, 340.3], [1615.6, 288, 9],
  [1500, 288], [1293.5, 288.4, 10], [1284, 281, 10], [1272.5, 281, 8.9], [1272.5, 298.8, 8.9], [1283.5, 298.8, 10], [1293, 292.4, 10]    // turns in the gap behind the end of the road
];
/** The corners rounded, in short straight pieces. */
function rounded(corners) {
  const points = [], n = corners.length;
  corners.forEach(([u, v, radius = 0], i) => {
    const [a, b] = corners[(i + n - 1) % n], [c, d] = corners[(i + 1) % n], back = Math.atan2(b - v, a - u), on = Math.atan2(d - v, c - u);
    const turn = Math.PI - Math.abs(Math.atan2(Math.sin(on - back), Math.cos(on - back))), side = Math.sign(Math.sin(on - back));
    if (!radius || turn < .02) return void points.push([u, v]);
    const reach = radius * Math.tan(turn / 2), from = [u + Math.cos(back) * reach, v + Math.sin(back) * reach];
    const heading = back + Math.PI, x = from[0] + Math.sin(heading) * radius * side, y = from[1] - Math.cos(heading) * radius * side;
    for (let k = 0, steps = Math.ceil(turn / .2); k <= steps; k++) {
      const t = Math.atan2(from[1] - y, from[0] - x) - side * turn * k / steps;
      points.push([x + Math.cos(t) * radius, y + Math.sin(t) * radius]);
    }
  });
  return points;
}
export const WAY = Object.freeze(rounded(CORNERS).map(Object.freeze));

/** All drive equally fast and keep their distance, so nobody ever catches up or waits for the other lane. */
export const SPEED = 6;
/** Two points of each model follow the way: metres ahead of its origin. front, back, half: what it takes up. */
export const VEHICLES = Object.freeze([
  {name: "train", lead: 1, follow: -11.7, front: 1.6, back: -13.3, half: 1.15},
  {name: "pickup", lead: 1.55, follow: -1.55, front: 2.4, back: -2.4, half: .95},
  {name: "bus", lead: 4.3, follow: -4.3, front: 6.4, back: -6.4, half: 1.45},
  {name: "fuel", lead: 3, follow: -2.8, front: 4.2, back: -4.4, half: 1.22}
].map(Object.freeze));

/** Where vehicles wait while the road at the nose of our stand is needed: before this stretch, in metres of u. */
export const HELD = Object.freeze({from: 1376, to: 1410});
const GAP = 25;

const TALL = 3.4, spot = [0, 0, 0], ends = [[0, 0, 0], [0, 0, 0]]; // metres, of the tallest vehicle
/** Boxes in the scene like those of the ground crew, one for each of VEHICLES; follow() puts them where the vehicles are now. */
export function createTrafficBoxes(traffic) {
  const boxes = VEHICLES.map(({front, back, half}) => ({place: {x: 0, z: 0, heading: 0, raise: 0}, size: [front - back, 2 * half, TALL], raisedBy: 0}));
  return {
    boxes,
    follow() {
      VEHICLES.forEach(({front, back}, i) => {
        const [u, v, heading] = traffic.place(i, spot), [a, b] = [back, front].map((on, k) => runwayPose([u + Math.cos(heading) * on, v + Math.sin(heading) * on, 0], ends[k]));
        Object.assign(boxes[i].place, {x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, heading: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI});
      });
      return boxes;
    }
  };
}

export function createTraffic(way = WAY) {
  const route = makeRoute(way), {total} = route, front = [0, 0, 0], rear = [0, 0, 0];
  const at = VEHICLES.map((_, i) => total * (.02 + i / VEHICLES.length));
  let held = false;
  // Metres along the way where the stretch before our nose begins and ends, once for each direction.
  const crossings = [];
  for (let s = 0, before = null; s <= total; s += .5) {
    route.at(s, front);
    const inside = front[1] > 280 && front[1] < 300 && front[0] > HELD.from && front[0] < HELD.to;
    if (inside && !before) crossings.push([s, s]);
    if (inside) crossings.at(-1)[1] = s;
    before = inside;
  }
  const ahead = (from, to) => ((to - from) % total + total) % total;
  return {
    total,
    /** Keeps the road before the nose of our stand free: who is already on it drives on, all others wait before it. */
    hold(on) { held = !!on; },
    /** Whether nobody is on that stretch. */
    get clear() {
      return VEHICLES.every(({front: tip, back}, i) => crossings.every(([from, to]) => ahead(from, at[i] + tip) > to - from + tip - back));
    },
    /** ambient: whether they drive for the view. If not, a held road is still cleared, and then they stand. Returns whether they moved. */
    move(seconds, ambient = true) {
      if (!ambient && (!held || this.clear)) return false;
      VEHICLES.forEach(({front: tip}, i) => {
        let free = SPEED * seconds;
        const next = (i + 1) % at.length;
        free = Math.min(free, Math.max(0, ahead(at[i], at[next]) - GAP));
        if (held) for (const [from] of crossings) {
          const room = ahead(at[i] + tip, from);
          if (room < total / 2) free = Math.min(free, Math.max(0, room - .5));
        }
        at[i] = (at[i] + free) % total;
      });
      return true;
    },
    /** Writes [u, v, heading] of one of VEHICLES; heading in radians from u towards v. */
    place(i, out) {
      const {lead, follow} = VEHICLES[i];
      route.at(at[i] + lead, front); route.at(at[i] + follow, rear);
      const heading = Math.atan2(front[1] - rear[1], front[0] - rear[0]);
      out[0] = front[0] - Math.cos(heading) * lead; out[1] = front[1] - Math.sin(heading) * lead; out[2] = heading;
      return out;
    }
  };
}
