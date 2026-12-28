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
    const s = String(Math.round(x * 1e6) / 1e6);
    return /\./.test(s) ? s : s + ".";
  },
  vec = (...v) => `vec${v.length}(${v.map(f).join()})`;
/**
 * Goes into the vertex shader: what the pixel needs of the panel a triangle may belong to, by its first corner, so that a pixel has to look at one only.
 * Where two meet, the one that faces more like the triangle.
 * Corners lie on the rim of a panel: MARGIN metres more are let in here, the pixel looks exactly.
 */
const MARGIN = 0.02;
export const CABIN_VERTEX_PARS = `
flat varying vec4 vSfRim,vSfUp;flat varying vec3 vSfAt;
void cabinPanel(vec3 p,vec3 n){
vSfRim=vec4(0.);vSfUp=vec4(0.);vSfAt=vec3(0.);float best=${f(LEANS)};
${PANELS.map(({normal: m, axis, from, size, at, low, high}) => {
  const box = [from[0] - MARGIN, from[0] + size[0] * TEXEL + MARGIN, from[1] - MARGIN, from[1] + size[1] * TEXEL + MARGIN].map(f),
    a = "p." + "xy"[axis];
  return `{float d=p.x*${f(m[0])}+p.y*${f(m[1])},same=n.x*${f(m[0])}+n.y*${f(m[1])};
if(same>best&&d>${f(low - 0.005)}&&d<${f(high + 0.005)}&&p.z>${box[0]}&&p.z<${box[1]}&&${a}>${box[2]}&&${a}<${box[3]}){best=same;
vSfRim=${vec(...at, at[0] + size[0], at[1] + size[1])};vSfUp=${vec(m[0] / (high - low), m[1] / (high - low), low / (high - low), 0)};
vSfAt=${vec(at[0] - from[0] / TEXEL, at[1] - from[1] / TEXEL, axis)};}}`;
}).join("\n")}
}`;
/**
 * Goes into the fragment shader. cabinE: light on the surface; sky, ground: colours of the light outside; old: light without all this;
 * glow: light of screens and lamps. uSfCabinDay: cabinDay(), 0 until the picture is there. The picture is read at one of the panels only.
 */
export const CABIN_PARS = `
uniform highp sampler2D uSfCabinMap;uniform vec3 uSfLamps;uniform float uSfCabinDay;flat varying vec4 vSfRim,vSfUp;flat varying vec3 vSfAt;
vec3 cabinE(vec3 old,vec3 p,vec3 sky,vec3 ground,vec3 glow,float seen,float up,float ao){
if(uSfCabinDay<=0.)return old;
float level=-1.,share=up;
vec2 at=vec2(p.z,vSfAt.z>.5?p.y:p.x)*${f(1 / TEXEL)}+vSfAt.xy;
if(all(greaterThan(at,vSfRim.xy))&&all(lessThan(at,vSfRim.zw))){vec3 t=textureLod(uSfCabinMap,at/${vec(...PICTURE)},0.).rgb;
if(abs(t.b-(dot(p.xy,vSfUp.xy)-vSfUp.z))<${f(SAME_HEIGHT)}){level=t.g*${f(Math.sqrt(MOST))};share=t.r;}}
if(level<0.)level=sqrt(seen+${f(CABIN.bounce)}*ao*ao);
return mix(old,(sky*share+ground*(${f(CABIN.ground)}-${f(CABIN.ground)}*share))*(${f(CABIN.gain)}*level)+glow,uSfCabinDay);}`;
