// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {repeatBlocks} from "../scripts/repeat-blocks.mjs";

/** A picture of 4x4 blocks, each with its own number as encoded block. colour(block, texel) -> brightness. */
function picture(across,down,colour,channels=3){
  const width=across*4,height=down*4,count=across*down,blocks=new Uint8Array(count*16),shown=new Uint8Array(width*height*4),wanted=new Uint8Array(width*height*channels);
  for(let b=0;b<count;b++){
    new DataView(blocks.buffer).setUint32(b*16,b,true);
    for(let t=0;t<16;t++){const p=((b/across|0)*4+(t>>2))*width+b%across*4+(t&3),v=colour(b,t);for(let c=0;c<4;c++)shown[p*4+c]=v;for(let c=0;c<channels;c++)wanted[p*channels+c]=v;}
  }
  return {blocks,shown,wanted,channels,width,height};
}
const numbers=out=>Array.from({length:out.length/16},(_,b)=>out.readUInt32LE(b*16));

test("blocks that look the same are repeated, others stay",()=>{
  const tile=[10,200,90,40],same=numbers(repeatBlocks(picture(8,8,(b,t)=>tile[b%4]+(t&3)*3)));
  assert.equal(new Set(same).size,4,"four different tiles are enough");same.forEach((from,b)=>assert.equal(from%4,b%4));
  const random=(b,t)=>{const x=Math.sin((b*16+t+1)*12.9898)*43758.5453;return (x-Math.floor(x))*255|0;};
  const own=numbers(repeatBlocks(picture(8,8,random)));
  assert.deepEqual(own,own.map((_,b)=>b),"nothing alike, nothing changed");
});
test("a line of print on even paint is not lost",()=>{
  const print=(b,t)=>b%7===3&&t>>2===1?230:60+(b&1);
  const out=numbers(repeatBlocks(picture(14,6,print,4)));out.forEach((from,b)=>assert.equal(from%7===3,b%7===3,"block "+b));
});
test("empty space costs nothing, and what is drawn next to it stays",()=>{
  const random=(b,t)=>{const x=Math.sin((b*16+t+1)*12.9898)*43758.5453;return (x-Math.floor(x))*255|0;};
  const p=picture(8,8,random),care=new Uint8Array(p.width*p.height),block=(x,y)=>(y>>2)*8+(x>>2);
  for(let y=0;y<p.height;y++)for(let x=0;x<p.width;x++)care[y*p.width+x]=block(x,y)%2===0||block(x,y)===9&&x%4===0?1:0; // block 9 in one column only
  const out=numbers(repeatBlocks({...p,care}));
  out.forEach((from,b)=>{if(b%2===0||b===9)assert.equal(from,b,"drawn block "+b);else assert.notEqual(from,b,"empty block "+b);});
});
