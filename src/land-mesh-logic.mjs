// SPDX-License-Identifier: GPL-2.0-only
// The meshes of the real ground and of the sea, and how much of them each picture quality may show. Pure rules; land.mjs
// draws them.
import {SPLIT,FAR,tileKey,tileSquare} from "./land-tiles-logic.mjs";
import {GRIDS} from "./land-surface-logic.mjs";
import {horizon} from "./region-logic.mjs";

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
/** The one mesh of the ground: a patch with as many quads as the coarsest grid. Finer grids are 2 × 2 or 4 × 4 of them, with the same points. */
export const PATCH=GRIDS[0],PATCH_TRIANGLES=2*PATCH*PATCH+8*PATCH;
/** Most patches in one picture: what the largest budget allows, or every tile twice as a single one. */
export const PATCHES=Math.max(Math.floor(LAND_TIERS.high.triangles/PATCH_TRIANGLES),2*LAYERS);
const MESH_ERROR=.0011; // radians by which a mesh may miss the ground: about a pixel of a phone
/**
 * Which of the across × across patches of a tile can be seen, those near the eye first. e, s: the middle of the tile from
 * the eye, metres to the east and south. see(e, s, part): whether a square there, `part` of the tile's width, can be seen.
 */
export function patchesInView(across,size,e,s,see){
  const seen=[];
  if(across===1)return [0]; // the tile itself is in sight, or nobody would ask
  for(let k=0;k<across*across;k++){
    let c=k%across,r=Math.floor(k/across);if(e<0)c=across-1-c;if(s<0)r=across-1-r;
    if(see(e+((c+.5)/across-.5)*size,s+((r+.5)/across-.5)*size,1/across))seen.push(r*across+c);
  }
  return seen;
}
/**
 * Gives every tile in sight the coarsest grid that will do, all of them coarser until they fit into `most` triangles.
 * Whole tiles count, not only the patches in sight: leaving out patches saves triangles and changes no picture.
 * tiles: {t: {errors, size}, distance, patches: per grid}; sets `grid`. Returns the triangles that are drawn.
 */
export function chooseGrids(tiles,most){
  const drawn=()=>tiles.reduce((sum,q)=>sum+q.patches[q.grid].length*PATCH_TRIANGLES,0);
  for(let round=0,allowed=MESH_ERROR;;round++,allowed*=1.35){
    let whole=0;
    for(const q of tiles){
      const grid=GRIDS.findIndex((_,i)=>q.t.errors[i]<=allowed*Math.max(q.distance,q.t.size*.05));q.grid=grid<0?GRIDS.length-1:grid;
      whole+=2*GRIDS[q.grid]**2+8*GRIDS[q.grid];
    }
    const total=drawn();if(whole<=most&&total<=most||round>=23)return total;
  }
}
/** Region squares without a mesh of their own, where only the sea can be seen: those at sea, and all around the region. */
export function seaSquares(catalogue){
  const out=[...catalogue.sea],around=new Set();
  for(const key of catalogue.roots){
    const [,c,r]=key.split("/").map(Number);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const next=tileKey(0,c+i,r+j);if(!catalogue.state(next))around.add(next);}
  }
  return [...out,...around].map(key=>tileSquare(catalogue.grid,key));
}
/**
 * Whether the sea mesh can show at all. It lies 3 m and more below the sea of the tiles, so it is only seen past the last
 * tile; and when that is farther away than the horizon, the earth's curve hides it behind the edge of the tile.
 * eye: {x,y,height} in region metres. squares: from seaSquares().
 */
export function seaInSight(squares,{x,y,height}){
  const reach=horizon(Math.max(0,height)+SEA_BELOW+1);
  if(reach>=FAR)return true;
  return squares.some(({west,north,size})=>Math.hypot(Math.max(west-x,0,x-west-size),Math.max(north-size-y,0,y-north))<=reach);
}
/** Metres by which the sea mesh lies below the sea of the tiles, at the eye; the shader has the same number. */
export const SEA_BELOW=3;
/** Rings around the eye out to the horizon. */
export function seaMesh(){
  const at=[0,0,0],index=[];
  for(let i=0;i<=FAR_RINGS;i++){const r=60*(135000/60)**(i/FAR_RINGS);for(let k=0;k<SECTORS;k++){const a=k/SECTORS*2*Math.PI;at.push(Math.cos(a)*r,0,Math.sin(a)*r);}}
  const id=(i,k)=>1+i*SECTORS+k%SECTORS;
  for(let k=0;k<SECTORS;k++){index.push(0,id(0,k+1),id(0,k));for(let i=0;i<FAR_RINGS;i++)index.push(id(i,k),id(i,k+1),id(i+1,k+1),id(i,k),id(i+1,k+1),id(i+1,k));}
  return {at,index};
}
