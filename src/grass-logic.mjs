// SPDX-License-Identifier: GPL-2.0-only
// The one calculated pattern of the mown grass of the airfield, see grass.mjs: blades lying in all directions, tufts and bare gaps between them. It
// repeats without a seam. No three.js, no DOM. 示意.

/** Side in pixels. In memory with the smaller copies: 0.35 MB. */
export const TURF = Object.freeze({size: 256, blades: 5200, lumps: 7});
const clamp = x => x < 0 ? 0 : x > 255 ? 255 : Math.round(x);

/** Smooth random hills, 0 to 1, that repeat after `size`. */
function hills(cells, size, random) {
  const v = Float32Array.from({length: cells * cells}, random), ease = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const p = x / size * cells, q = y / size * cells, i = Math.floor(p), j = Math.floor(q), a = ease(p - i), b = ease(q - j);
    const at = (k, l) => v[(l % cells) * cells + k % cells];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}
/**
 * Four bytes a pixel, the mean of each is 128, so that the smaller copies average to nothing: brightness, how dry the blade is, broad lumps, height.
 * A blade lies over those drawn before it if it is higher there; it is highest in its middle and darker where it goes down between the others.
 */
export function turfPattern(random, {size, blades, lumps} = TURF) {
  const n = size * size, height = new Float32Array(n), tone = new Float32Array(n).fill(.25), dry = new Float32Array(n).fill(.6), broad = hills(lumps, size, random), fine = hills(lumps * 4, size, random);
  for (let k = 0; k < blades; k++) {
    const x = random() * size, y = random() * size, way = random() * 2 * Math.PI, long = 7 + 15 * random(), bend = (random() - .5) * .09, own = .55 + .75 * random(), old = random() < .3 ? .75 + .25 * random() : .45 * random();
    const lump = .35 + .8 * (.6 * broad(x, y) + .4 * fine(x, y));
    let px = x, py = y, turn = way;
    for (let s = 0; s < long; s++, turn += bend) {
      px += Math.cos(turn); py += Math.sin(turn);
      const h = lump * (.35 + .65 * Math.sin(Math.PI * (s + 1) / (long + 1))), i = (Math.floor(py) + size) % size * size + (Math.floor(px) + size) % size;
      if (h > height[i]) {height[i] = h; tone[i] = own * (.35 + .75 * h); dry[i] = old;}
    }
  }
  const layers = [tone, dry, Float32Array.from({length: n}, (_, i) => broad(i % size, Math.floor(i / size)) * .65 + fine(i % size, Math.floor(i / size)) * .35), height], gains = [150, 150, 190, 170], data = new Uint8Array(n * 4);
  layers.forEach((layer, c) => {
    let mean = 0;
    for (const v of layer) mean += v / n;
    for (let i = 0; i < n; i++) data[4 * i + c] = clamp(128 + (layer[i] - mean) * gains[c]);
  });
  return data;
}
