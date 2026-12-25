// SPDX-License-Identifier: GPL-2.0-only
// How well the skin around an opening still meets the frame and the lining behind it once smooth.mjs has bent it. A gap there
// does not show while the door is shut: it lets the sky through when somebody opens it. The build measures and stops.
import {add,cross,dot,length,minus} from "./shapes.mjs";

/** The openings whose frame meets the skin upstream, by the object that closes them. */
export const OPENINGS=["DoorL1","DoorR1","DoorL4","DoorR4","Cargo1","Cargo2","Cargo3","MLGGearDoorL","MLGGearDoorR","NLGForewardDoorL","NLGForewardDoorR","RatDoorL","RatDoorR"];
const STEP=.02,MET=5e-4,NEAR=.03; // metres: between two samples, that counted as closed before, and how far to look
const key=p=>p.map(x=>Math.round(x*1e4)).join();

/** The nearest point of the edge a-b. */
function onEdge(p,a,b){const way=minus(b,a),u=dot(minus(p,a),way)/(dot(way,way)||1);return add(a,way,Math.max(0,Math.min(1,u)));}
function toTriangle(p,[a,b,c]){
  const n=cross(minus(b,a),minus(c,a)),l=length(n);
  if(l>1e-12){
    const off=dot(minus(p,a),n)/l,q=add(p,n,-off/l),sides=[[a,b],[b,c],[c,a]].map(([d,e])=>dot(cross(minus(e,d),minus(q,d)),n));
    if(sides.every(x=>x>=0))return Math.abs(off);
  }
  return Math.min(...[[a,b],[b,c],[c,a]].map(([d,e])=>length(minus(p,onEdge(p,d,e)))));
}
/** A function: from a point to the nearest of these triangles, at most NEAR. */
function distance(list){
  const boxes=list.map(t=>{const p=t.corners.map(c=>c.p);return {p,low:[0,1,2].map(k=>Math.min(...p.map(q=>q[k]))-NEAR),high:[0,1,2].map(k=>Math.max(...p.map(q=>q[k]))+NEAR)};});
  return q=>{let best=NEAR;for(const {p,low,high} of boxes)if(q.every((x,k)=>x>=low[k]&&x<=high[k]))best=Math.min(best,toTriangle(q,p));return best;};
}
/** Edges of one object with a face on one side only. */
function rim(list){
  const found=new Map();
  for(const t of list)for(let k=0;k<3;k++){const a=t.corners[k].p,b=t.corners[(k+1)%3].p,id=[key(a),key(b)].sort().join("|");if(found.has(id))found.set(id,null);else found.set(id,[a,b]);}
  return [...found.values()].filter(Boolean);
}
/**
 * {opening: millimetres}: the widest gap between the rim of the bent skin, of the body as of the door, and what met it there
 * before. flat, bent: all triangles before and after.
 */
export function gapsAt(flat,bent,ids=OPENINGS){
  const out={},isSkin=t=>t.colour.material!=="Static-Elements"&&!/\.Inner$/.test(t.object);
  for(const id of ids){
    const box=[0,1,2].map(k=>{const all=flat.filter(t=>t.object===id).flatMap(t=>t.corners.map(c=>c.p[k]));return [Math.min(...all)-NEAR,Math.max(...all)+NEAR];});
    const beside=t=>box.every(([low,high],k)=>t.corners.some(c=>c.p[k]>=low)&&t.corners.some(c=>c.p[k]<=high)),[was,now]=[flat,bent].map(l=>l.filter(beside));
    const outline=rim(was.filter(t=>t.object===id&&isSkin(t)));let worst=0;
    for(const [object,lining] of [["Fuselage",t=>!t.object.startsWith(id)],[id,t=>t.object===id+".Inner"]]){
      const others=l=>distance(l.filter(t=>!isSkin(t)&&lining(t))),before=others(was),after=others(now),old=rim(was.filter(t=>t.object===object&&isSkin(t)));
      for(const [a,b] of rim(now.filter(t=>t.object===object&&isSkin(t)))){
        const n=Math.ceil(length(minus(b,a))/STEP);
        for(let i=0;i<=n;i++){
          const p=add(a,minus(b,a),i/n),nearest=l=>l.reduce((best,[c,d])=>{const q=onEdge(p,c,d),far=length(minus(p,q));return far<best.far?{q,far}:best;},{far:NEAR});
          const {q}=nearest(old);if(!q||nearest(outline).far>=NEAR/2||before(q)>MET)continue;
          worst=Math.max(worst,after(p));
        }
      }
    }
    out[id]=+(worst*1000).toFixed(1);
  }
  return out;
}
