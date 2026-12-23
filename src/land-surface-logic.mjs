// SPDX-License-Identifier: GPL-2.0-only
// Prepares a tile of ground for the graphics card: heights for the mesh, slopes for the light and what grows or stands
// there for the pattern. Pure rules; runs in the worker of src/land-store.mjs, so that the page never waits for it.
import {CELLS,ROW,CLASSES} from "./land-pack-logic.mjs";

/** Heights along one side of the finest mesh, and the meshes to choose from: quads across a tile. */
export const MESH=65;
export const GRIDS=Object.freeze([16,32,64]);
/** What stands there, one number for the two patterns: 1 trees, 0.5 neither, 0 buildings. */
const COVER=Uint8Array.from(CLASSES,name=>Math.round(255*({trees:1,shrubs:.8,wetland:.65,built:0}[name]??.5)));
/** Heights go to the graphics card as whole numbers of 1/16 m from 100 m below the sea: up to 3995 m, enough for Taiwan. */
export const STEP=1/16,LOWEST=-100;
/** Beyond half water it is water; below, the same number says how much of the sky a slope loses, up to 1 − SKY_LEAST. */
export const SHADE=.25,SKY_LEAST=.35;
/**
 * Up to this height, metres, the colour of the sea turns into that of a mountain river. Over many metres, because the
 * heights of a river go in steps of up to 1 m from cell to cell, and none of them may show as an edge in its colour.
 */
export const SEA_COLOUR=16;

/** Pictures of half the size from the mean of four pixels, down to one: [data, next, …]. Four bytes a pixel. */
function chain(data){
  const levels=[data];
  for(let size=CELLS;size>1;size>>=1){
    const from=levels.at(-1),half=size>>1,row=4*size,to=new Uint8Array(half*half*4);
    for(let r=0;r<half;r++)for(let c=0;c<half;c++)for(let i=0;i<4;i++){
      const k=2*r*row+8*c+i;to[4*(r*half+c)+i]=(from[k]+from[k+4]+from[k+row]+from[k+row+4]+2)>>2;
    }
    levels.push(to);
  }
  return levels;
}

/**
 * tile: as readPack() gives it. size: metres across it.
 *   mesh     Uint16Array MESH × MESH, height in steps of STEP above LOWEST
 *   errors   for each of GRIDS the largest distance between that mesh and the ground, metres
 *   surface  pictures 128…1 px, four bytes a pixel: slope of the ground, (east, south) of the vector that stands on it,
 *            COVER, and water or the lost part of the sky. One picture, because every further one costs the phone a look
 *            for every point of the screen
 */
export function prepareSurface({heights,kinds,water},size){
  const cell=size/CELLS,mesh=new Uint16Array(MESH*MESH),surface=new Uint8Array(CELLS*CELLS*4);
  const at=(c,r)=>heights[(r+1)*ROW+c+1]; // c and r from -1 to CELLS+1
  const every=CELLS/(MESH-1);
  for(let r=0;r<MESH;r++)for(let c=0;c<MESH;c++)mesh[r*MESH+c]=Math.round((at(c*every,r*every)-LOWEST)/STEP);
  const errors=GRIDS.map(n=>{
    const step=CELLS/n;let worst=0;
    for(let r=0;r<=CELLS;r++)for(let c=0;c<=CELLS;c++){
      const i=Math.min(n-1,Math.floor(c/step)),j=Math.min(n-1,Math.floor(r/step)),u=c/step-i,v=r/step-j;
      if(!u&&!v)continue;
      const a=at(i*step,j*step),b=at((i+1)*step,j*step),d=at(i*step,(j+1)*step),e=at((i+1)*step,(j+1)*step);
      // The two triangles of a quad meet along the line from its north-west to its south-east corner, as in land.mjs.
      const flat=u>v?a+(b-a)*u+(e-b)*v:a+(d-a)*v+(e-d)*u;
      worst=Math.max(worst,Math.abs(flat-at(c,r)));
    }
    return worst;
  });
  for(let r=0;r<CELLS;r++)for(let c=0;c<CELLS;c++){
    const k=r*CELLS+c,a=at(c,r),b=at(c+1,r),d=at(c,r+1),e=at(c+1,r+1);
    const east=(a+d-b-e)/(2*cell),south=(a+b-d-e)/(2*cell),long=1/Math.hypot(east,south,1);
    surface[4*k]=Math.round(127.5+127.5*east*long);surface[4*k+1]=Math.round(127.5+127.5*south*long);surface[4*k+2]=COVER[kinds[k]];
    // A valley sees less of the sky than a ridge: compare with the surroundings one cell farther out.
    const around=(at(c-1,r-1)+at(c+2,r-1)+at(c-1,r+2)+at(c+2,r+2)+at(c,r-1)+at(c+1,r+2)+at(c-1,r+1)+at(c+2,r))/8,hollow=(around-(a+b+d+e)/4)/cell;
    const sky=Math.max(SKY_LEAST,Math.min(1,(.5+.5*long)*(1-1.6*Math.max(-.08,hollow))));
    surface[4*k+3]=Math.max(water[k],Math.round(255*SHADE*(1-sky)/(1-SKY_LEAST)));
  }
  return {mesh,errors,surface:chain(surface)};
}
