// SPDX-License-Identifier: GPL-2.0-only
// Cuts the smooth nacelle of the upstream model into what opens on a real one: two fan cowls at each engine and the small
// oil door on the right one. Adds what a cut skin lacks: inner sides, edges, ribs, latches and struts. Where the cowls
// begin and end is published (Airbus Aircraft Characteristics 2-12-0), everything else is by eye (示意).
import {COWL,OIL_DOOR,STRUT,around} from "../../src/access-parts.mjs";
import {buildBvh,trace} from "../raytrace.mjs";
import {mend} from "./mend.mjs";
import {seals} from "./seals.mjs";
import {BELOW,add,facing,loft,minus,paintOf,rod,solid,split,unit} from "./shapes.mjs";

const LINING=paintOf([58,60,62],[.55,0],"cowl inside"),EDGE=paintOf([150,153,156],[.45,.3],"cowl edge"),RIB=paintOf([72,74,76],[.55,0],"cowl rib");
export const STEEL=paintOf([178,176,170],[.32,.9],"steel"),RED=paintOf([176,30,26],[.6,0],"red"),PALE=paintOf([200,202,205],[.24,.95],"polished");
const RAD=Math.PI/180,THICK=.03;
const isSkin=t=>/^EngineLEAP[LR]$/.test(t.object);
/** Degrees around the engine from its top, to the left positive; metres from its axis. */
const angleOf=(i,p)=>Math.atan2(p[2]-COWL.centres[i][2],p[1]-COWL.centres[i][1])/RAD,radiusOf=(i,p)=>Math.hypot(p[2]-COWL.centres[i][2],p[1]-COWL.centres[i][1]);
const middle=t=>t.corners.reduce((s,c)=>add(s,c.p,1/3),[0,0,0]);
/** Positive towards larger angles, for points less than half a turn away. */
const beyond=(i,degrees)=>p=>(p[2]-COWL.centres[i][2])*Math.cos(degrees*RAD)-(p[1]-COWL.centres[i][1])*Math.sin(degrees*RAD);

/** Shape of the nacelle from its own triangles: function (x, degrees) to radius. */
export function nacelleRadius(triangles,i){
  const own=triangles.filter(t=>isSkin(t)&&(middle(t)[2]<0?1:0)===i&&radiusOf(i,middle(t))>1.1),bvh=buildBvh(Float32Array.from(own.flatMap(t=>t.corners.flatMap(c=>c.p)))),hit={};
  return (x,degrees)=>{
    const [,y,z]=COWL.centres[i],q=Math.min(COWL.rear-.02,Math.max(COWL.front+.001,x));
    if(!trace(bvh,q,y+Math.cos(degrees*RAD),z+Math.sin(degrees*RAD),0,Math.cos(degrees*RAD),Math.sin(degrees*RAD),1,hit))throw new Error("No nacelle at "+x+", "+degrees);
    return 1+hit.t;
  };
}
/** The upstream triangles with the outer skin of the cowls and oil doors as objects of their own. The wall behind the units stays. */
export function cutCowls(triangles){
  const out=[];
  const wall=t=>{const i=middle(t)[2]<0?1:0;return /^EngineLEAP.?\.Inner$/.test(t.object)&&t.corners.every(c=>radiusOf(i,c.p)>1.03);};
  for(const t of triangles)if(!isSkin(t))out.push(...wall(t)?split([t],p=>p[0]-COWL.rear)[1]:[t]); // a plain tube stood where the units are
  for(const i of [0,1]){
    let list=triangles.filter(t=>isSkin(t)&&(middle(t)[2]<0?1:0)===i);
    const outer=t=>t.corners.every(c=>radiusOf(i,c.p)>1.1),cut=(test,side)=>{list=list.flatMap(t=>test(t)?split([t],side).flat():[t]);};
    const near=(t,degrees)=>{const c=middle(t);return outer(t)&&c[0]>COWL.front&&c[0]<COWL.rear&&Math.cos((angleOf(i,c)-degrees)*RAD)>.5;};
    for(const x of [COWL.front,COWL.rear])cut(outer,p=>p[0]-x);
    for(const degrees of [COWL.hinge,-COWL.hinge,180])cut(t=>near(t,degrees),beyond(i,degrees));
    const beside=t=>near(t,(OIL_DOOR.top+OIL_DOOR.bottom)/2);
    for(const x of [OIL_DOOR.front,OIL_DOOR.rear])cut(beside,p=>p[0]-x);
    for(const degrees of [OIL_DOOR.top,OIL_DOOR.bottom])cut(beside,beyond(i,degrees));
    out.push(...list.map(t=>{
      const c=middle(t),a=angleOf(i,c);
      if(!outer(t)||c[0]<COWL.front||c[0]>COWL.rear||Math.abs(a)<COWL.hinge)return t;
      if(c[0]>OIL_DOOR.front&&c[0]<OIL_DOOR.rear&&a<OIL_DOOR.top&&a>OIL_DOOR.bottom)return {...t,object:"OilDoor"+(i+1)};
      return {...t,object:"FanCowl"+(i+1)+(a>0?"L":"R")};
    }));
  }
  return mend(out,triangles);
}
/** The seals around the cowls and oil doors of the cut skin. The two cowls meet at the bottom, where the left one carries it. */
export function cowlSeals(triangles){
  // 7 mm below the skin: that bends behind the rear edge, and flatter rubber came through as a black wedge.
  // Beside the pylon the upstream skin folds back into the cowl. Along that fold the seal would stand on edge.
  const outside=(i,t)=>{const c=middle(t);return t.corners.reduce((s,{n})=>s+n[1]*(c[1]-COWL.centres[i][1])+n[2]*(c[2]-COWL.centres[i][2]),0)>.9;};
  const of=(id,i)=>triangles.filter(t=>t.object===id&&outside(i,t)),out=[];
  for(const i of [0,1])for(const side of ["L","R"]){
    const id="FanCowl"+(i+1)+side,low=e=>e.every(p=>Math.abs(angleOf(i,p))>179.5);
    out.push(...seals(of(id,i),e=>low(e)?side==="L"&&id:"EngineLEAP"+"LR"[i],.007));if(side==="R")out.push(...seals(of("OilDoor"+(i+1),i),()=>id));
  }
  return out;
}
const steps=(from,to,size)=>{const n=Math.max(1,Math.round(Math.abs(to-from)/size));return Array.from({length:n+1},(_,k)=>from+(to-from)*k/n);};
/** Inner side and edges of a piece of the nacelle between two x and two angles; hole: [x, x, degrees, degrees] left open. */
function lining(object,i,radius,[front,rear,from,to],hole){
  const xs=[...new Set([...steps(front,rear,.2),...(hole||[]).slice(0,2)])].sort((a,b)=>a-b),angles=[...new Set([...steps(from,to,7),...(hole||[]).slice(2)])].sort((a,b)=>a-b);
  const inner=(x,a)=>around(i,x,a,radius(x,a)-THICK),outer=(x,a)=>around(i,x,a,radius(x,a)-BELOW),axis=p=>[0,COWL.centres[i][1]-p[1],COWL.centres[i][2]-p[2]],out=[];
  const sheet=loft(object,LINING,angles.map(a=>xs.map(x=>inner(x,a))),{smooth:true});
  const kept=hole?sheet.filter(t=>{const c=middle(t),a=angleOf(i,c);return !(c[0]>hole[0]&&c[0]<hole[1]&&a>hole[2]&&a<hole[3]);}):sheet;
  out.push(...facing(kept,t=>axis(middle(t))));
  const centre=around(i,(front+rear)/2,(from+to)/2,1.2);
  const border=([x0,x1,a0,a1],inwards)=>{
    const mid=around(i,(x0+x1)/2,(a0+a1)/2,1.2),row=a=>angles.filter(q=>q>=a0&&q<=a1).map(q=>[inner(a,q),outer(a,q)]),side=a=>xs.filter(q=>q>=x0&&q<=x1).map(q=>[inner(q,a),outer(q,a)]);
    const face=(sections,way)=>facing(loft(object,EDGE,sections),()=>inwards?way.map(v=>-v):way);
    out.push(...face(row(x0),[-1,0,0]),...face(row(x1),[1,0,0]));
    for(const a of [a0,a1])out.push(...face(side(a),minus(around(i,(x0+x1)/2,a,1.2),mid)));
  };
  border([front,rear,from,to],false);if(hole)border(hole,true);
  return {faces:out,centre};
}
const ribs=(object,i,radius,places,from,to)=>places.flatMap(x=>solid(object,RIB,steps(from,to,7).map(a=>[[-.022,0],[-.016,.022],[.016,.022],[.022,0]].map(([d,h])=>around(i,x+d,a,radius(x+d,a)-THICK-h))),{smooth:true}));

/** Everything of our own on the cowls. radii: nacelleRadius() of both engines. */
export function cowlShapes(radii){
  const out=[];
  for(const i of [0,1]){
    const radius=radii[i],door=[OIL_DOOR.front,OIL_DOOR.rear,OIL_DOOR.bottom,OIL_DOOR.top];
    for(const [side,from,to] of [["L",COWL.hinge,180],["R",-180,-COWL.hinge]]){
      const id="FanCowl"+(i+1)+side,inside=id+".Inner",hole=side==="R"?door:null;
      out.push(...lining(inside,i,radius,[COWL.front,COWL.rear,from,to],hole).faces,...ribs(inside,i,radius,[9.60,10.50,10.92],from+3,to-3));
      for(const [n,x] of STRUT.x.entries()){
        const sign=side==="L"?1:-1,base=around(i,x,sign*STRUT.base[0],STRUT.base[1]),end=around(i,x,sign*STRUT.pin[0],STRUT.pin[1]),way=unit(minus(end,base));
        out.push(...rod("CowlStrut"+(i+1)+side+n,STEEL,add(base,way,-.012),add(base,way,.62),[[0,.014],[.9,.014],[1,.011]],8),...rod("CowlStrutRod"+(i+1)+side+n,PALE,add(end,way,.012),add(end,way,-.655),[[0,.012],[.06,.0075],[1,.0075]],8));
      }
    }
    out.push(...lining("OilDoor"+(i+1)+".Inner",i,radius,door).faces);
    // Latches along the lowest edge, on the left cowl; their handles lie flush in the skin and show as small steel plates.
    for(const x of [9.62,10.02,10.45,10.88]){
      const plate=(a,b,w,h,paint)=>solid("FanCowl"+(i+1)+"L",paint,[a,b].map(q=>[[178.9-w,-.004],[178.9-w,h],[178.9,h],[178.9,-.004]].map(([d,r])=>around(i,q,d,radius(q,179)+r))));
      out.push(...plate(x-.055,x+.045,1.7,.0045,STEEL),...plate(x+.045,x+.062,1.7,.0055,RED));
    }
    // The flag lies flat on the skin and is hidden under it while the latch is closed.
    const at=radius(9.76,150)-.012;out.push(...solid("CowlFlag"+(i+1),RED,[9.72,9.80].map(x=>[[150,0],[150,.004],[153.4,.004],[153.4,0]].map(([a,h])=>around(i,x,a,at+h)))));
  }
  return out;
}
/** Skin that stays above the engine, seen from below once a cowl is open. */
export const roofLining=(object,i,radius)=>lining(object,i,radius,[COWL.front,COWL.rear,-COWL.hinge,COWL.hinge]).faces;
