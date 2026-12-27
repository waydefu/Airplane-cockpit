// SPDX-License-Identifier: GPL-2.0-only
// The mown grass of the airfield, beside the pavement (pavement.mjs) and on the real ground around it (land-shaders.mjs): both ask here, with the
// same place, so that no line shows where one ends and the other begins. One small pattern is calculated (grass-logic.mjs, made in ground-grain.mjs), nothing is downloaded. It is read at two
// sizes; both grow finer than a pixel and average to nothing before they could shimmer, and beyond FAR they are not read at all.
//
// How it looks is 示意, compared with photographs of Songshan: patches of green and straw, a pale mown strip and a worn rim along the pavement.

const f = x => x.toFixed(4);
/** Metres that the pattern covers, blades and tufts; tallest tuft that hides what is behind it; beyond this many metres from the eye only patches are left. */
const NEAR = Object.freeze({blades: 1.3, tufts: 4.3, tall: .09, far: 170});
/**
 * GLSL. vec3 turf(at, way, high, blots, rim, base). at: metres along and across the runway. way: from the eye to it, in the same directions, high: the eye above it.
 * blots: brightness of patches of some 25 and 4 m, 0 to 1. rim: 1 beside the pavement to 0 in the open. base: mean colour here, or below 0. Needs uFine: 0 leaves only the patches.
 */
export const TURF_ON = /*glsl*/`
uniform sampler2D uTurf;
vec3 turf(vec2 at,vec2 way,float high,vec2 blots,float rim,vec3 base){
  const vec3 fresh=vec3(.060,.096,.028),straw=vec3(.150,.138,.066),soil=vec3(.118,.098,.070);
  float dist=length(way),near=uFine>.5?1.-smoothstep(${f(NEAR.far * .45)},${f(NEAR.far)},dist):0.;
  vec4 tuft=vec4(.5),blade=vec4(.5);
  if(near>0.){
    // What stands up hides what lies behind it: the eye meets a tuft before the ground it would have seen there.
    vec2 back=way/max(high,.3);back*=min(1.,7./max(length(back),.01));vec2 wide_=mat2(.8,-.6,.6,.8)*at*${f(1 / NEAR.tufts)};
    vec2 ax=dFdx(at),ay=dFdy(at),wx=mat2(.8,-.6,.6,.8)*ax*${f(1 / NEAR.tufts)},wy=mat2(.8,-.6,.6,.8)*ay*${f(1 / NEAR.tufts)};
    float up=textureGrad(uTurf,wide_,wx,wy).a*${f(NEAR.tall)};vec2 hit=at-back*up;
    tuft=textureGrad(uTurf,mat2(.8,-.6,.6,.8)*hit*${f(1 / NEAR.tufts)},wx,wy);
    blade=textureGrad(uTurf,hit*${f(1 / NEAR.blades)},ax*${f(1 / NEAR.blades)},ay*${f(1 / NEAR.blades)});
    tuft=mix(vec4(.5),tuft,near);blade=mix(vec4(.5),blade,near);
  }
  // Mown in lanes along the runway, there and back: the blades lie away from the eye in one and towards it in the next.
  float lane=at.y/4.6+.12*sin(at.x*.021),thin=1.-smoothstep(.15,.6,fwidth(lane)),turn=thin*(smoothstep(.42,.58,abs(fract(lane*.5)*2.-1.))-.5)*way.x/max(dist,1.);
  float dry=.42+(blots.x-.5)*1.5+(blots.y-.5)*.6+(tuft.b-.5)*.5+(tuft.g-.5)*.7+(blade.g-.5)*.9+turn*.12+rim*.35;
  if(base.r>=0.)dry+=clamp((base.r/max(base.g,.001)-.86)*1.3,-.35,.45);
  dry=clamp(dry,0.,1.);vec3 c=mix(fresh,straw,dry);
  c=mix(c,soil,clamp(rim*1.6-.75+(tuft.b-.5)*1.6+(blots.y-.5)*1.2-(blade.a-.5),0.,1.)*rim);
  float tone=1.+(blade.r-.5)*1.5+(tuft.r-.5)*1.7+(tuft.b-.5)*.35+(blots.x-.5)*.30+(blots.y-.5)*.25+turn*.16;
  return c*max(tone,.25);
}`;
