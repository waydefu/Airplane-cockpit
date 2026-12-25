// SPDX-License-Identifier: GPL-2.0-only
// The light that the aircraft's own lamps throw on everything around: ground, paint, people, vehicles, buildings, rain and the aircraft
// itself. One set of cones for all shaders, fixed to the aircraft, so that it goes along when the nose comes up. Pure maths, no three.js.
//
// Strength falls with the square of the distance and with the angle at which the light arrives, as real light does: a landing light gives an upright
// surface some 780 lux at 30 m, 70 at 100 m, 20 at 187 m, but level ground at 100 m little more than 1. That 700 000 candela is 未驗證, see REFERENCES.
// An eye sees both at once, a picture does not. So what arrives is compressed before it is added (RESPONSE), which is 示意.
import {STAND} from "./environment-logic.mjs";

const RAD = Math.PI / 180, tan = degrees => Math.tan(degrees * RAD);

/** Where the lamps are, [aft, up, right] in metres of the ship: on the nose leg, and under the roots of the wing midway between left and right. */
export const LAMPS_AT = Object.freeze({nose: Object.freeze([2.76, -2.21, 0]), wing: Object.freeze([14.27, -1.63, 0]), beacon: Object.freeze([12.5, -2.5, 0])});
/**
 * at: place. peak: candela ahead (both sides together). wide, tall: degrees from its middle at which a tenth of that is left. down: degrees it aims below the
 * horizontal. out: degrees it aims to each side. spill: share that goes far beyond the cone, which lights what is close.
 */
export const BEAMS = Object.freeze([
  {name: "taxi", at: "nose", peak: 60e3, wide: 21, tall: 7, down: 3.5, out: 0, spill: .02},
  {name: "takeoff", at: "nose", peak: 600e3, wide: 8, tall: 5, down: 1.2, out: 0, spill: .006},
  {name: "landing", at: "wing", peak: 1400e3, wide: 7, tall: 4.5, down: 1.2, out: 0, spill: .008},
  {name: "turnoff", at: "nose", peak: 40e3, wide: 24, tall: 7, down: 4, out: 42, spill: .02}
].map(Object.freeze));
const SPILL = [tan(34), tan(16)], TENTH = Math.LN10;
/** Light of the scenery for each lux: 20 lux, as on a floodlit stand, are the .25 of FLOOD_LIGHT in environment-outside.mjs. */
export const PER_LUX = .25 / 20;
const RESPONSE = {gain: 1.75, power: .37}, NEAREST = 1.5; // m²; closer to a lamp it gets no brighter
/**
 * What the lit ground ahead throws back, as from one lamp in the ground: it lights the belly under the nose, the wheels and the lips of the engines, which no lamp
 * shines at. It stays in the ground when the nose comes up, and never lights the ground itself. ahead: metres before the origin of the ship; under: the ground;
 * strength: light of the scenery 1 m from it, all lamps on, not compressed; share: what each of BEAMS adds to it; gone: metres of that place of the ship above
 * the ground at which nothing is left, because the lamps then shine at the sky. 示意.
 */
export const BOUNCE = Object.freeze({ahead: 9, under: .3, strength: 34, share: Object.freeze([.2, .25, .45, .1]), gone: 12});
/**
 * Coarse asphalt and paint with its glass beads send much of the light that comes in flat back to where it came from, and there the eye is. So much more
 * of the aircraft's own lamps is seen on them than on smooth concrete, 示意.
 */
export const SENT_BACK = 2.3;
/** Candela of the red beacon under the belly. */
const BEACON = 400;

/** Above this much light of the sky and the sun lamps do nothing to be seen. light: green of both, as the scenery is exposed. 1 in the dark. */
export function darkFor(light) {
  return 1 - smooth((light - .10) / .50);
}
/** What the picture shows of so much light, in units of the scenery. */
export const shown = lux => RESPONSE.gain * Math.pow(lux * PER_LUX, RESPONSE.power);

/**
 * What counts of the angle at which light arrives, facing: its cosine. Compressed, a cosine has a hard edge on round things, so for all but level ground it is
 * squared before. up: of the surface, 1 is level.
 */
const smooth = x => {const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t);}, levelOf = up => smooth((up - .8) / .15);
const slant = (facing, up) => {const level = levelOf(up); return facing * (level + (1 - level) * facing);};
/**
 * Lux at the place p of the ship on a surface that faces n, or on one that faces the lamp if n is null. on: 0 to 1 for each of BEAMS.
 * up: of that surface in the scene, which is level at 1.
 */
export function luxAt([x, y, z], n, on, up = n?.[1]) {
  let sum = 0;
  BEAMS.forEach(({at, peak, wide, tall, down, out, spill}, i) => {
    const from = LAMPS_AT[at], ahead = from[0] - x, over = y - from[1], side = z, d2 = Math.max(ahead * ahead + over * over + side * side, NEAREST);
    const c = Math.cos(out * RAD), s = Math.sin(out * RAD), along = out ? ahead * c + Math.abs(side) * s : ahead, off = out ? Math.abs(side) * c - ahead * s : side;
    if (!on[i] || along <= 0) return;
    const a = off / along, b = over / along + tan(down), l = Math.sqrt(d2), facing = n ? Math.max(0, (n[0] * ahead - n[1] * over - n[2] * side) / l) : 1;
    sum += on[i] * peak * (n ? slant(facing, up) : 1) / d2 * (Math.exp(-TENTH * ((a / tan(wide)) ** 2 + (b / tan(tall)) ** 2)) + spill * Math.exp(-TENTH * ((a / SPILL[0]) ** 2 + (b / SPILL[1]) ** 2)));
  });
  return sum;
}
/** Writes where BOUNCE is in the scene and how strong it is, four numbers. m: ship to scene, 16 numbers; on: 0 to 1 for each of BEAMS, {x, y, z, w}. */
export function bounceFrom(m, on, out) {
  const [a, b, c, d] = BOUNCE.share, above = -m[1] * BOUNCE.ahead + m[5] * STAND.groundY + m[13] - STAND.groundY;
  out[0] = -m[0] * BOUNCE.ahead + m[4] * STAND.groundY + m[12];
  out[1] = STAND.groundY - BOUNCE.under;
  out[2] = -m[2] * BOUNCE.ahead + m[6] * STAND.groundY + m[14];
  out[3] = BOUNCE.strength * (a * on.x + b * on.y + c * on.z + d * on.w) * (1 - smooth(above / BOUNCE.gone));
  return out;
}
/**
 * All that shipLight() in SHIP_LIGHT adds up, in light of the scenery, for whoever is no shader: at p of the scene on a surface that faces n there. on: 0 to 1
 * for each of BEAMS, beacon: the same for the red one.
 */
export function lightAt(m, p, n, on, beacon = 0) {
  const turned = d => [0, 1, 2].map(i => m[i * 4] * d[0] + m[i * 4 + 1] * d[1] + m[i * 4 + 2] * d[2]), at = turned(p.map((v, i) => v - m[12 + i])), way = turned(n);
  const falls = (from, to, facing) => {
    const d = from.map((v, i) => v - to[i]), d2 = Math.max(d[0] ** 2 + d[1] ** 2 + d[2] ** 2, NEAREST);
    return Math.max(0, d[0] * facing[0] + d[1] * facing[1] + d[2] * facing[2]) / d2 ** 1.5;
  };
  const [x, y, z, strength] = bounceFrom(m, {x: on[0], y: on[1], z: on[2], w: on[3]}, []);
  return shown(luxAt(at, way, on, n[1])) + strength * (1 - levelOf(n[1])) * falls([x, y, z], p, n) + BEACON * PER_LUX * beacon * falls(LAMPS_AT.beacon, at, way);
}

const f = x => x.toFixed(5), v3 = v => `vec3(${v.map(f).join(",")})`;
const beam = ({at, peak, wide, tall, down, out, spill}, i) => {
  const c = f(Math.cos(out * RAD)), s = f(Math.sin(out * RAD)), way = out ? `vec3(${at}.x*${c}+abs(${at}.z)*${s},${at}.y,abs(${at}.z)*${c}-${at}.x*${s})` : at;
  return `if(uBeams[${i}]>0.)lux+=uBeams[${i}]*${f(peak * PER_LUX)}*${at}Falls*cone(${way},vec2(${f(1 / tan(wide))},${f(1 / tan(tall))}),${f(tan(down))},${f(spill)});`;
};
/**
 * GLSL. shipLight(p, n): light of the aircraft's lamps at p of the scene on a surface that faces n, to be added to that of the sky before the colour of the
 * surface; with n = vec3(0.) for what has no surface, like rain. Uniforms: uBeamFrame, scene to ship; uBeams, how bright each of BEAMS is, all 0 by
 * day; uBounce, from bounceFrom(); uBeacon, how bright the red beacon is, seen from outside only. Belongs into a shader once.
 */
export const SHIP_LIGHT = /*glsl*/`
uniform mat4 uBeamFrame;uniform vec4 uBeams,uBounce;uniform float uBeacon;
/** d: from the lamp, ahead, up and to the side. */
float cone(vec3 d,vec2 narrow,float down,float spill){
  if(d.x<=0.)return 0.;
  vec2 a=vec2(d.z,d.y)/d.x;a.y+=down;vec2 b=a*narrow,c=a*vec2(${f(1 / SPILL[0])},${f(1 / SPILL[1])});
  return exp(${f(-TENTH)}*dot(b,b))+spill*exp(${f(-TENTH)}*dot(c,c));
}
/** Share left at d from a lamp: square of the distance and slant(). level: 1 on level ground. */
float falls(vec3 d,vec3 n,float level){
  float d2=max(dot(d,d),${f(NEAREST)}),facing=dot(n,n)<.5?1.:max(-dot(n,d),0.)*inversesqrt(d2);return facing*mix(facing,1.,level)/d2;
}
vec3 shipLight(vec3 p,vec3 n){
  if(uBeams.x+uBeams.y+uBeams.z+uBeams.w+uBeacon<=0.)return vec3(0.);
  float level=smoothstep(.8,.95,n.y),bounce=uBounce.w*(1.-level)*falls(p-uBounce.xyz,n,1.);p=(uBeamFrame*vec4(p,1.)).xyz;n=mat3(uBeamFrame)*n;n.x=-n.x;
  vec3 nose=(p-${v3(LAMPS_AT.nose)})*vec3(-1.,1.,1.),wing=(p-${v3(LAMPS_AT.wing)})*vec3(-1.,1.,1.);
  float lux=0.,noseFalls=falls(nose,n,level),wingFalls=falls(wing,n,level);
  ${BEAMS.map(beam).join("\n  ")}
  vec3 light=vec3(1.,.95,.86)*(${f(RESPONSE.gain)}*pow(max(lux,1e-9),${f(RESPONSE.power)})+bounce);
  if(uBeacon>0.)light+=vec3(1.,.05,.03)*(${f(BEACON * PER_LUX)}*uBeacon*falls((p-${v3(LAMPS_AT.beacon)})*vec3(-1.,1.,1.),n,1.));
  return light;
}`;
