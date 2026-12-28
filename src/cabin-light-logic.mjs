// SPDX-License-Identifier: GPL-2.0-only
// Daylight on the flat panels of the flight deck, traced beforehand by scripts/bake-cabin-light.mjs: which panels lie in the
// picture, and how the shader turns what is in it into light. No three.js, no DOM.
// The picture says how much light of the windows arrives, not how bright it is: it fits any hour and any weather.

/** Metres of one point of the picture, its size, and the most light it can hold: the share of all that a surface in the open would get. */
export const TEXEL = 0.002,
  PICTURE = Object.freeze([852, 856]),
  MOST = 0.4;
/**
 * The panels. The picture runs along z to the right and along `axis` (0: x, 1: y) downwards, from [across, down] in metres.
 * normal: of the panel; low, high: distance from the origin along the normal between which its surface lies; size, at: in points.
 */
export const PANELS = Object.freeze([
  {name: "overhead", normal: [0.363, -0.932, 0], axis: 0, from: [-0.32, -0.22], size: [320, 590], at: [0, 0], low: -0.97, high: -0.87},
  {name: "pedestal", normal: [0.16, 0.987, 0], axis: 0, from: [-0.27, -0.49], size: [270, 265], at: [324, 0], low: -0.16, high: -0.12},
  {name: "rear pedestal", normal: [0, 1, 0], axis: 0, from: [-0.27, 0.04], size: [270, 155], at: [324, 270], low: -0.16, high: -0.12},
  {name: "main panel", normal: [0.958, 0.288, 0], axis: 1, from: [-0.8, -0.04], size: [800, 190], at: [0, 594], low: -0.6, high: -0.45},
  {name: "glareshield", normal: [0.954, 0.3, 0], axis: 1, from: [-0.85, 0.4], size: [850, 65], at: [0, 788], low: -0.24, high: -0.19}
]);
/**
 * A triangle of the model belongs to a panel if it faces the same way (SAME_WAY); a point that is drawn may lean further, because
 * the normals of the model are rounded at some edges (LEANS), but must lie within SAME_HEIGHT, a share of high-low, of the height in the picture.
 */
export const SAME_WAY = 0.95,
  LEANS = 0.8,
  SAME_HEIGHT = 0.04;
/**
 * The eye gets used to a dark corner: brightness follows the square root of the light over the whole cabin, and the light itself
 * from one place to the next, which the picture already holds. The apron is a third as bright as the sky and lights mostly the
 * overhead panel, where nobody would leave it that dark: ground says how much more of it counts. bounce: light that has been
 * reflected inside, where no picture says it. from, to: brightness of the sky between which this takes over; at dusk and at night
 * the lamps rule, and all stays as it was.
 */
export const CABIN = Object.freeze({gain: 1.95, ground: 2.33, bounce: 0.006, from: 0.6, to: 2});
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** How much of all this counts, by the brightness of the sky (green part of computeLight().sky). */
export const cabinDay = sky => smooth(CABIN.from, CABIN.to, sky);
/** Share of the light outside that is seen on a surface which gets `light`; sky: how much of that comes from the sky. The same as in the shader. */
export const cabinShare = (light, sky) => CABIN.gain * Math.sqrt(light) * (sky + CABIN.ground * (1 - sky));
/** The panel a point lies on, or -1: its number, for a surface with this normal. The same as in the shader. */
export function panelAt([x, y, z], n) {
  const p = [x, y, z];
  return PANELS.findIndex(({normal: m, axis, from, size, low, high}) => {
    const h = p[0] * m[0] + p[1] * m[1] + p[2] * m[2],
      u = (z - from[0]) / TEXEL,
      v = (p[axis] - from[1]) / TEXEL;
    return n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > LEANS && h > low && h < high && u >= 0 && v >= 0 && u < size[0] && v < size[1];
  });
}
const f = x => {
    const s = String(Math.round(x * 1e5) / 1e5);
    return /\./.test(s) ? s : s + ".";
  },
  vec = (...v) => `vec${v.length}(${v.map(f).join()})`;
/** Goes into the fragment shader. cabinE: light on the surface; sky, ground: colours of the light outside; old: light without all this. */
export const CABIN_PARS = `
uniform mediump sampler2D uSfCabinMap;
vec3 cabinE(vec3 old,vec3 p,vec3 n,vec3 sky,vec3 ground,vec3 glow,float seen,float up,float ao){
float day=smoothstep(${f(CABIN.from)},${f(CABIN.to)},sky.g);if(day<=0.)return old;
vec2 at=vec2(-1.);float h=0.;
${PANELS.map(
  ({
    normal: m,
    axis,
    from,
    size,
    at,
    low,
    high
  }) => `{float d=p.x*${f(m[0])}+p.y*${f(m[1])};vec2 q=(vec2(p.z,p.${"xy"[axis]})-${vec(...from)})*${f(1 / TEXEL)};
if(n.x*${f(m[0])}+n.y*${f(m[1])}>${f(LEANS)}&&d>${f(low)}&&d<${f(high)}&&all(greaterThan(q,vec2(0.)))&&all(lessThan(q,${vec(...size)}))){at=q+${vec(...at)};h=(d-(${f(low)}))*${f(1 / (high - low))};}}`
).join("\n")}
float light=seen+${f(CABIN.bounce)}*ao*ao,share=up;
if(at.x>=0.){vec3 t=textureLod(uSfCabinMap,at/${vec(...PICTURE)},0.).rgb;if(abs(t.b-h)<${f(SAME_HEIGHT)}){light=t.g*t.g*${f(MOST)};share=t.r;}}
return mix(old,(sky*share+ground*(${f(CABIN.ground)}*(1.-share)))*(${f(CABIN.gain)}*sqrt(light))+glow,day);}`;
