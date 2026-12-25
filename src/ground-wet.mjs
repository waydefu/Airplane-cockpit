// SPDX-License-Identifier: GPL-2.0-only
// What wet ground mirrors in the outside views: the sky with its clouds and the skyline from the small picture of outside-shine.mjs, the
// aircraft in its colours and its lamps as long streaks. The lamps of the airport are drawn by airport-lamps.mjs. Not at the cheapest quality.
import {SKY_SHINE} from "./outside-shine-logic.mjs";
import {LAMPS_AT} from "./ship-light-logic.mjs";

const v3=a=>`vec3(${a.map(x=>x.toFixed(3)).join(",")})`,{nose,wing,beacon}=LAMPS_AT;
/** Metres from the middle to each landing light, as in aircraft-stars-logic.mjs. */
const APART=2.22;

/** GLSL: vec3 wetMirror(…), in place of the plain gradient. Needs LIVE_SHADOW and SHIP_LIGHT before it. */
export const WET_SHINE=/*glsl*/`${SKY_SHINE}
/** Light of a lamp in the ray r from s, in the frame of the aircraft: narrow to the side and long towards the eye, as on every wet road. */
float streak(vec3 s,vec3 r,vec3 lamp,float broad,float ahead){
  vec3 w=lamp-s;float t=dot(w,r);if(t<=.1)return 0.;
  vec2 level=normalize(r.xz);float across=(w.x*level.y-w.z*level.x)/t,up=(w.y-r.y*t)/t;
  return exp(-across*across/(.00025+.0024*broad)-up*up/(.004+.05*broad))*mix(1.,smoothstep(.1,.8,w.x/length(w)),ahead);
}
/** p: on the ground. d: from the eye, dist: its length. pud: 0 damp, 1 a puddle. lean: of the stones. */
vec3 wetMirror(vec3 p,vec3 d,float dist,float pud,vec2 lean){
  float calm=mix(.055,.008,pud);vec3 r=normalize(vec3(d.x/dist+lean.x*calm,max(-d.y/dist,.004),d.z/dist+lean.y*calm));
  float rough=mix(.42,.11,pud);vec3 c=skyShine(r,rough,.004);
  vec3 s=(uToShip*vec4(p,1.)).xyz,way=mat3(uToShip)*r;blurred=mix(.075,.012,pud);float ship=meetsAircraft(s,way);
  if(ship>0.){
    // White above, grey below, teal fin; what faces down has only the light of the dark wet ground.
    float sun=max(dot(-normalize(d.xz),uSunDir.xz),0.)*smoothstep(-.6,.1,metUp),open=.5+.5*metUp;
    vec3 paint=mix(mix(vec3(.17,.175,.18),vec3(.74),smoothstep(-.66,-.46,metUp)),vec3(.06,.26,.26),ofTail);
    open=mix(open,.5,ofTail);
    c=mix(c,paint*(uAmb*mix(.10,.95,open)+uSun*sun+vec3(.34,.31,.25)*uLamp*mix(.35,1.,open)),ship*.94);
  }
  float broad=1.-pud;vec3 warm=vec3(1.,.95,.86);
  if(uBeams.x+uBeams.y+uBeams.z>0.)c+=warm*mix(1.7,6.,pud)*((uBeams.x*.35+uBeams.y)*streak(s,way,${v3(nose)},broad,1.)
    +uBeams.z*(streak(s,way,${v3([wing[0],wing[1],APART])},broad,1.)+streak(s,way,${v3([wing[0],wing[1],-APART])},broad,1.)));
  if(uBeacon>0.)c+=vec3(1.,.05,.03)*(uBeacon*mix(1.,3.,pud)*streak(s,way,${v3(beacon)},broad,0.));
  return c;
}`;
