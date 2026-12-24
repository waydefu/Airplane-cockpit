// SPDX-License-Identifier: GPL-2.0-only
// Names of real companies in the upstream pictures of the parked aircraft, painted out by scripts/build-terrain.mjs.
// Our own aircraft does not show them: livery.mjs paints the sharklets anew and makes the same part of the engine cowl white.

/** Picture: areas in its pixels, left, top, right (not included), bottom (not included). The first pixel is the paint around the name. */
export const NAMES=Object.freeze({
  "engine-leap1a.png":[[312,174,472,223],[312,548,472,596],[312,1454,472,1503],[312,1828,472,1876]],   // badge of the engine maker, four times
  "SAS-fuselage.png":[[510,2754,614,2796],[3350,2754,3454,2796]]                                       // airline on the inner side of the sharklets
});
/** A grey pixel belongs to the metal edge beside the letters. */
const isEdge=(r,g,b)=>Math.max(r,g,b)-Math.min(r,g,b)<8&&Math.max(r,g,b)<=225;
/** Covers the names in a picture (8 bits, rows from the top) with the paint around them. */
export function paintOut(name,data,width,channels){
  for(const [left,top,right,bottom] of NAMES[name]){
    const at=(x,y)=>(y*width+x)*channels,paint=[0,1,2].map(c=>data[at(left,top)+c]);
    for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){const k=at(x,y);if(!isEdge(data[k],data[k+1],data[k+2]))for(let c=0;c<3;c++)data[k+c]=paint[c];}
  }
  return data;
}
