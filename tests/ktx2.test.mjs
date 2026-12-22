// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {zstdDecompressSync} from "node:zlib";
import {readLevels,smallCut,cutLevels,glbLayout,composeGlb,SMALL_LEVEL,KTX2_HEAD} from "../src/ktx2-logic.mjs";
const read=name=>new Uint8Array(fs.readFileSync(new URL("../public/assets/"+name,import.meta.url)));
const u32=(b,o)=>new DataView(b.buffer,b.byteOffset).getUint32(o,true),u64=(b,o)=>Number(new DataView(b.buffer,b.byteOffset).getBigUint64(o,true));

test("a cut picture keeps the small mipmaps unchanged and needs only the beginning of the file",()=>{
  const whole=read("rcss/clouds-fair.ktx2"),levels=readLevels(whole.subarray(0,KTX2_HEAD),whole.length),{drop,end}=smallCut(levels);
  assert.equal(drop,2);assert.ok(end<SMALL_LEVEL&&levels[drop].size<=SMALL_LEVEL&&levels[drop-1].size>SMALL_LEVEL);
  const cut=cutLevels(whole.slice(0,end),drop,end),now=readLevels(cut,cut.length);
  assert.deepEqual(now,levels.slice(drop));assert.equal(cut.length,end);
  assert.deepEqual([u32(cut,20),u32(cut,24)],[u32(whole,20)>>drop,u32(whole,24)>>drop]);
  if(zstdDecompressSync)now.forEach((l,i)=>assert.equal(zstdDecompressSync(cut.subarray(l.offset,l.offset+l.size)).length,u64(cut,80+24*i+16)));
});
test("the shared code book of Basis pictures loses exactly the entries of the mipmaps left out",()=>{
  const whole=read("rcss/ground-color.ktx2"),{drop,end}=smallCut(readLevels(whole,whole.length)),cut=cutLevels(whole,drop,end);
  assert.equal(u32(whole,44),1);assert.ok(drop>0);
  const at=u64(whole,64),n=u64(whole,72),levels=u32(whole,40);
  assert.equal(u64(cut,72),n-20*drop);assert.equal(u32(cut,40),levels-drop);
  assert.deepEqual(cut.subarray(at+20,at+n-20*drop),whole.subarray(at+20+20*drop,at+n));
});
test("nonsense is refused",()=>{
  const whole=read("rcss/mirror.ktx2");
  assert.throws(()=>readLevels(new TextEncoder().encode("<!doctype html>".repeat(40)),1000),/KTX2/);
  assert.throws(()=>readLevels(whole.subarray(0,60),whole.length));assert.throws(()=>readLevels(whole,1000),/檔頭/);
  assert.throws(()=>glbLayout(whole),/GLB/);
});
test("the small cockpit model has the audited geometry, small pictures and less than half of the bytes",()=>{
  const whole=read("a320/cockpit.opt.glb"),layout=glbLayout(whole),pictures=layout.images.map(({from,length})=>{
    const file=whole.subarray(from,from+length),{drop,end}=smallCut(readLevels(file,length));return cutLevels(file,drop,end);});
  const glb=composeGlb(whole,layout,pictures),small=glbLayout(glb);
  assert.ok(glb.length<whole.length*.4);assert.equal(u32(glb,8),glb.length);
  assert.deepEqual(glb.subarray(small.bin,small.bin+layout.geometryEnd-layout.bin),whole.subarray(layout.bin,layout.geometryEnd));
  small.images.forEach((image,i)=>assert.deepEqual(glb.subarray(image.from,image.from+image.length),pictures[i]));
  assert.equal(small.bin%4,0);assert.ok(small.images.every(i=>(i.from-small.bin)%8===0));
  const rest=j=>({...j,images:0,buffers:0,bufferViews:j.bufferViews.slice(0,-layout.images.length)});
  assert.deepEqual(rest(small.json),rest(layout.json),"nothing else differs");
});
