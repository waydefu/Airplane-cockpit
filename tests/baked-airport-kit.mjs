// SPDX-License-Identifier: GPL-2.0-only
// The baked airport of public/assets/rcss as solid points in the runway frame, and how close an aircraft comes to them.
import fs from "node:fs";
import {gunzipSync} from "node:zlib";
import {RAD,STAND} from "../src/environment-logic.mjs";
import {OUTLINE,pointOf} from "../src/aircraft-size-logic.mjs";

const FILE=new URL("../public/assets/rcss/airport.bin.gz",import.meta.url);
const TYPES={Float32Array,Uint16Array,Uint32Array};
const turn=(STAND.trueHeadingDeg-STAND.runwayBearing)*RAD,C=Math.cos(turn),S=Math.sin(turn);
export const SCENE_ORIGIN={u:STAND.runwayLength/2+STAND.along,v:STAND.right};
/** From the scene of environment.mjs to [u, v, metres above the apron]. */
export const fromScene=(x,y,z)=>[-C*x+S*z+SCENE_ORIGIN.u,-S*x-C*z+SCENE_ORIGIN.v,y-STAND.groundY];

/** Corners of all fixed triangles: buildings, equipment and parked aircraft. */
function readSolids(){
  const raw=gunzipSync(fs.readFileSync(FILE)),size=raw.readUInt32LE(4),{buffers}=JSON.parse(raw.subarray(8,8+size));
  const view=name=>{const b=buffers[name],T=TYPES[b.type],from=8+size+b.offset;return new T(raw.buffer.slice(raw.byteOffset+from,raw.byteOffset+from+b.length*T.BYTES_PER_ELEMENT));};
  return ["airport","plane"].flatMap(name=>{
    const p=view(name+".position"),index=view(name+".index"),out=[];
    for(let i=0;i<index.length;i+=3)out.push([0,1,2].map(k=>fromScene(...p.subarray(3*index[i+k],3*index[i+k]+3))));
    return out;
  });
}
const CELL=10,cellOf=(u,v)=>Math.floor(u/CELL)+","+Math.floor(v/CELL);
/** Points at most a metre apart on everything higher than `above`, sorted into cells, one for each square metre. */
export function solidPoints({above=.6,box=[-50,1700,-80,640]}={}){
  const cells=new Map(),seen=new Set();
  for(const [a,b,c] of readSolids()){
    if(Math.max(a[2],b[2],c[2])<=above)continue;
    const u=[a[0],b[0],c[0]],v=[a[1],b[1],c[1]];
    if(Math.max(...u)<box[0]||Math.min(...u)>box[1]||Math.max(...v)<box[2]||Math.min(...v)>box[3])continue;
    const n=Math.max(1,Math.ceil(Math.max(Math.hypot(a[0]-b[0],a[1]-b[1]),Math.hypot(a[0]-c[0],a[1]-c[1]),Math.hypot(b[0]-c[0],b[1]-c[1]))));
    for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++){
      const p=[0,1,2].map(k=>a[k]+(b[k]-a[k])*i/n+(c[k]-a[k])*j/n);if(p[2]<=above)continue;
      const key=Math.floor(p[0])+","+Math.floor(p[1]);if(seen.has(key))continue;seen.add(key);
      const cell=cellOf(p[0],p[1]);if(cells.has(cell))cells.get(cell).push(p);else cells.set(cell,[p]);
    }
  }
  return cells;
}
/** Metres from the outline of an aircraft to the nearest of these points, 0 when one lies inside; `most` when none is nearer. */
export function clearance(cells,pose,most=20){
  const line=OUTLINE.map(([ahead,right])=>pointOf(pose,ahead,right)),reach=25+most;let least=most;
  for(let u=pose.u-reach;u<=pose.u+reach+CELL;u+=CELL)for(let v=pose.v-reach;v<=pose.v+reach+CELL;v+=CELL)
    for(const p of cells.get(cellOf(u,v))||[]){
      let inside=false;
      line.forEach((a,i)=>{
        const b=line[(i+1)%line.length],du=b[0]-a[0],dv=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*du+(p[1]-a[1])*dv)/(du*du+dv*dv)));
        least=Math.min(least,Math.hypot(p[0]-a[0]-t*du,p[1]-a[1]-t*dv));
        if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<a[0]+du*(p[1]-a[1])/dv)inside=!inside;
      });
      if(inside)return 0;
    }
  return least;
}
