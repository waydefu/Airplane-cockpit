// SPDX-License-Identifier: GPL-2.0-only
// Reads windows of tiled GeoTIFF files over HTTP, only the parts that are needed. What came is kept in the cache folder.
// Just the kinds of file that the ground is made from: little endian, tiled, deflated or plain, predictor 1 or 2.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {inflateSync} from "node:zlib";

/** A cache of byte ranges in `folder`; `log` notes for every address how much was read, for the list of sources. */
export function createCache(folder){
  fs.mkdirSync(folder,{recursive:true});const log=new Map();
  async function keep(url,range){
    const file=path.join(folder,createHash("sha1").update(url+(range?"|"+range:"")).digest("hex"));
    if(!fs.existsSync(file)){
      for(let turn=0;;turn++){
        try{
          const r=await fetch(url,{headers:range?{Range:"bytes="+range}:{}});
          if(r.status===404||r.status===403&&/amazonaws/.test(url))throw Object.assign(Error("not there: "+url),{missing:true});
          if(!r.ok||range&&r.status!==206)throw Error("HTTP "+r.status+" "+url);
          const body=Buffer.from(await r.arrayBuffer()),part=file+"."+process.pid+turn;
          fs.writeFileSync(file+".json",JSON.stringify({url,range,sources:r.headers.get("x-amz-meta-x-imagery-sources"),etag:r.headers.get("etag")}));
          fs.writeFileSync(part,body);fs.renameSync(part,file);break;
        }catch(error){if(error.missing||turn>4)throw error;await new Promise(done=>setTimeout(done,1000*2**turn));}
      }
    }
    const bytes=fs.readFileSync(file),info=JSON.parse(fs.readFileSync(file+".json","utf8"));
    log.set(url,{bytes:(log.get(url)?.bytes||0)+bytes.length,...info});
    return {bytes,info};
  }
  return {log,file:url=>keep(url),range:async(url,from,length)=>(await keep(url,from+"-"+(from+length-1))).bytes};
}

const TYPES={1:[1,(b,o)=>b.readUInt8(o)],2:[1,(b,o)=>b.readUInt8(o)],3:[2,(b,o)=>b.readUInt16LE(o)],4:[4,(b,o)=>b.readUInt32LE(o)],12:[8,(b,o)=>b.readDoubleLE(o)],16:[8,(b,o)=>Number(b.readBigUInt64LE(o))]};
const T={width:256,height:257,bits:258,compression:259,samples:277,predictor:317,tileWidth:322,tileHeight:323,offsets:324,counts:325,scale:33550,tie:33922};

/** Opens a file: levels[] from the full picture to the smallest overview, and window() to read a part of one. */
export async function openCog(cache,url,head=262144){
  const start=await cache.range(url,0,head),get=async(o,n)=>o+n<=start.length?start.subarray(o,o+n):cache.range(url,o,n);
  if(start.toString("latin1",0,2)!=="II")throw Error("not a little-endian TIFF: "+url);
  const big=start.readUInt16LE(2)===43,word=big?16:4,size=big?20:12;
  let at=big?Number(start.readBigUInt64LE(8)):start.readUInt32LE(4);const levels=[];
  while(at){
    const n=big?Number((await get(at,8)).readBigUInt64LE(0)):(await get(at,2)).readUInt16LE(0),base=at+(big?8:2),raw=await get(base,n*size+(big?8:4)),tags={};
    for(let i=0;i<n;i++){
      const o=i*size,tag=raw.readUInt16LE(o),type=TYPES[raw.readUInt16LE(o+2)],count=TYPES[word][1](raw,o+4);
      if(!type||!Object.values(T).includes(tag))continue;
      const length=type[0]*count,inline=big?8:4,v=o+(big?12:8),from=length>inline?await get(TYPES[word][1](raw,v),length):raw.subarray(v,v+length);
      tags[tag]=Array.from({length:count},(_,k)=>type[1](from,k*type[0]));
    }
    levels.push(tags);at=TYPES[word][1](raw,n*size);
  }
  const [px,py]=levels[0][T.scale],[,,,west,north]=levels[0][T.tie],width=levels[0][T.width][0];
  /** Pixels [x,x+w) × [y,y+h) of a level as a typed array, samples interleaved; outside the file they stay 0. */
  async function window(level,x,y,w,h){
    const g=levels[level],W=g[T.width][0],H=g[T.height][0],tw=g[T.tileWidth][0],th=g[T.tileHeight][0],bits=g[T.bits][0],samples=g[T.samples]?.[0]||1;
    const compression=g[T.compression][0],predictor=g[T.predictor]?.[0]||1,Kind=bits===16?Uint16Array:Uint8Array;
    if(![8,16].includes(bits)||![1,8,32946].includes(compression)||predictor>2)throw Error("unsupported TIFF: "+url);
    const out=new Kind(w*h*samples),across=Math.ceil(W/tw),jobs=[];
    for(let ty=Math.max(0,Math.floor(y/th));ty<=Math.min(H-1,y+h-1)/th;ty++)for(let tx=Math.max(0,Math.floor(x/tw));tx<=Math.min(W-1,x+w-1)/tw;tx++)jobs.push([tx,ty]);
    let next=0;
    await Promise.all(Array.from({length:8},async()=>{
      while(next<jobs.length){
        const [tx,ty]=jobs[next++],i=ty*across+tx,length=g[T.counts][i];if(!length)continue;
        let b=await get(g[T.offsets][i],length);if(compression!==1)b=inflateSync(b);
        const a=new Kind(new Uint8Array(b).buffer);
        if(predictor===2)for(let r=0;r<th;r++)for(let k=(r*tw+1)*samples,end=(r+1)*tw*samples;k<end;k++)a[k]+=a[k-samples];
        const x0=Math.max(x,tx*tw),x1=Math.min(x+w,(tx+1)*tw,W);
        for(let r=Math.max(y,ty*th);r<Math.min(y+h,(ty+1)*th,H);r++)
          out.set(a.subarray(((r-ty*th)*tw+x0-tx*tw)*samples,((r-ty*th)*tw+x1-tx*tw)*samples),((r-y)*w+x0-x)*samples);
      }
    }));
    return out;
  }
  return {west,north,levels:levels.map(g=>({width:g[T.width][0],height:g[T.height][0],step:px*width/g[T.width][0]})),stepY:py/px,window};
}
