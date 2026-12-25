// SPDX-License-Identifier: GPL-2.0-only
// Coarse pictures first. A KTX2 file stores its smallest mipmap first, so its beginning, with a corrected header, is a
// valid smaller picture. The same trick turns the beginning of each picture inside cockpit.opt.glb into a small cockpit
// model. Nothing in the audited files changes; only the order in which their bytes are fetched. Tested in Node.
import {PACKED,gunzip,unpackGeometry} from "./model-pack-logic.mjs";
const MAGIC=[0xab,0x4b,0x54,0x58,0x20,0x32,0x30,0xbb,0x0d,0x0a,0x1a,0x0a];
const WIDTH=20,HEIGHT=24,LAYERS=32,FACES=36,LEVELS=40,SCHEME=44,SGD_OFFSET=64,SGD_LENGTH=72,INDEX=80,ENTRY=24;
const BASIS_LZ=1,SGD_HEADER=20,SGD_IMAGE=20;
export const KTX2_HEAD=INDEX+ENTRY*16; // enough for the level list of any picture up to 32768 pixels
/** Mipmaps larger than this wait until the cockpit is open and the airport is there. */
export const SMALL_LEVEL=150*1024;

const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const u64=(v,o)=>{const n=Number(v.getBigUint64(o,true));if(!Number.isSafeInteger(n))throw new Error("圖片檔頭無效");return n;};
/** Reads the header from the first KTX2_HEAD bytes; `length` is the size of the complete picture file. */
export function readLevels(bytes,length){
  if(bytes.length<INDEX||MAGIC.some((x,i)=>bytes[i]!==x))throw new Error("不是有效的 KTX2 圖片");
  const v=view(bytes),count=v.getUint32(LEVELS,true),levels=[];
  if(!count||count>16||bytes.length<INDEX+ENTRY*count)throw new Error("圖片檔頭無效");
  for(let i=0;i<count;i++){
    const offset=u64(v,INDEX+i*ENTRY),size=u64(v,INDEX+i*ENTRY+8);
    if(!size||offset<INDEX||offset+size>length||i&&offset+size>levels[i-1].offset)throw new Error("圖片檔頭無效"); // also: smallest first
    levels.push({offset,size});
  }
  return levels;
}
/** Number of large mipmaps to leave out for now, and where the bytes end that are needed without them. */
export function smallCut(levels,limit=SMALL_LEVEL){
  let drop=0;while(drop<levels.length-1&&levels[drop].size>limit)drop++;
  return {drop,end:levels[drop].offset+levels[drop].size};
}
/** `bytes` holds the file at least up to smallCut().end. Returns a new, complete KTX2 file without the first `drop` mipmaps. */
export function cutLevels(bytes,drop,end){
  const out=bytes.slice(0,end),v=view(out),count=v.getUint32(LEVELS,true);
  if(!drop)return out;
  v.setUint32(WIDTH,Math.max(1,v.getUint32(WIDTH,true)>>drop),true);
  v.setUint32(HEIGHT,Math.max(1,v.getUint32(HEIGHT,true)>>drop),true);
  v.setUint32(LEVELS,count-drop,true);
  // Offsets count from the start of the file, so the data stays where it is; only the list moves up.
  out.copyWithin(INDEX,INDEX+drop*ENTRY,INDEX+count*ENTRY);
  out.fill(0,INDEX+(count-drop)*ENTRY,INDEX+count*ENTRY);
  if(v.getUint32(SCHEME,true)===BASIS_LZ){ // its shared code book begins with one entry per mipmap, the largest first
    const at=u64(v,SGD_OFFSET),length=u64(v,SGD_LENGTH),gone=drop*SGD_IMAGE*Math.max(1,v.getUint32(LAYERS,true))*Math.max(1,v.getUint32(FACES,true));
    if(at+length>end||gone>length)throw new Error("圖片檔頭無效");
    out.copyWithin(at+SGD_HEADER,at+SGD_HEADER+gone,at+length);
    v.setBigUint64(SGD_LENGTH,BigInt(length-gone),true);
  }
  return out;
}
/** A complete picture file without the mipmaps whose longer side has more than `side` pixels. */
export function cutTo(bytes,side){
  const levels=readLevels(bytes,bytes.length),v=view(bytes),full=Math.max(v.getUint32(WIDTH,true),v.getUint32(HEIGHT,true));
  let drop=0;while(drop<levels.length-1&&full>>drop>side)drop++;
  return cutLevels(bytes,drop,levels[drop].offset+levels[drop].size);
}

// ---- the pictures inside a GLB
const GLB=0x46546c67,JSON_CHUNK=0x4e4f534a,BIN_CHUNK=0x004e4942;
/** Length of the JSON part, readable from the first 20 bytes. */
export function glbJsonEnd(bytes){
  const v=view(bytes);
  if(bytes.length<20||v.getUint32(0,true)!==GLB||v.getUint32(16,true)!==JSON_CHUNK)throw new Error("不是有效的 GLB 模型");
  return 20+v.getUint32(12,true);
}
/**
 * Where geometry and pictures lie in the file: {json, bin, geometryEnd, images:[{index,name,from,length,until}], packed}.
 * packed: {from, length} of the geometry in the files of scripts/glb.mjs, which model-pack-logic.mjs unpacks.
 * until: where the next picture begins; the few bytes of padding before it are not worth a request of their own.
 * null when the pictures are not KTX2 files at the end, or there are none and nothing is packed; then the model can only be used as a whole.
 */
export function glbLayout(bytes){
  const end=glbJsonEnd(bytes),json=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end))),bin=end+8;
  const views=json.bufferViews||[],pictures=new Set((json.images||[]).map(i=>i.bufferView));
  if(!pictures.size&&!json.extensions?.[PACKED]||(json.images||[]).some(i=>i.mimeType!=="image/ktx2"||views[i.bufferView]?.buffer!==0))return null;
  let geometryEnd=0;
  views.forEach((v,i)=>{const s=v.extensions?.EXT_meshopt_compression||v;if(!pictures.has(i)&&s.buffer===0)geometryEnd=Math.max(geometryEnd,(s.byteOffset||0)+s.byteLength);});
  const images=(json.images||[]).map((image,index)=>({index,name:image.name||"",from:bin+(views[image.bufferView].byteOffset||0),length:views[image.bufferView].byteLength}));
  const starts=[...images.map(i=>i.from),view(bytes).getUint32(8,true)];
  for(const i of images)i.until=Math.min(...starts.filter(s=>s>i.from));
  const packed=views[json.extensions?.[PACKED]?.bufferView];
  return images.some(i=>i.from<bin+geometryEnd)?null:{json,bin,geometryEnd:bin+geometryEnd,images,
    packed:packed&&{from:bin+packed.byteOffset,length:packed.byteLength}};
}
/** Where each picture lies in a GLB file with KTX2 pictures anywhere: [{from, length}] by image index. */
export function glbPictures(bytes){
  const end=glbJsonEnd(bytes),json=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
  return (json.images||[]).map(({bufferView})=>{const {byteOffset=0,byteLength}=json.bufferViews[bufferView];return {from:end+8+byteOffset,length:byteLength};});
}
/** Puts unpacked geometry (see model-pack-logic.mjs) and picture files (by image index) together to an ordinary GLB file. */
export function composeGlb({json,length,write},pictures){
  const copy=structuredClone(json),pad=n=>n+7&~7;let at=pad(length);const places=[];
  copy.images.forEach((image,i)=>{const v=copy.bufferViews[image.bufferView];v.byteOffset=at;v.byteLength=pictures[i].length;places.push(at);at=pad(at+pictures[i].length);});
  copy.buffers[0].byteLength=at;
  const text=new TextEncoder().encode(JSON.stringify(copy)),jsonLength=pad(text.length+4)-4; // keeps the data on multiples of 8
  const start=20+jsonLength+8,out=new Uint8Array(start+at),v=view(out);
  v.setUint32(0,GLB,true);v.setUint32(4,2,true);v.setUint32(8,out.length,true);
  v.setUint32(12,jsonLength,true);v.setUint32(16,JSON_CHUNK,true);out.fill(0x20,20,20+jsonLength);out.set(text,20);
  v.setUint32(start-8,at,true);v.setUint32(start-4,BIN_CHUNK,true);
  write(out.subarray(start,start+length));places.forEach((p,i)=>out.set(pictures[i],start+p));
  return out;
}
/** The ordinary GLB file for a packed one, with its own pictures or the given ones. Any other file comes back as it is. */
export async function unpackGlb(bytes,pictures,layout=glbLayout(bytes)){
  if(!layout?.packed)return bytes;
  const part=({from,length})=>bytes.subarray(from,from+length);
  return composeGlb(unpackGeometry(await gunzip(part(layout.packed))),pictures||layout.images.map(part));
}
