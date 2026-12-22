// SPDX-License-Identifier: GPL-2.0-only
// Paths on the apron for vehicles and people. Pure maths, no three.js; at() does not allocate.
//
// A path runs through poses [x, z, heading]: world metres (+x aft, +z left) and degrees, 0 = facing aft, 90 = facing left,
// 180 = facing forward, 270 = facing right. Between two poses it is a smooth curve that leaves and enters along the headings.
const RAD = Math.PI / 180,
  SAMPLES = 24;

const turnBetween = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

export function makePath(poses) {
  const n = (poses.length - 1) * SAMPLES + 1;
  const px = new Float64Array(n),
    pz = new Float64Array(n),
    length = new Float64Array(n),
    heading = new Float64Array(n);
  let k = 0;
  const put = (x, z, h) => {
    px[k] = x;
    pz[k] = z;
    heading[k] = k ? heading[k - 1] + turnBetween(heading[k - 1], h) : h;
    length[k] = k ? length[k - 1] + Math.hypot(x - px[k - 1], z - pz[k - 1]) : 0;
    k++;
  };
  poses.slice(0, -1).forEach(([x0, z0, h0], i) => {
    const [x1, z1, h1] = poses[i + 1];
    // Tangents of this length make a quarter turn very nearly a circular arc and a straight piece uniform.
    const reach = Math.hypot(x1 - x0, z1 - z0) / Math.cos((turnBetween(h0, h1) / 4) * RAD) ** 2;
    const ax = Math.cos(h0 * RAD) * reach,
      az = Math.sin(h0 * RAD) * reach,
      bx = Math.cos(h1 * RAD) * reach,
      bz = Math.sin(h1 * RAD) * reach;
    for (let j = i ? 1 : 0; j <= SAMPLES; j++) {
      const t = j / SAMPLES,
        u = t * t,
        v = u * t;
      const x = (2 * v - 3 * u + 1) * x0 + (v - 2 * u + t) * ax + (3 * u - 2 * v) * x1 + (v - u) * bx;
      const z = (2 * v - 3 * u + 1) * z0 + (v - 2 * u + t) * az + (3 * u - 2 * v) * z1 + (v - u) * bz;
      const dx = (6 * u - 6 * t) * (x0 - x1) + (3 * u - 4 * t + 1) * ax + (3 * u - 2 * t) * bx;
      const dz = (6 * u - 6 * t) * (z0 - z1) + (3 * u - 4 * t + 1) * az + (3 * u - 2 * t) * bz;
      put(x, z, Math.atan2(dz, dx) / RAD);
    }
  });
  const total = length[n - 1];
  return {
    total,
    /** Writes [x, z, heading in degrees]. Before the start and after the end the path goes on straight. */
    at(distance, out) {
      const beyond = distance < 0 ? distance : distance > total ? distance - total : 0,
        d = distance - beyond;
      let lo = 0,
        hi = n - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (length[mid] <= d) lo = mid;
        else hi = mid;
      }
      const f = (d - length[lo]) / (length[hi] - length[lo] || 1),
        h = heading[lo] + (heading[hi] - heading[lo]) * f;
      out[0] = px[lo] + (px[hi] - px[lo]) * f + Math.cos(h * RAD) * beyond;
      out[1] = pz[lo] + (pz[hi] - pz[lo]) * f + Math.sin(h * RAD) * beyond;
      out[2] = h;
      return out;
    }
  };
}

/** Share of the way covered at share `t` of the time: speeds up, keeps its speed, slows down. */
export function travelled(t) {
  const ramp = 0.28,
    peak = 1 / (1 - ramp);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  if (t < ramp) return (peak * t * t) / (2 * ramp);
  if (t > 1 - ramp) return 1 - (peak * (1 - t) ** 2) / (2 * ramp);
  return peak * (t - ramp / 2);
}
/** Progress inside a window [from, to] of a phase, 0–1. */
export const within = (progress, window) =>
  progress <= window[0] ? 0 : progress >= window[1] ? 1 : (progress - window[0]) / (window[1] - window[0]);
