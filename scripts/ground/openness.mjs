// SPDX-License-Identifier: GPL-2.0-only
// How much of its surroundings every corner of a model sees: sky, or the apron, which is dark below the model itself.
import {buildBvh, trace} from "../raytrace.mjs";
import {add, cross, scale, unit} from "./mesh.mjs";

const REACH = 12,
  LIFT = 0.006,
  APRON_SHARE = 0.45,
  BOUNCE = 0.12;
const radical = i => {
  let f = 1,
    r = 0;
  while (i) {
    f /= 2;
    r += f * (i & 1);
    i >>= 1;
  }
  return r;
};

/** parts: {position, normal, index, origin}. Returns one array per part, 0 (closed in) to 1 (open). */
export function bakeOpenness(parts, {rays}) {
  const corners = [];
  for (const part of parts) for (const i of part.index) for (let k = 0; k < 3; k++) corners.push(part.position[i * 3 + k] + part.origin[k]);
  const bvh = buildBvh(Float32Array.from(corners)),
    hit = {};
  return parts.map(part =>
    Array.from({length: part.position.length / 3}, (_, i) => {
      const n = unit(part.normal.slice(i * 3, i * 3 + 3)),
        p = add(add(part.position.slice(i * 3, i * 3 + 3), part.origin), scale(n, LIFT));
      const a = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)),
        b = cross(n, a);
      let light = 0,
        most = 0;
      for (let r = 0; r < rays; r++) {
        const u = (r + 0.5) / rays,
          t = ((radical(r) + i * 0.618) % 1) * Math.PI * 2,
          s = Math.sqrt(u),
          d = add(add(scale(a, s * Math.cos(t)), scale(b, s * Math.sin(t))), scale(n, Math.sqrt(1 - u)));
        const share = d[1] >= 0 ? 1 : APRON_SHARE;
        most += share;
        if (trace(bvh, ...p, ...d, REACH, hit)) {
          light += share * BOUNCE;
          continue;
        }
        if (d[1] >= 0) {
          light++;
          continue;
        }
        // The apron sends back what it receives itself.
        const far = p[1] / -d[1],
          shaded = far < REACH && trace(bvh, p[0] + d[0] * far, 0.002, p[2] + d[2] * far, 0, 1, 0, REACH, hit);
        light += share * (shaded ? 0.3 : 1);
      }
      return light / most;
    })
  );
}
