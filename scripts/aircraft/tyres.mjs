// SPDX-License-Identifier: GPL-2.0-only
// The sidewall of a tyre swells where the weight of the aircraft presses it onto the ground. The wheels turn, this does
// not: it is a part of its own on the axle, drawn only while the strut is pressed. How far it swells is by eye (示意).
import {ROLLING_RADIUS} from "../../src/aircraft-gear.mjs";
import {add,facing,loft,minus,paintOf,unit} from "./shapes.mjs";

const RUBBER=paintOf([41,40,40],[.65,0],"tyre"),RAD=Math.PI/180;
/** Object of the wheels, that of the swelling, number of the gear, radius of the tyre, how far it swells and how many degrees to each side. */
const TYRES=[["MLGWheelsL","TyreBulgeL",1,.5842,.017,42],["MLGWheelsR","TyreBulgeR",2,.5842,.017,42],["NLGWheels","TyreBulgeN",0,.381,.007,34]];
/** The wheels that a swelling belongs to; undefined for any other object. */
export const wheelsOf=object=>TYRES.find(([,swelling])=>swelling===object)?.[0];
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};

/** Outline of a tyre: half its width at a distance from its axle, and how fast its shading says that changes; from [radius, z, normal outwards, normal along]. */
function outlineOf(corners,z){
  const by=new Map();for(const [r,at,out,along] of corners){const k=Math.round(r*500)/500,wide=Math.abs(at-z);if(!by.has(k)||by.get(k).wide<wide)by.set(k,{wide,slope:-out/Math.max(.2,Math.abs(along))});}
  const table=[...by].sort((a,b)=>a[0]-b[0]);
  return r=>{let i=table.findIndex(([x])=>x>=r);if(i<0)i=table.length-1;if(i===0)return table[0][1];const [[a,p],[b,q]]=[table[i-1],table[i]],t=Math.min(1,(r-a)/(b-a));return {wide:p.wide+(q.wide-p.wide)*t,slope:p.slope+(q.slope-p.slope)*t};};
}
export function bulges(triangles){
  const out=[];let place=300; // each side has a place of its own on the sheets: the light on it differs
  const range=(list,k)=>list.reduce(([a,b],p)=>[Math.min(a,p[k]),Math.max(b,p[k])],[1e9,-1e9]),middles=new Map();
  for(const [wheels,object,gear,radius,most,reach] of TYRES){
    const points=triangles.filter(t=>t.object===wheels).flatMap(t=>t.corners.map(c=>Object.assign([...c.p],{n:c.n})));if(!points.length)throw new Error("No "+wheels);
    const mid=k=>{const [a,b]=range(points,k);return (a+b)/2;},[x,y,axle]=[0,1,2].map(mid),height=ROLLING_RADIUS[gear];middles.set(object,[x,y,axle]);
    // The right main wheels are the left ones in another place, see sameWheels() in model.mjs, and so is this: they share a picture.
    if(object==="TyreBulgeR"){const way=minus(middles.get(object),middles.get("TyreBulgeL"));out.push(...out.filter(t=>t.object==="TyreBulgeL").map(t=>({...t,object,corners:t.corners.map(c=>({...c,p:add(c.p,way,1)}))})));continue;}
    for(const side of [-1,1]){
      const own=points.filter(p=>(p[2]-axle)*side>0);
      const rubber=own.map(p=>{const r=Math.hypot(p[0]-x,p[1]-y);return [r,p[2],(p.n[0]*(p[0]-x)+p.n[1]*(p[1]-y))/(r||1),p.n[2]];}).filter(([r])=>r>radius*.62);
      const [a,b]=range(rubber,1),z=(a+b)/2,outline=outlineOf(rubber,z);
      for(const face of [-1,1]){
        /** What the weight adds to half the width at a radius and an angle, and which way the swollen surface faces: as the tyre around it, or an edge would show. */
        const more=(r,angle)=>most*Math.cos(angle/reach*Math.PI/2)**2*smooth(radius*.68,radius*.88,r);
        const normal=p=>{const dx=p[0]-x,dy=p[1]-y,r=Math.hypot(dx,dy),angle=Math.atan2(dx,-dy)/RAD,slope=outline(r).slope+(more(r+.004,angle)-more(r-.004,angle))/.008;return unit([-slope*dx/r,-slope*dy/r,face]);};
        const sections=Array.from({length:9},(_,i)=>{
          const angle=(i/4-1)*reach,ground=Math.min(radius*.965,(height+.002)/Math.cos(angle*RAD));
          return Array.from({length:5},(_,k)=>{
            const r=radius*.68+(ground-radius*.68)*k/4,edge=k===0||Math.abs(i-4)===4;
            return [x+Math.sin(angle*RAD)*r,y-Math.cos(angle*RAD)*r,z+face*(outline(r).wide+more(r,angle)-(edge?.006:.003))]; // its edge lies inside the tyre
          });
        });
        for(const t of facing(loft(object,RUBBER,sections,{from:place++}),()=>[0,0,face]))
          out.push({...t,corners:t.corners.map(c=>({...c,n:normal(c.p)}))});
      }
    }
  }
  return out;
}
