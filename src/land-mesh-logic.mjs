// SPDX-License-Identifier: GPL-2.0-only
// The meshes of the real ground and of the sea, and how much of them each picture quality may show. Pure rules; land.mjs
// draws them.
import {SPLIT} from "./land-tiles-logic.mjs";

/** split: see SPLIT. triangles: in the picture. Estimates until a phone has been measured. */
export const LAND_TIERS=Object.freeze({
  low:Object.freeze({split:SPLIT.saving,triangles:50000}),
  medium:Object.freeze({split:SPLIT.normal,triangles:75000}),
  high:Object.freeze({split:SPLIT.normal,triangles:150000})
});
/** Tiles in the memory of the graphics card, about 0.14 MB each. The same for all, so that another picture quality never empties it. */
export const LAYERS=160;
/** Seconds that a change between coarse and fine ground takes. */
export const FADE_S=.5;
const FAR_RINGS=30,SECTORS=72;

/** Quads across the unit square with a skirt all around; position.y is 1 at its lower edge. */
export function tileMesh(n){
  const at=[],index=[],id=(c,r)=>r*(n+1)+c;
  for(let r=0;r<=n;r++)for(let c=0;c<=n;c++)at.push(c/n,0,r/n);
  // The world is seen from above: east × south points down, so the corners go round the other way.
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)index.push(id(c,r),id(c+1,r+1),id(c+1,r),id(c,r),id(c,r+1),id(c+1,r+1));
  const rim=[];for(let i=0;i<n;i++)rim.push([i,0]);for(let i=0;i<n;i++)rim.push([n,i]);for(let i=n;i>0;i--)rim.push([i,n]);for(let i=n;i>0;i--)rim.push([0,i]);
  const from=at.length/3;for(const [c,r] of rim)at.push(c/n,1,r/n);
  rim.forEach(([c,r],i)=>{const j=(i+1)%rim.length,[c1,r1]=rim[j];index.push(id(c,r),id(c1,r1),from+j,id(c,r),from+j,from+i);});
  return {at,index,triangles:index.length/3};
}
/** Rings around the eye out to the horizon. */
export function seaMesh(){
  const at=[0,0,0],index=[];
  for(let i=0;i<=FAR_RINGS;i++){const r=60*(135000/60)**(i/FAR_RINGS);for(let k=0;k<SECTORS;k++){const a=k/SECTORS*2*Math.PI;at.push(Math.cos(a)*r,0,Math.sin(a)*r);}}
  const id=(i,k)=>1+i*SECTORS+k%SECTORS;
  for(let k=0;k<SECTORS;k++){index.push(0,id(0,k+1),id(0,k));for(let i=0;i<FAR_RINGS;i++)index.push(id(i,k),id(i,k+1),id(i+1,k+1),id(i,k),id(i+1,k+1),id(i+1,k));}
  return {at,index};
}
