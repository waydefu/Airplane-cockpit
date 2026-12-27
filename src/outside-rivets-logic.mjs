// SPDX-License-Identifier: GPL-2.0-only
// Rows of flush rivets on the skin of the aircraft, worked out for every pixel instead of drawn in a picture: a head is 7 mm wide and
// a texel of the skin 10 to 20. Only at the highest quality, and only near the eye. No three.js.
//
// Rows are where the structure is: at the frames, between the cabin windows, and at the stringers of the fuselage; at the spars, ribs and
// stringers of the wing box; around the lip of an inlet. Rudder, tailplane, flaps, ailerons, spoilers and the fairing at the belly are composite
// and have none. On wings, tailplane and belly the air combs the film of dirt into fine lines, which are worked out here as well. The places fit the panel joints of the upstream drawing, all metres in the frame of the aircraft; pitch, size and tone: 示意.
import {RIVETED} from "./aircraft-parts.mjs";

export const RIVET=Object.freeze({half:.0031,pitch:.026,tone:.34, // half the side of a square as large as a head; tone: how much darker
  grime:.011,soil:.085,                                        // dirt on both sides of a row: half its width, how much darker
  near:Object.freeze([.001,.0022]),wide:.03,faint:.045,        // wings and lips: size of a pixel over which heads and dirt turn into one soft line; half its width, how much darker
  from:.016,to:.05});                                          // size of a pixel on the skin, metres, at which rows fade and are gone
/** Fuselage: a cabin window and the pitch of the windows ahead of `middle` and behind it; one row of the stringers and their pitch, beside and above. */
export const BODY=Object.freeze({middle:12.5,front:Object.freeze([3.74,.5382]),rear:Object.freeze([13.556,.55995]),beside:Object.freeze([.09,.1925]),above:Object.freeze([.714,.1925])});
/** Right angles to the spars: slope dx/dz of the front and rear spar and where they would meet z = 0; ribs lie halfway between the covers of the tank. */
export const WING=Object.freeze({front:Object.freeze([.5103,10.062]),rear:Object.freeze([.3626,12.869]),stringers:.17,
  // Along the rear spar the bays differ in length: up to where, the middle of one bay, how long; the last one goes on to the tip.
  ribs:Object.freeze([[10.22,10.22,.6133],[11.28,10.22,.53],[13.2,13.2,.64],[14.08,13.2,.88],[Infinity,14.08,.576]].map(Object.freeze)),covers:Object.freeze([11.638,.058,.19])});
/** Lines in the film of dirt: how many to a metre from close by and from farther away, how strong those are beside the others, how much darker or lighter, size of a pixel at which they fade and are gone. */
export const FILM=Object.freeze({lines:21,broad:6,soft:.2,tone:.13,belly:.10,from:.010,to:.035});
/** Rings of fasteners of an inlet, metres aft. */
export const LIP=Object.freeze([9.245,9.44]);

const f=x=>x.toFixed(4),cos=slope=>1/Math.hypot(1,slope),{half,pitch,tone,grime,soil,near,wide,faint,from,to}=RIVET;
const bay=WING.ribs.map(([until,middle,long])=>(until<Infinity?`r<${f(until)}?`:"")+`vec2(${f(middle)},${f(long)})`).join(":");
/**
 * GLSL: float rivets(int zone, vec3 s, float up, vec3 px): how much darker the paint is, or lighter, at the place s in the frame of the aircraft. up: height of
 * the normal, px: how much s changes from pixel to pixel along each axis. Every row is averaged over the pixel, so it gets fainter with the distance.
 * What is only a few pixels wide would still jump when the eye moves: on wings and
 * flaps, which one looks along, heads and fine lines are for the nearest metre or two, then wider and fainter ones take over.
 */
export const RIVETS=/*glsl*/`
/** Share of a pixel w wide at x that a strip of this half width covers. */
float strip(float x,float wide,float w){return clamp((w*.5+wide-abs(x))/w,0.,min(1.,2.*wide/w));}
/** The same for strips that repeat along x. */
float strips(float x,float w){
  const float share=${f(2*half/pitch)};vec2 t=(x+vec2(-.5,.5)*w+${f(half)})*${f(1/pitch)},i=floor(t)*share+min(fract(t),share);
  return (i.y-i.x)*${f(pitch)}/w;
}
/** One row: d metres beside it, at this place along it; w: size of the pixel in both directions; far: 0 heads and their dirt, 1 only a soft line. */
float row(float d,float along,vec2 w,float far){
  w=max(w,.0004);if(abs(d)>w.x*.5+${f(wide)})return 0.;
  float line=far*${f(faint)}*(1.-smoothstep(0.,${f(wide)},abs(d)));if(far==1.||abs(d)>w.x*.5+${f(grime)})return line;
  float dot_=strip(d,${f(half)},w.x)*strips(along,w.y);
  if(max(w.x,w.y)<.003){float r=length(vec2(d,(fract(along*${f(1/pitch)}+.5)-.5)*${f(pitch)})),e=max(w.x,w.y)*.7;dot_=1.-smoothstep(${f(half*1.128)}-e,${f(half*1.128)}+e,r);}
  return line+(1.-far)*(dot_*${f(tone)}+strip(d,${f(grime)},w.x)*${f(soil)});
}
float chance(vec2 i){return fract(sin(dot(i,vec2(12.99,78.23)))*4375.85);}
/** Lines along x, from -0.4 to 0.6, on average 0. */
float lines(vec2 q){
  vec2 i=floor(q),e=q-i;e*=e*(3.-2.*e);
  return smoothstep(.35,.9,mix(mix(chance(i),chance(i+vec2(1.,0.)),e.x),mix(chance(i+vec2(0.,1.)),chance(i+1.),e.x),e.y))-.33;
}
/** z: across the lines, w: size of the pixel there. */
float film(float x,float z,float w){
  if(w>${f(FILM.to)})return 0.;
  float far=smoothstep(${f(near[0])},${f(near[1])},w),k=far>0.?lines(vec2(x*.8,z*${f(FILM.broad)}))*${f(FILM.soft)}:0.;
  if(far<1.)k=mix(lines(vec2(x*.8,z*${f(FILM.lines)})),k,far);
  return k*(1.-smoothstep(${f(FILM.from)},${f(FILM.to)},w));
}
float nearest(float x,float pitch){return (fract(x/pitch+.5)-.5)*pitch;}
float rivets(int zone,vec3 s,float up,vec3 px){
  float size=max(px.x,max(px.y,px.z)),k,dirt=0.,far=smoothstep(${f(near[0])},${f(near[1])},size);if(size>${f(to)})return 0.;
  if(zone==${RIVETED.film})return film(s.x,s.z,px.z)*${f(FILM.tone)};
  if(zone==${RIVETED.wing}){
    float z=abs(s.z),front=(s.x-${f(WING.front[0])}*z-${f(WING.front[1])})*${f(cos(WING.front[0]))},c=(s.x-${f(WING.rear[0])}*z-${f(WING.rear[1])})*${f(cos(WING.rear[0]))},r=z+${f(WING.rear[0])}*s.x;
    vec2 w=vec2(px.x+px.z*${f(WING.rear[0])},px.z+px.x*${f(WING.rear[0])})*${f(cos(WING.rear[0]))};
    dirt=film(s.x,s.z,px.z)*smoothstep(-.1,.5,front)*${f(FILM.tone)};if(front<-.06||c>.06)return dirt;
    vec2 rib=${bay};
    float across=nearest(c,${f(WING.stringers)});
    if(up<0.&&abs(s.x-${f(WING.rear[0])}*z-${f(WING.covers[0])}-${f(WING.covers[1])}*z)<${f(WING.covers[2])})across=1.; // the covers of the tank
    bool spar=abs(front)<.05||abs(c)<.05;float a=(spar?1.:.45)*row(abs(front)<.05?abs(front)-.02:abs(c)<.05?abs(c)-.02:front<.05?1.:across,r*${f(cos(WING.rear[0]))},w,far);
    float b=c<0.&&front>0.?row((fract((r-rib.x)/rib.y)-.5)*rib.y*${f(cos(WING.rear[0]))},c,w.yx,far):0.;
    k=max(a,b);
  }else{
    bool beside=abs(up)<.72;float along=beside?s.y:s.z,w=beside?px.y:px.z;
    if(zone==${RIVETED.lip})k=row(abs(s.x-${f(LIP[0])})<abs(s.x-${f(LIP[1])})?s.x-${f(LIP[0])}:s.x-${f(LIP[1])},along,vec2(px.x,w),far);
    else{
      vec2 at=s.x<${f(BODY.middle)}?vec2(${BODY.front.map(f)}):vec2(${BODY.rear.map(f)});
      float frame=(fract((s.x-at.x)/at.y)-.5)*at.y,string=beside?nearest(s.y-${f(BODY.beside[0])},${f(BODY.beside[1])}):nearest(abs(s.z)-${f(BODY.above[0])},${f(BODY.above[1])});
      if(beside&&s.y>.3&&s.y<.74&&s.x>3.3&&s.x<25.7)string=1.; // the row of windows
      if(up<.1)dirt=film(s.x,along,w)*smoothstep(.1,-.5,up)*${f(FILM.belly)};
      k=s.x<3.1&&s.y>-.1?0.:max(row(frame,along,vec2(px.x,w),0.),.35*row(string,s.x,vec2(w,px.x),0.));
    }
  }
  return dirt+k*(1.-smoothstep(${f(from)},${f(to)},size))*(.62+.38*sin(s.x*2.7+s.z*2.3)*sin(s.x*1.1-s.y*4.1));
}`;
