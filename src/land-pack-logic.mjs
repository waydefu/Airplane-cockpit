// SPDX-License-Identifier: GPL-2.0-only
// Reads the files with pieces of ground that scripts/build-land.mjs writes, and refuses broken ones. No network here.
//
// A file holds several tiles (src/land-tiles-logic.mjs):
//   "LAND", version, number of tiles, then the lengths of the three parts that follow
//   list     JSON: {region, tiles: [[key, lowest metre, highest metre], …]}
//   ground   the heights, classes and water of every tile, packed by src/land-code-logic.mjs
//   picture  one KTX2 file (ETC1S) with a layer for every tile, in the same order
// Row 0 of everything is the north edge, column 0 the west edge.
import {Reader,createModel,codeHeights,codeKinds,codeWater} from "./land-code-logic.mjs";

export const VERSION=1,HEAD=24;
/** Cells across a tile. Heights lie at the corners of the cells, with one more row on every side for the slope. */
export const CELLS=128,ROW=CELLS+3;
/** Pixels of colour across a tile. */
export const PIXELS=256;
export const MAX_TILES=64;
export const CLASSES=Object.freeze(["sea","river","trees","shrubs","grass","crops","built","bare","wetland"]);

/** Metres of the smallest step of height on every level; the steps grow with the height. */
const STEPS=[4,2,2,1,.5],GROWTH=1/2048;
export const heightOf=(code,level)=>STEPS[level]*(code+Math.sign(code)*code*code*GROWTH);
/** Only the sea is 0: the lowest land is one step high. */
export function heightCode(metres,level){
  const h=Math.abs(metres)/STEPS[level];
  return Math.sign(metres)*Math.max(1,Math.round((Math.sqrt(1+4*GROWTH*h)-1)/(2*GROWTH)))||0;
}

const broken=()=>new Error("地形檔案損壞");

/** The inside of a file, without unpacking it: {region, tiles, ground, picture}, the last two as parts of `bytes`. */
export function openPack(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length<HEAD||v.getUint32(0)!==0x4c414e44||v.getUint32(4,true)!==VERSION)throw broken();
  const count=v.getUint32(8,true),sizes=[12,16,20].map(o=>v.getUint32(o,true));
  if(!count||count>MAX_TILES||HEAD+sizes[0]+sizes[1]+sizes[2]!==bytes.length)throw broken();
  let list;try{list=JSON.parse(new TextDecoder().decode(bytes.subarray(HEAD,HEAD+sizes[0])));}catch{throw broken();}
  if(list?.tiles?.length!==count||!list.tiles.every(t=>/^[0-4]\/-?\d+\/-?\d+$/.test(t?.[0])&&t[1]<=t[2]))throw broken();
  const from=HEAD+sizes[0];
  return {region:list.region,tiles:list.tiles,ground:bytes.subarray(from,from+sizes[1]),picture:bytes.subarray(from+sizes[1])};
}
/**
 * All tiles of a file:
 *   key, low, high   name, lowest and highest metre
 *   heights          Float32Array ROW × ROW, metres above the sea; the first row and column lie one cell outside
 *   kinds            Uint8Array CELLS × CELLS, numbers of CLASSES
 *   water            Uint8Array CELLS × CELLS, share of water 0–255, to be smoothed: the coast is where it is one half
 *   layer            number of the layer in `picture`
 */
export function readPack(bytes){
  const {region,tiles,ground,picture}=openPack(bytes),coder=new Reader(ground),model=createModel();
  const result=tiles.map(([key,low,high],layer)=>{
    const level=Number(key.split("/")[0]),codes=new Int32Array(ROW*ROW),kinds=new Uint8Array(CELLS*CELLS),water=new Uint8Array(CELLS*CELLS);
    codeHeights(coder,model,codes,ROW);codeKinds(coder,model,kinds,CELLS);codeWater(coder,model,water,kinds,CELLS);
    if(coder.past>4)throw broken();
    for(let k=0;k<water.length;k++)water[k]*=17;
    const heights=toHeights(codes,level);
    for(const h of heights)if(!(h>=low&&h<=high))throw broken();
    return {key,low,high,layer,heights,kinds,water};
  });
  return {region,picture,tiles:result};
}
/**
 * Metres from stored steps. The steps would show as terraces under a low sun, so every height moves towards the mean of
 * its neighbours, by at most half a step. Neighbouring tiles know the same surroundings and stay equal along the edge.
 */
export function toHeights(codes,level){
  const out=new Float32Array(codes.length);
  for(let k=0;k<codes.length;k++)out[k]=heightOf(codes[k],level);
  const plain=out.slice();
  for(let r=1;r<ROW-1;r++)for(let c=1;c<ROW-1;c++){
    const k=r*ROW+c;if(!codes[k])continue; // the sea stays at 0
    let sum=0;for(let j=-ROW;j<=ROW;j+=ROW)sum+=plain[k+j-1]+plain[k+j]+plain[k+j+1];
    const half=(heightOf(codes[k]+1,level)-plain[k])/2;out[k]=plain[k]+Math.max(-half,Math.min(half,sum/9-plain[k]));
  }
  return out;
}
