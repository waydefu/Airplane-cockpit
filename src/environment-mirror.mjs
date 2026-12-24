// SPDX-License-Identifier: GPL-2.0-only
// The surroundings as something shiny shows them: the sky of this hour with its clouds, the skyline and the lights below it.
// It reads the pictures the scenery has in memory anyway; nothing is drawn a second time.
import * as L from "./environment-logic.mjs";
import {FILM} from "./sky-logic.mjs";
import {SCENERY_PARS} from "./environment-shaders.mjs";
import {SKY_MIRRORED} from "./sky-shaders.mjs";
import {MIRROR_COLUMN} from "./environment-outside.mjs";

const f=x=>x.toFixed(7);
/** How far away the skyline is for the haze, and how high the eye is above the apron, in metres: 示意. */
const SKYLINE=500,EYE=4;
/** Tones of the sky above KNEE are taken back softly, white to about KNEE+RANGE: the film curve is so flat there that a little more would mean any amount of light. */
const KNEE=.45,RANGE=.45;

/**
 * GLSL: vec3 mirrored(vec3 d, vec3 ground), what lies in the direction d far from the aircraft. ground: colour of the apron.
 * skyBlur: mipmap level of the clouds. Uniforms: `mirror` of environment.mjs.
 */
export const MIRROR=/*glsl*/`${SCENERY_PARS}${SKY_MIRRORED}${MIRROR_COLUMN}
uniform sampler2D uMirror;uniform float uPictured;
/** The sky has its own film, everything else that of three.js: the light that the latter shows as bright as the sky is on the screen, in the same hue. */
vec3 unfilmed(vec3 shown){
  float is=max(dot(shown,vec3(.2126,.7152,.0722)),1e-6),y=min(is,${f(KNEE)})+${f(RANGE)}*(1.-exp(-max(is-${f(KNEE)},0.)*${f(1/RANGE)})),a=1.-y*${f(FILM.c)},b=${f(FILM.a)}-y*${f(FILM.d)},c=-${f(FILM.b)}-y*${f(FILM.e)};
  return shown*((sqrt(b*b-4.*a*c)-b)/(2.*a*is)*${f(1/FILM.exposure)});
}
vec3 mirrored(vec3 d,vec3 ground){
  vec3 c=uPictured>.5?unfilmed(exposed(skyTowards(d))):skyAt(d);
  // Hills and buildings: only their outline and their lamps are kept, their colour is that of things in haze.
  vec4 far=textureLod(uMirror,vec2(mirrorColumn(d.xz),clamp(asin(clamp(d.y,-1.,1.))*${f(1/(L.MIRROR_TOP*L.RAD))},0.,1.)),0.);
  float clear=exp(-uBeta.g*${f(SKYLINE)}); // in fog little of them is left, and the apron too ends in grey
  ground=mix(c,ground,exp(-uBeta.g*${f(EYE)}/max(-d.y,.001)));
  c=mix(c,skyAt(vec3(d.x,.04,d.z))*.38+uAmb*.10,far.a*clear)+far.rgb*(3.4*uLamp*clear);
  return mix(ground,c,smoothstep(-.006,.004,d.y));
}`;
