// SPDX-License-Identifier: GPL-2.0-only
// Soft shadows of the wheels. They are baked on a parked aircraft, but a wheel turns, and the shadow of the ground would
// go round with it. So every ring of a wheel gets the average of its light, and the swelling of the tyre, which stands
// still on the same axle, takes that of the ring it covers: the two meet without an edge.
import {coverage,pointOn} from "./atlas.mjs";
import {wheelsOf} from "./tyres.mjs";

const WHEEL=/^(MLG|NLG)Wheels[LR]?$/,RING=.01,ALONG=.03; // metres

/** open: the baked light of every sheet at half its size, changed in place; charts and triangles as for bakeOcclusion(). */
export function evenOut({open,charts,size,triangles}){
  const wheels=new Map(),swellings=[];
  open.forEach((_,sheet)=>{
    const {owner,b,c}=coverage(charts,sheet,size,triangles,2);
    owner.forEach((id,k)=>{
      const t=id&&triangles[id-1],wheel=t&&WHEEL.test(t.object);if(!wheel&&!(t&&wheelsOf(t.object)))return;
      const at={sheet,k,object:t.object,p:pointOn(t,[1-b[k]-c[k],b[k],c[k]]).p};
      if(!wheel)swellings.push(at);else{if(!wheels.has(t.object))wheels.set(t.object,[]);wheels.get(t.object).push(at);}
    });
  });
  const rings=new Map();
  for(const [object,list] of wheels){
    const middle=[0,1].map(k=>{const [low,high]=list.reduce(([a,z],{p})=>[Math.min(a,p[k]),Math.max(z,p[k])],[1e9,-1e9]);return (low+high)/2;}),table=new Map();
    const place=p=>[Math.round(Math.hypot(p[0]-middle[0],p[1]-middle[1])/RING),Math.round(p[2]/ALONG)];
    for(const at of list){const key=place(at.p).join();at.key=key;const sum=table.get(key)??[0,0];sum[0]+=open[at.sheet][at.k];sum[1]++;table.set(key,sum);}
    // With the rings beside it: the outermost one may have a single texel.
    const light=new Map([...table.keys()].map(key=>{const [r,z]=key.split(",").map(Number),near=[-1,0,1].map(d=>table.get(r+d+","+z)??[0,0]),total=k=>near.reduce((s,e)=>s+e[k],0);return [key,Math.max(1,Math.round(total(0)/total(1)))];}));
    for(const {sheet,k,key} of list)open[sheet][k]=light.get(key);
    rings.set(object,{place,light:[...light].map(([key,value])=>[...key.split(",").map(Number),value]),known:new Map()});
  }
  for(const {sheet,k,object,p} of swellings){
    const ring=rings.get(wheelsOf(object));if(!ring)throw new Error("No wheels behind "+object);
    const [r,z]=ring.place(p),key=r+","+z;
    if(!ring.known.has(key))ring.known.set(key,ring.light.reduce((best,[a,b,value])=>{const d=((a-r)*RING)**2+((b-z)*ALONG)**2;return d<best[0]?[d,value]:best;},[Infinity,0])[1]);
    open[sheet][k]=ring.known.get(key);
  }
}
