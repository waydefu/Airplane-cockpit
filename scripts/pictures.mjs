// SPDX-License-Identifier: GPL-2.0-only
// Encodes pictures as KTX2 with UASTC blocks, all mipmaps included, with the "ktx" tool (KTX-Software 4.4.0, Apache-2.0)
// and scripts/repeat-blocks.mjs. Finished pictures are kept in a cache folder.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {createHash} from "node:crypto";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {readLevels} from "../src/ktx2-logic.mjs";
import {repeatBlocks} from "./repeat-blocks.mjs";
const run=promisify(execFile),sha256=b=>createHash("sha256").update(b).digest("hex");
const PACK={[zlib.constants.ZSTD_c_compressionLevel]:22,[zlib.constants.ZSTD_c_windowLog]:24};
const INDEX=80,ENTRY=24,WIDTH=20,HEIGHT=24;

/** The mipmaps of a KTX2 file, largest first: {width, height, data}. */
function mipmaps(file){
  const bytes=fs.readFileSync(file),width=bytes.readUInt32LE(WIDTH),height=bytes.readUInt32LE(HEIGHT);
  return readLevels(bytes,bytes.length).map(({offset,size},i)=>({width:Math.max(1,width>>i),height:Math.max(1,height>>i),data:bytes.subarray(offset,offset+size)}));
}
/** The same file with other mipmaps, packed again. The smallest comes first, as src/ktx2-logic.mjs needs it. */
function replaceMipmaps(file,levels){
  const old=fs.readFileSync(file),head=Buffer.from(old.subarray(0,Math.min(...readLevels(old,old.length).map(l=>l.offset)))),parts=[head];let at=head.length;
  for(let i=levels.length-1;i>=0;i--){
    const packed=zlib.zstdCompressSync(levels[i],{params:PACK,pledgedSrcSize:levels[i].length}),entry=INDEX+i*ENTRY;
    head.writeBigUInt64LE(BigInt(at),entry);head.writeBigUInt64LE(BigInt(packed.length),entry+8);head.writeBigUInt64LE(BigInt(levels[i].length),entry+16);
    parts.push(packed);at+=packed.length;
  }
  return Buffer.concat(parts);
}

/** For every mipmap: the texels that touch something, and their neighbours, which a filter mixes in. */
function seenAt(used,levels){
  const out=[];let now=used;
  for(const {width:w,height:h} of levels){
    if(out.length){const from=out.at(-1).raw,W=out.at(-1).w;now=new Uint8Array(w*h);for(let i=0;i<from.length;i++)if(from[i])now[Math.min(h-1,(i/W|0)>>1)*w+Math.min(w-1,i%W>>1)]=1;}
    const wide=new Uint8Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(now[y*w+x])for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++)for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++)wide[v*w+u]=1;
    out.push({raw:now,w,wide});
  }
  return out.map(l=>l.wide);
}
/**
 * Returns encode({png, alpha, rdo, errorPerByte}) for one run of a script. rdo: loss the encoder may add on its own;
 * errorPerByte: see repeat-blocks.mjs, 0 keeps the picture as the encoder made it. used: 1 for each texel with something on it, if
 * the rest is empty space.
 */
export function createPictures({ktx,cache,draft}){
  fs.mkdirSync(cache,{recursive:true});
  const env={...process.env,LD_LIBRARY_PATH:[path.join(path.dirname(ktx),"../lib"),process.env.LD_LIBRARY_PATH||""].join(":")};
  const recipe=sha256(["repeat-blocks","pictures"].map(f=>fs.readFileSync(new URL(f+".mjs",import.meta.url))).join());
  return async function encode({png,alpha,rdo=0,errorPerByte=20,used=null}){
    const id=sha256(JSON.stringify([sha256(png),alpha,rdo,errorPerByte,draft,recipe,...(used?[sha256(used)]:[])])).slice(0,24),finished=path.join(cache,id+".ktx2");
    if(fs.existsSync(finished))return fs.readFileSync(finished);
    const temp=name=>path.join(cache,id+"."+name),input=temp("png"),encoded=temp("ktx2.tmp"),original=temp("original"),decoded=temp("decoded");
    fs.writeFileSync(input,png);
    const create=["create","--format",alpha?"R8G8B8A8_SRGB":"R8G8B8_SRGB","--assign-tf","srgb","--assign-primaries","bt709","--generate-mipmap"];
    // --uastc-rdo-m: with several threads the result is not reproducible.
    await run(ktx,[...create,"--testrun","--encode","uastc","--uastc-quality",draft?"0":"2",...(rdo&&!draft?["--uastc-rdo","--uastc-rdo-m","--uastc-rdo-l",String(rdo)]:[]),
      "--zstd","3",input,encoded],{env});
    if(!draft){
      await run(ktx,[...create,input,original],{env});
      await run(ktx,["transcode","--target","rgba8",encoded,decoded],{env});
      const wanted=mipmaps(original),shown=mipmaps(decoded),care=used&&seenAt(used,wanted);
      const levels=mipmaps(encoded).map(({width,height,data},i)=>{
        const blocks=zlib.zstdDecompressSync(data);
        return errorPerByte?repeatBlocks({blocks,shown:shown[i].data,wanted:wanted[i].data,channels:alpha?4:3,width,height,errorPerByte,care:care?.[i]}):blocks;
      });
      fs.writeFileSync(encoded,replaceMipmaps(encoded,levels));
      await run(ktx,["validate",encoded],{env});
    }
    for(const file of [input,original,decoded])fs.rmSync(file,{force:true});
    fs.renameSync(encoded,finished);return fs.readFileSync(finished);
  };
}
