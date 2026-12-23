// SPDX-License-Identifier: GPL-2.0-only
// Is a box in the picture? Plain arithmetic, no GL.
/** Planes of the view as [x, y, z, d], pointing inwards; the far one is left out. */
export function planesOf(m){const r=i=>[m[i],m[i+4],m[i+8],m[i+12]],w=r(3),o=[];for(const [i,s] of [[0,1],[0,-1],[1,1],[1,-1],[2,1]]){const p=r(i),q=w.map((v,k)=>v+s*p[k]),l=Math.hypot(q[0],q[1],q[2]);o.push(q.map(v=>v/l));}return o;}
export function boxSeen(planes,x0,y0,z0,x1,y1,z1){for(const [a,b,c,d] of planes)if((a>0?x1:x0)*a+(b>0?y1:y0)*b+(c>0?z1:z0)*c+d<0)return false;return true;}
/** How far the eye is from a box on the ground plan. */
export const boxFar=(x0,z0,x1,z1,e)=>Math.hypot(Math.max(x0-e[0],0,e[0]-x1),Math.max(z0-e[2],0,e[2]-z1));
/**
 * Splits the tiles of 1,024 m of a list of records into small squares, without changing the order of the tiles. at(i) -> [x, z, top] of record i.
 * Returns {order: old index of every new place, tiles: [[{x0,z0,x1,z1,y1,from,count}]]}.
 */
export function smallTiles(groups,count,at,cells=4,TILE=1024){
  const order=new Uint32Array(count),out=[];
  for(const list of groups){const small=[];out.push(small);
    for(const t of list){const b=Array.from({length:cells*cells},()=>[]),s=TILE/cells;
      for(let i=t.from;i<t.from+t.count;i++){const [x,z]=at(i),c=v=>Math.min(cells-1,Math.max(0,Math.floor(v/s)));b[c(z-t.z)*cells+c(x-t.x)].push(i);}
      let from=t.from;for(const k of b){if(!k.length)continue;const o={x0:1e9,z0:1e9,x1:-1e9,z1:-1e9,y1:-1e9,from,count:k.length};
        for(const i of k){const [x,z,y,r]=at(i);o.x0=Math.min(o.x0,x-r);o.x1=Math.max(o.x1,x+r);o.z0=Math.min(o.z0,z-r);o.z1=Math.max(o.z1,z+r);o.y1=Math.max(o.y1,y);order[from++]=i;}small.push(o);}}}
  return {order,tiles:out};
}
