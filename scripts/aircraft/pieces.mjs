// SPDX-License-Identifier: GPL-2.0-only
// The connected pieces an upstream object consists of, and small ones among them that this project draws in its own way:
// static dischargers with a tenth of the triangles, and lightning strips on the radome as paint.
import {add,length,minus,paintOf,rod,unit,dot} from "./shapes.mjs";

const key=p=>p.map(x=>Math.round(x*5000)).join();
/** Lists of triangles that share corners, each with its box: [{list, low, high}]. */
export function piecesOf(triangles){
  const parent=triangles.map((_,i)=>i),find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i;},seen=new Map(),out=new Map();
  triangles.forEach((t,i)=>{for(const c of t.corners){const k=key(c.p);if(seen.has(k))parent[find(i)]=find(seen.get(k));else seen.set(k,i);}});
  triangles.forEach((t,i)=>{
    const k=find(i);if(!out.has(k))out.set(k,{list:[],low:[1e9,1e9,1e9],high:[-1e9,-1e9,-1e9]});const g=out.get(k);g.list.push(t);
    for(const {p} of t.corners)for(let a=0;a<3;a++){g.low[a]=Math.min(g.low[a],p[a]);g.high[a]=Math.max(g.high[a],p[a]);}});
  return [...out.values()];
}
const touch=(a,b,gap)=>a.low.every((x,k)=>x<=b.high[k]+gap&&a.high[k]>=b.low[k]-gap);

// ---------------------------------------------------------------- static dischargers

const WICK=paintOf([30,30,32],[.6,0],"discharger"),CARRIER=/^(Sharklet|Aileron[LR]|Fairing[LR]\d|Elevator[LR]|Rudder|Hstabs|Fuselage)$/;
const SMALL=.21,TOUCH=.004;
/** Upstream spends some 230 triangles on each of them, a few millimetres thick. Same places and lengths here, on a tenth of that. */
export function wicks(triangles){
  const gone=new Set(),made=[],byObject=new Map();
  for(const t of triangles)if(CARRIER.test(t.object)&&!/^glass/.test(t.colour.material)){if(!byObject.has(t.object))byObject.set(t.object,[]);byObject.get(t.object).push(t);}
  for(const [object,list] of byObject){
    // On the body only the one at the tip of the fin; everything small elsewhere is an aerial or a drain.
    const small=piecesOf(list).filter(g=>length(minus(g.high,g.low))<SMALL&&(object!=="Fuselage"||g.low[1]>7.7)),left=new Set(small);
    for(const first of small){
      if(!left.delete(first))continue;
      const group=[first];for(let i=0;i<group.length;i++)for(const g of left)if(touch(group[i],g,TOUCH)){left.delete(g);group.push(g);}
      const points=group.flatMap(g=>g.list.flatMap(t=>t.corners.map(c=>c.p))),count=group.reduce((s,g)=>s+g.list.length,0);
      const far=p=>points.reduce((a,b)=>length(minus(b,p))>length(minus(a,p))?b:a),a=far(points[0]),b=far(a),way=unit(minus(b,a)),l=length(minus(b,a));
      if(count<60||l<.1||l>.6)continue;
      const end=share=>{const q=points.filter(p=>{const k=dot(minus(p,a),way)/l;return share?k>.96:k<.04;});return q.reduce((s,p)=>add(s,p,1/q.length),[0,0,0]);};
      let from=end(0),to=end(1);if(to[0]<from[0])[from,to]=[to,from]; // they point aft
      for(const g of group)for(const t of g.list)gone.add(t);
      made.push(...rod(object,WICK,from,to,[[0,.0065],[.5,.0055],[.53,.0025],[1,.0016]],6));
    }
  }
  return {triangles:triangles.filter(t=>!gone.has(t)),made};
}

// ---------------------------------------------------------------- lightning strips

/** Thin strips that stand on the radome upstream: taken off, and returned as lines for the painter, see seams.mjs. */
export function strips(triangles,front){
  const gone=new Set(),lines=[];
  for(const {list,low,high} of piecesOf(triangles.filter(t=>t.object==="Fuselage"&&t.corners.some(c=>c.p[0]<front)))){
    if(list.length>40||high[0]>front+.05||high[0]-low[0]<.4)continue;
    for(const t of list)gone.add(t);
    const points=list.flatMap(t=>t.corners.map(c=>c.p)),steps=6,line=[];
    for(let i=0;i<=steps;i++){
      const x=low[0]+(high[0]-low[0])*i/steps,near=points.filter(p=>Math.abs(p[0]-x)<(high[0]-low[0])/steps*.75);
      if(near.length)line.push(near.reduce((s,p)=>add(s,p,1/near.length),[0,0,0]));
    }
    lines.push(...line.slice(1).map((p,i)=>[line[i],p]));
  }
  return {triangles:triangles.filter(t=>!gone.has(t)),lines};
}
