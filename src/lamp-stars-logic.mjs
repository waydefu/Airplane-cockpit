// SPDX-License-Identifier: GPL-2.0-only
// How large and how bright the dazzle of a lamp is, seen from some place. Pure, no three.js. All of it is set by eye (示意): the
// sizes are shares of the width of the picture, as with a lens, which makes the same star of a lamp near and far.
import {darkFor} from "./ship-light-logic.mjs";

/** Radius of the core and of the halo, reach of the rays and of the streak, for the strongest lamp 30 metres away. */
const CORE=.0040,HALO=.066,RAYS=.082,STREAK=.165;
const step=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
/**
 * How dark it is, 0 to 1, from the light of the outside views: lamps outshine what is around them well before the floodlights of the airport go on.
 * uniforms: see createOutsideUniforms().
 */
export const darkness=({skyColor,sunColor,longer})=>darkFor((skyColor.value.y+sunColor.value.y)/longer.value);
/** The width that counts: a picture on a phone held upright is narrow, but not so far away. */
export const widthFor=(width,height)=>Math.min(1.33*Math.sqrt(width*height),1.35*width);

/**
 * star: see aircraft-stars-logic.mjs, with level. cosine: of the angle between the way it shines and the way to the eye, null where it shines all
 * round. distance in metres, dark: see darkness(), haze: extinction per metre, width and height of the picture and its focal length in pixels.
 * Writes glow (0 to about 1), rays (of that), and core, halo, reach and streak in pixels.
 */
export function starLook(star,{cosine,distance,dark,haze,width,height,focal},out){
  // The halo is there from the side as well, the rays only for whom the lamp shines at.
  const wide=cosine===null?1:step(-.12,.9,cosine)**2,ahead=cosine===null?1:step(.74,.985,cosine);
  // In the beam itself, some ten degrees around its middle, it is blinding: what stands beside the lamp is lost in the glare.
  const blind=cosine===null||!star.blinds?0:star.blinds*step(.985,.999,cosine)*Math.sqrt(dark);
  const w=widthFor(width,height),near=Math.min(1.35,Math.max(.4,(30/Math.max(distance,1))**.4)),strength=.22+.78*dark;
  out.glow=star.glow*star.level*wide*strength*(1+.9*blind)*Math.exp(-distance*haze);
  const even=.35+.65*ahead*Math.sqrt(dark),strong=even*(1+.75*blind),scale=w*near*star.size;
  out.core=Math.max(1.1,scale*CORE*(.55+.45*strong),star.lens*focal/distance*.7);
  out.halo=Math.max(4,scale*HALO*strong,out.core*3);
  out.rays=star.rays*ahead*(.06+.94*dark*dark);
  out.reach=Math.max(out.core*2,scale*RAYS*strong);
  out.streak=out.rays>.03?scale*STREAK*even:0;
  return out;
}
