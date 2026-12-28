// SPDX-License-Identifier: GPL-2.0-only
// The fence of the airport, and how far the lawn within it reaches: land-shaders.mjs draws the lawn, scripts/airport-plan.mjs builds the fence.
// Pure rules in the runway frame of airport-logic.mjs, metres. "chart" is measured on the CAA aerodrome chart, good to about 2 m.
import {OBSTACLES} from "./airport-logic.mjs";

// 9 ft on the chart, and 8 ft round the east end; metres.
const [NINE_FEET, EIGHT_FEET] = [2.7, 2.4];
const beside = OBSTACLES.find(row => row.id === "fence").line;       // [786, 572] beside the tanks to [-53, 145]
export const FENCES = Object.freeze([
  {id: "north", source: "chart", height: NINE_FEET, line: [[-113, -148], [-75, -148], [-74, -159], [-40, -159], [-26, -153], [-25, -149], [447, -149], [447, -139], [486, -140], [486, -149],
    [920, -145.5], [1012, -152], [1022, -252], [1100, -256], [1240, -268], [1380, -279], [1450, -282], [1700, -286], [1700, -260], [1668, -220], [1660, -200], [1657, -172],
    [1661, -152], [2183, -152], [2217, -145], [2267, -137], [2333, -132], [2400, -129.5], [2500, -133], [2745, -142.5], [2785, -136]]},
  {id: "east", source: "chart", height: EIGHT_FEET, line: [[2785, -136], [2830, -112], [2860, -80], [2880, -40], [2884, 0], [2884.4, 23.8], [2881.7, 45.6], [2877.7, 75.7], [2863, 82.4],
    [2840.8, 88.4], [2821.4, 93.5], [2807.6, 98]]},
  // Beyond [2569, 230] our own line, 示意.
  {id: "south-east", source: "chart", height: NINE_FEET, line: [[2807.6, 98], [2760.6, 118], [2717.6, 136], [2669.6, 157], [2627.6, 176], [2584.6, 195], [2573.6, 214],
    [2568.6, 230], [2500, 250], [2382, 250]]},
  {id: "south-west", source: "chart", height: NINE_FEET, line: [[-113, -148], [-111, -60], [-109, 70], [-101, 92], [-113, 97], [-102, 115], [-80, 136], ...[...beside].reverse(), [793, 576],
    [798, 561], [835, 569], [885, 590], [905, 604], [930, 630], [1000, 678], [1040, 705], [1080, 735], [1100, 756], [1120, 778], [1135, 801], [1152, 827]]},
  {id: "south", source: "chart", height: NINE_FEET, line: [[1230, 870], [1340, 853.5], [1530, 824.5]]}
].map(row => Object.freeze(row)));

// ---- the lawn
/**
 * The lawn has two limits, one on either side of the runway, as a row of numbers `step` metres apart along it; between two of them it is a straight line. It
 * begins `soft` metres within the fence and is whole there; at the fence nothing of it is left. `west`: where it ends in front of the west fence.
 */
export const LAWN = Object.freeze({from: -150, step: 50, count: 61, west: -100, soft: 14});
/**
 * Beside the end of runway 28 the satellite shows pale ground on both sides, from u 2440 to 2625 and v -65 to 130. In the south the chart has a taxiway there that is not
 * drawn, in the north nothing we have says what it is. So it is no lawn, but stays what the satellite shows. It goes over into the lawn on `soft` metres, with round
 * corners, so that it has no outline of ours. Its size is read off the picture, 示意.
 */
export const PALE_END = Object.freeze({u: 2532, v: 32, half: Object.freeze([76, 78]), soft: 45});
const NONE = 530;                        // no fence on this side: farther than the box without houses reaches
const STEEPEST = 100;                    // metres from one number to the next, or the soft end would be a hard one
/** v of the fence that is closest to the runway at u; side 1: south of it, -1: north. */
export function fenceAt(u, side) {
  let least = NONE;
  for (const {line} of FENCES) for (let i = 1; i < line.length; i++) {
    const [[a, b], [c, d]] = [line[i - 1], line[i]];
    if (a === c || (u - a) * (u - c) > 0) continue;
    const v = side * (b + (d - b) * (u - a) / (c - a));
    if (v > 0) least = Math.min(least, v);
  }
  return side * least;
}
/** [south, north, south, north …]: never outside the fence, nor between two numbers. */
export const lawnLimits = (() => {
  let made = null;
  return () => {
    if (made) return made;
    made = new Float32Array(2 * LAWN.count);
    for (const [k, side] of [[0, 1], [1, -1]]) {
      const fence = u => side * fenceAt(Math.max(u, LAWN.west), side), v = Array.from({length: LAWN.count}, (_, i) => fence(LAWN.from + i * LAWN.step));
      for (let i = 1; i < LAWN.count; i++) for (let s = 0; s <= LAWN.step; s++) {
        const e = s / LAWN.step, most = fence(LAWN.from + (i - 1) * LAWN.step + s), over = () => v[i - 1] * (1 - e) + v[i] * e - most;
        if (over() <= 0) continue;
        // The farther one comes in first, but not closer than the other one; then both.
        const far = v[i - 1] > v[i] ? i - 1 : i, near = 2 * i - 1 - far;
        v[far] = Math.max(v[near], v[far] - over() / Math.max(far === i ? e : 1 - e, .01));
        const rest = Math.max(0, over()); v[far] -= rest; v[near] -= rest;
      }
      for (let i = 1; i < LAWN.count; i++) v[i] = Math.min(v[i], v[i - 1] + STEEPEST);
      for (let i = LAWN.count - 2; i >= 0; i--) v[i] = Math.min(v[i], v[i + 1] + STEEPEST);
      v.forEach((x, i) => { made[2 * i + k] = side * x; });
    }
    return made;
  };
})();
const smooth = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** How much of the ground at u, v is lawn, as the picture has it, where nobody lives and nothing is paved: 0 to 1. */
export function lawnAt(u, v) {
  const at = Math.min(LAWN.count - 1.001, Math.max(0, (u - LAWN.from) / LAWN.step)), i = Math.floor(at), e = at - i, line = lawnLimits();
  const [south, north] = [0, 1].map(k => line[2 * i + k] * (1 - e) + line[2 * i + 2 + k] * e);
  const pale = Math.hypot(...[u - PALE_END.u, v - PALE_END.v].map((x, k) => Math.max(0, Math.abs(x) - PALE_END.half[k])));
  return smooth(Math.min(south - v, v - north, u - LAWN.west) / LAWN.soft) * smooth(pale / PALE_END.soft);
}
