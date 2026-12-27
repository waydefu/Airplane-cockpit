// SPDX-License-Identifier: GPL-2.0-only
// Numbers of what shines in the outside views, see outside-shine.mjs. Without three.js, so that they can be tested in node.
import {smooth} from "./environment-logic.mjs";

/** Side of the round picture of the sky in pixels, by quality; 0: none. Eight bytes a pixel and a third more for the smaller ones: 0.17 and 0.7 MB. */
export const SHINE_SIZE=Object.freeze({low:0,medium:128,high:256});
/** Seconds after which it is drawn anew: at the earliest while the light changes, and for clouds that drift. */
export const SHINE_AGAIN=Object.freeze({light:.1,clouds:2});
/** Aprons and taxiways are concrete, the runway is asphalt: how bright the ground is next to the apron, this many metres beside the centre line of the runway. */
const ASPHALT=.36,FROM=25,TO=45;
export const groundTone=metres=>ASPHALT+(1-ASPHALT)*smooth(FROM,TO,Math.abs(metres));
/**
 * Gloss paint. The model has one roughness for it, that of an old coat; `was` finds it again. rough: a coat in service, 示意 (new paint is
 * smoother still, 60 degree gloss 90); mirrored: share it sends back head-on: a clear coat has .04 to .05, and more is taken so that it shows beside white in the range of a screen. wider: how much
 * farther from the edge the stronger reflection begins than the rule of Schlick has it, 示意 for the same reason.
 */
export const PAINT=Object.freeze({was:.33,rough:.115,belly:.19,mirrored:.08,wider:1.2});

/**
 * Light that the apron throws up to where the aircraft hides it: the baked occlusion counts one ray, but between a pale belly and concrete
 * light goes back and forth. This share of what was hidden comes back, 示意, in every weather. The lamps of the stand keep theirs, so at night there is next to nothing of it.
 */
export const UNDERNEATH=.8;
/** Bare metal that the model has as grey paint, by the name of the object: roughness and metalness. The inner tube of a strut is chromed, 示意 how much. */
export const POLISHED=Object.freeze([[/SlidingTubeAxle/,.13,.92],[/^WindowFrames$/,.26,.75]].map(Object.freeze));
/** The faces of the tube of a strut reach higher than this, those of its axle and small parts do not; metres. */
export const TUBE_FROM=.3;

/**
 * GLSL: vec3 skyShine(vec3 r, float rough, float spread), sky and skyline in the direction r. The picture is a view of the sky from above, the
 * horizon a circle in it: no seam, and no direction needs an angle. spread: how much r changes from pixel to pixel.
 */
export const SKY_SHINE=/*glsl*/`
uniform float shine;uniform sampler2D shineMap;
vec3 skyShine(vec3 r,float rough,float spread){
  float size=float(textureSize(shineMap,0).x);
  return textureLod(shineMap,r.xz/(1.+max(r.y,0.))*.45+.5,log2(max(size*max(rough*rough,.45*spread),1.))).rgb;
}`;
