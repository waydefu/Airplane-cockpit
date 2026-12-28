// SPDX-License-Identifier: GPL-2.0-only
// The mown grass of the airfield, beside the pavement (pavement.mjs) and on the real ground around it (land-shaders.mjs): both ask here, with the
// same place, and get the same colour, so that no line shows where one ends and the other begins. One small pattern is calculated (grass-logic.mjs, made in
// ground-grain.mjs), nothing is downloaded. It is read at two sizes; both grow finer than a pixel and average to nothing before
// they could shimmer, and beyond NEAR.far they are not read at all.
//
// Patches come from numbers made of the place, not from the satellite: at ten metres a point it has the grey of a taxiway in the grass beside it.
// How it looks is 示意, compared with photographs of Songshan: patches of green and straw, here and there a trace of the mower, and a worn rim along
// the pavement.
import {TURF} from "./grass-logic.mjs";

const f = x => x.toFixed(4);
/**
 * Metres that the pattern covers, blades and tufts; tallest tuft that hides what is behind it; beyond this many metres from the eye only patches are
 * left. lane: width of what a mower cuts in one go, on average, and between which distances its traces fade.
 */
const NEAR = Object.freeze({blades: 1.3, tufts: 4.3, tall: .09, far: 160, lane: 4.6, lanes: Object.freeze([70, 260])});
/**
 * GLSL. vec3 turf(at, ax, ay, way, high, rim): colour. at: metres along and across the runway, ax, ay: dFdx and dFdy of it, taken where every
 * point of the picture passes. way: from the eye to it, in the same directions, high: the eye above it. rim: 1 beside the pavement to 0 in the open.
 * Needs uFine: 0 leaves only the patches.
 */
export const TURF_ON = /*glsl*/`
uniform sampler2D uTurf;
// Which smaller copy of a picture to read, 0 for one that covers a metre with one pixel: at a flat angle one between the long and the short side of the point. Several times
// cheaper than letting the graphics card look along the long side, allowed inside a branch, and for a pattern as good to look at.
float copyFor(vec2 ax,vec2 ay){float a=dot(ax,ax),b=dot(ay,ay);return .5*log2(max(max(sqrt(a*b),max(a,b)*.0625),1e-14));}
/** Smooth hills and dips from 0 to 1, one to a unit. The four corners share what they can: this runs four times for a point of the picture. */
float hills(vec2 p){
  vec2 i=floor(p),e=p-i,x=50.*fract(vec2(i.x,i.x+1.)*.3183099+.71),y=50.*fract(vec2(i.y,i.y+1.)*.3183099+.113);e*=e*(3.-2.*e);
  vec4 h=fract(x.xyxy*y.xxyy*(x.xyxy+y.xxyy));vec2 r=mix(h.xy,h.zw,e.y);return mix(r.x,r.y,e.x);
}
vec3 turf(vec2 at,vec2 ax,vec2 ay,vec2 way,float high,float rim){
  const vec3 fresh=vec3(.060,.096,.028),straw=vec3(.150,.138,.066),soil=vec3(.118,.098,.070);
  float dist=length(way),near=uFine>.5?1.-smoothstep(${f(NEAR.far * .4)},${f(NEAR.far)},dist):0.,wide_=abs(ax.y)+abs(ay.y);
  // Patches of some 150, 35, 7 and 2 m, turned so that none of them lies along the runway.
  float field=hills(vec2(at.x*.0064+at.y*.0021,at.y*.0069-at.x*.0017)),
    patch_=hills(vec2(at.x*.026-at.y*.011,at.y*.028+at.x*.009)+7.),
    spot=hills(vec2(at.x*.10+at.y*.09,at.y*.11-at.x*.08)+3.),
    fromHere=near*smoothstep(14.,40.,high),
    crumb=fromHere>0.?fromHere*(hills(vec2(at.x*.47-at.y*.36,at.y*.44+at.x*.39)+5.)-.5):0.; // from low down the tufts say enough
  vec4 tuft=vec4(.5),blade=vec4(.5);
  if(near>0.){
    const mat2 turned=mat2(.8,-.6,.6,.8)*${f(1 / NEAR.tufts)};const float small=${f(1 / NEAR.blades)};
    // What stands up hides what lies behind it: the eye meets a tuft before the ground it would have seen there.
    vec2 back=way/max(high,.3);back*=min(1.,7./max(length(back),.01))*${f(NEAR.tall)};
    float level=copyFor(ax,ay)+${f(Math.log2(TURF.size))};
    // Pushed to and fro by the patches, or the tufts would stand in rows seen from above; and there they lie closer together than one can tell.
    tuft=textureLod(uTurf,turned*(at+vec2(spot-patch_+crumb*.5,patch_+spot-crumb*.4)*2.6),level-${f(Math.log2(NEAR.tufts))});
    blade=textureLod(uTurf,(at-back*tuft.a)*small,level-${f(Math.log2(NEAR.blades))});
    tuft=mix(vec4(.5),tuft,near*(1.-.75*smoothstep(18.,60.,high)));blade=mix(vec4(.5),blade,near*(1.-.7*smoothstep(25.,60.,high)));
  }
  // Traces of the mower along the runway, there and back: the blades lie away from the eye in one and towards it in the next. Airport grass is cut with wide
  // tractors, not like a football pitch: the traces differ in width, show in parts of the field only, and not from far away.
  float seen_=smoothstep(.42,.68,field*.6+patch_*.4)*(1.-smoothstep(${f(NEAR.lanes[0])},${f(NEAR.lanes[1])},dist))
    *(1.-smoothstep(.15,.6,wide_*${f(1 / NEAR.lane)})),turn=0.;
  if(seen_>0.){
    float lane=at.y*${f(1 / NEAR.lane)}+.42*sin(at.y*.24)+.5*sin(at.y*.087+1.)+(patch_-.5)*.5;
    turn=seen_*(smoothstep(.36,.64,abs(fract(lane*.5)*2.-1.))-.5)*way.x/max(dist,1.);
  }
  float broad=(field-.5)*.9+(patch_-.5)*.6;
  float dry=.47+broad*1.1+(spot-.5)*.35+crumb*.45+(tuft.b-.5)*.5+(tuft.g-.5)*.7+(blade.g-.5)*.9+turn*.07+rim*.35;
  dry=clamp(dry,0.,1.);vec3 c=mix(fresh,straw,dry);
  c=mix(c,soil,clamp(rim*1.6-.75+(tuft.b-.5)*1.6+(spot-.5)*1.2-(blade.a-.5),0.,1.)*rim);
  float tone=1.+(blade.r-.5)*1.5+(tuft.r-.5)*1.7+(tuft.b-.5)*.35+broad*.22+(spot-.5)*.18+crumb*.30+turn*.10;
  return c*max(tone,.25);
}`;
