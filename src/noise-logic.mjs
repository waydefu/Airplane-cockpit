// SPDX-License-Identifier: GPL-2.0-only
// Noise that is the same wherever it is calculated: for the pictures that scripts/build-terrain.mjs makes, and for what the browser
// calculates when it starts. Values from 0 to 1; s is a seed. Pure rules.
export const hash = (x, y, s = 0) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
export const vnoise = (x, y, s = 0) => {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const p = hash(i, j, s), q = hash(i, j + 1, s), low = p + (hash(i + 1, j, s) - p) * u;
  return low + (q + (hash(i + 1, j + 1, s) - q) * u - low) * v;
};
/** o octaves of it, each about twice as fine and half as strong. */
export const fbm = (x, y, o = 4, s = 0) => {
  let f = 0, w = .5, t = 0;
  for (let i = 0; i < o; i++) {
    f += w * vnoise(x, y, s + i * 17);
    t += w;
    x = x * 2.03 + 13.7;
    y = y * 2.03 - 7.1;
    w *= .5;
  }
  return f / t;
};
