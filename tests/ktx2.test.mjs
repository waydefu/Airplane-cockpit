// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {zstdDecompressSync} from "node:zlib";
import {readLevels,smallCut,cutLevels,glbLayout,unpackGlb,SMALL_LEVEL,KTX2_HEAD} from "../src/ktx2-logic.mjs";
const read=name=>new Uint8Array(fs.readFileSync(new URL("../public/assets/"+name,import.meta.url)));
const u32=(b,o)=>new DataView(b.buffer,b.byteOffset).getUint32(o,true),u64=(b,o)=>Number(new DataView(b.buffer,b.byteOffset).getBigUint64(o,true));

test("a cut picture keeps the small mipmaps unchanged and needs only the beginning of the file",()=>{
  const whole=read("rcss/ground-light.ktx2"),levels=readLevels(whole.subarray(0,KTX2_HEAD),whole.length),{drop,end}=smallCut(levels);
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
test("the small cockpit model has the whole geometry, small pictures and a third of the bytes",async()=>{
  const whole=read("a320/cockpit.opt.glb"),layout=glbLayout(whole),part=({from,length})=>whole.subarray(from,from+length);
  const pictures=layout.images.map(image=>{const file=part(image),{drop,end}=smallCut(readLevels(file,file.length));return cutLevels(file,drop,end);});
  const download=layout.geometryEnd+pictures.reduce((n,p)=>n+p.length,0);assert.ok(download<3.5e6,download+" bytes");
  const full=await unpackGlb(whole),large=glbLayout(full),glb=await unpackGlb(whole,pictures),small=glbLayout(glb);
  assert.equal(u32(glb,8),glb.length);assert.equal(small.packed,undefined,"an ordinary file");
  assert.deepEqual(glb.subarray(small.bin,small.geometryEnd),full.subarray(large.bin,large.geometryEnd));
  small.images.forEach((image,i)=>assert.deepEqual(glb.subarray(image.from,image.from+image.length),pictures[i]));
  large.images.forEach((image,i)=>assert.deepEqual(full.subarray(image.from,image.from+image.length),part(layout.images[i])));
  assert.equal(small.bin%4,0);assert.ok(small.images.every(i=>(i.from-small.bin)%8===0));
  const rest=j=>({...j,images:0,buffers:0,bufferViews:j.bufferViews.slice(0,-layout.images.length)});
  assert.deepEqual(rest(small.json),rest(large.json),"nothing else differs");
  assert.equal(await unpackGlb(glb),glb,"an ordinary file stays as it is");
});
