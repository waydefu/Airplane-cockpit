// SPDX-License-Identifier: GPL-2.0-only
// A cut leaves new corners in the middle of edges of triangles that were not cut. The two sides then differ a little once
// they are rounded, and light shows through in single points. This gives the neighbours the same corners.
import {minus,unit} from "./shapes.mjs";

const ON=2e-5,END=2e-4; // metres that a corner may lie off an edge, and that it is at least away from its ends
const key=p=>p.map(x=>Math.round(x*1e5)).join();

/** `triangles` after a cut and `before` it: returns them with every new corner on an edge made a corner of that triangle too. */
export function mend(triangles,before){
  const known=new Set(before.flatMap(t=>t.corners.map(c=>key(c.p)))),fresh=new Map();
  for(const t of triangles)for(const {p} of t.corners)if(!known.has(key(p)))fresh.set(key(p),p);
  const points=[...fresh.values()].sort((a,b)=>a[0]-b[0]);if(!points.length)return triangles;
  const from=x=>{let a=0,b=points.length;while(a<b){const m=(a+b)>>1;if(points[m][0]<x)a=m+1;else b=m;}return a;};
  const outside=(p,a,b,k)=>p[k]<Math.min(a[k],b[k])-ON||p[k]>Math.max(a[k],b[k])+ON;
  /** The new corner on the edge a-b nearest to a: its share of the way and place, or null. */
  function onEdge(a,b){
    const [dx,dy,dz]=minus(b,a),l=Math.hypot(dx,dy,dz),high=Math.max(a[0],b[0])+ON;let best=null;
    for(let i=from(Math.min(a[0],b[0])-ON);i<points.length&&points[i][0]<=high;i++){
      const p=points[i];if(outside(p,a,b,1)||outside(p,a,b,2))continue;
      const x=p[0]-a[0],y=p[1]-a[1],z=p[2]-a[2],way=(x*dx+y*dy+z*dz)/l;
      if(way<END||way>l-END||best&&way>=best.t*l)continue;
      if(Math.hypot(x-dx*way/l,y-dy*way/l,z-dz*way/l)<ON)best={t:way/l,p};
    }
    return best;
  }
  const out=[],todo=[...triangles].reverse();
  while(todo.length){
    const t=todo.pop();let hit=null,k=0;
    for(;k<3&&!hit;k++)hit=onEdge(t.corners[k].p,t.corners[(k+1)%3].p);
    if(!hit){out.push(t);continue;}
    const [a,b,c]=[k-1,k,k+1].map(i=>t.corners[i%3]),blend=n=>a[n].map((x,i)=>x+(b[n][i]-x)*hit.t),m={p:hit.p,n:unit(blend("n")),uv:blend("uv")};
    todo.push({...t,corners:[m,b,c]},{...t,corners:[a,m,c]});
  }
  return out;
}
