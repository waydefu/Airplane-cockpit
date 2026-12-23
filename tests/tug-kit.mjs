// SPDX-License-Identifier: GPL-2.0-only
// Shapes seen from above, for the tests of the tractor: boxes, the outline of an aircraft, and how far they are apart.
import {OUTLINE,WHEELBASE,NOSE_OVERHANG,pointOf} from "../src/aircraft-size-logic.mjs";
import {OUR_STAND} from "../src/airport-logic.mjs";

/** The outline with a round nose, wider than the one of the tow route: nothing of the real nose sticks out of it. */
const round=Array.from({length:17},(_,i)=>{const k=(i-8)/8;return [WHEELBASE+NOSE_OVERHANG-4*(1-Math.sqrt(1-k*k)),1.975*k];});
const PLAN=[...round,...OUTLINE.slice(2,17)];
export const aircraftAt=pose=>PLAN.map(([ahead,right])=>pointOf(pose,ahead,right));
export const boxAt=(pose,length,width)=>[[1,1],[1,-1],[-1,-1],[-1,1]].map(([a,b])=>pointOf(pose,a*length/2,b*width/2));
/** A place of ground-layout.mjs beside stand 88: x aft, z left, heading in degrees, 0 = facing aft. */
export const onStand=(x,z,degrees=0)=>({u:OUR_STAND.u+z,v:OUR_STAND.v+2.7-x,heading:-Math.PI/2+degrees*Math.PI/180});

export function toLine([px,py],[ax,ay],[bx,by]){
  const x=bx-ax,y=by-ay,t=Math.max(0,Math.min(1,((px-ax)*x+(py-ay)*y)/(x*x+y*y||1)));
  return Math.hypot(px-ax-t*x,py-ay-t*y);
}
const inside=([x,y],p)=>p.reduce((c,[ax,ay],i)=>{
  const [bx,by]=p.at(i-1);return (ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax?!c:c;
},false);
export const toShape=(point,shape)=>inside(point,shape)?0:Math.min(...shape.map((a,i)=>toLine(point,a,shape.at(i-1))));
/** Metres between two shapes, 0 if they touch. */
export const apart=(a,b)=>Math.min(...a.map(p=>toShape(p,b)),...b.map(p=>toShape(p,a)));
