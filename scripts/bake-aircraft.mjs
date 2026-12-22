// SPDX-License-Identifier: GPL-2.0-only
// How open every point of the aircraft skin is to its surroundings: the sky, and the apron that lies in the shade of
// the aircraft itself. build-aircraft.mjs calls bakeOcclusion() and stores the result in the skin's alpha channel.
//
// The bake runs in two threads and in chunks. Finished chunks are kept in A320_CACHE; starting the same command again
// after an interruption continues there. The result depends on neither threads nor chunks.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {Worker,isMainThread,parentPort,workerData} from "node:worker_threads";
import {STAND} from "../src/environment-logic.mjs";
import {trace} from "./raytrace.mjs";
import {POSES,aroundNormal,placement,posedBvh} from "./aircraft/model.mjs";
import {coverage,insideWeights,pointOn} from "./aircraft/atlas.mjs";

const RAYS=64,CHUNK=4096,THREADS=2,FAR=80,APRON=STAND.groundY;
const LIFT=.003;          // rays start this far above the skin
const APRON_SHARE=.45;    // light from the apron against light from the sky, for a whole-day average (示意)
const BOUNCE=.13;         // what a surface that blocks a ray sends back itself (示意)
// The apron under the aircraft as a grid: half-metre cells from here.
const GRID={x:-8,z:-22,width:104,depth:88,step:.5};
const radical=(i,base)=>{let f=1,r=0;while(i){f/=base;r+=f*(i%base);i=Math.floor(i/base);}return r;};
const hash=i=>{let x=Math.imul(i^0x9e3779b9,0x85ebca6b);x=Math.imul(x^x>>>13,0xc2b2ae35);return ((x^x>>>16)>>>0)/4294967296;};

function flatNormal(t){
  const [p,q,r]=t.corners.map(c=>c.p),e=p.map((x,k)=>q[k]-x),f=p.map((x,k)=>r[k]-x);
  const n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],l=Math.hypot(...n);return n.map(x=>x/l);
}
/** Share of the sky each grid cell of the apron sees past the aircraft. */
function shadeOnApron(bvh){
  const out=new Float32Array(new SharedArrayBuffer(GRID.width*GRID.depth*4)),d=[0,0,0],hit={},N=96;
  for(let j=0;j<GRID.depth;j++)for(let i=0;i<GRID.width;i++){
    let open=0;
    for(let r=0;r<N;r++){
      aroundNormal([0,1,0],(r+.5)/N,(radical(r,2)+hash(j*GRID.width+i))%1,d);
      if(!trace(bvh,GRID.x+(i+.5)*GRID.step,APRON+.01,GRID.z+(j+.5)*GRID.step,d[0],d[1],d[2],FAR,hit))open++;
    }
    out[j*GRID.width+i]=open/N;
  }
  return out;
}
function apronAt(apron,x,z){
  const i=Math.floor((x-GRID.x)/GRID.step),j=Math.floor((z-GRID.z)/GRID.step);
  return i<0||j<0||i>=GRID.width||j>=GRID.depth?1:apron[j*GRID.width+i];
}

/**
 * Bakes texels from..to of the list. Positions, smooth normals and normals of the flat triangles hold one set per pose.
 * Near sharp edges a smooth normal leans over its triangle: rays that would start into the surface are turned back out.
 */
function bakeRange({scenes,points,normals,faces,out,count},from,to){
  const hit={},d=[0,0,0],n=[0,0,0];
  for(let i=from;i<to;i++){
    const value=[0,0];
    for(let pose=0;pose<2;pose++){
      if(pose&&value[0]>.25)break; // already in the open with everything closed
      const {bvh,apron}=scenes[pose],o=(pose*count+i)*3,spin=hash(i*2),turn=hash(i*2+1);
      n[0]=normals[o];n[1]=normals[o+1];n[2]=normals[o+2];
      const a=faces[o],b=faces[o+1],c=faces[o+2],x=points[o]+a*LIFT,y=points[o+1]+b*LIFT,z=points[o+2]+c*LIFT;let light=0,most=0;
      for(let r=0;r<RAYS;r++){
        aroundNormal(n,((r+.5)/RAYS+spin/RAYS)%1,(radical(r,2)+turn)%1,d);
        const inward=Math.min(0,d[0]*a+d[1]*b+d[2]*c)*2;d[0]-=inward*a;d[1]-=inward*b;d[2]-=inward*c;
        const share=d[1]>=0?1:APRON_SHARE;most+=share;
        if(trace(bvh,x,y,z,d[0],d[1],d[2],FAR,hit)){light+=share*BOUNCE;continue;}
        if(d[1]<0){const t=(APRON-y)/d[1];light+=share*apronAt(apron,x+d[0]*t,z+d[2]*t);}else light++;
      }
      value[pose]=light/most;
    }
    const covered=Math.max(0,Math.min(1,(.25-value[0])/.12)); // surfaces that only show when something is open
    out[i]=Math.round(255*Math.min(1,value[0]*(1-covered)+Math.max(value[0],value[1])*covered));
  }
}
if(!isMainThread&&workerData?.aircraftBake)parentPort.on("message",i=>{
  bakeRange(workerData,i*CHUNK,Math.min(workerData.count,(i+1)*CHUNK));parentPort.postMessage(i);
});

const shared=(T,length)=>new T(new SharedArrayBuffer(length*T.BYTES_PER_ELEMENT));
/**
 * Occlusion for every sheet at half its size: an array of Uint8Array, 0 where no chart lies.
 * triangles is the whole visible model, charts its layout.
 */
export async function bakeOcclusion({triangles,charts,sheets,size,cache,log=console.log}){
  const half=size/2,index=[],moves=new Map(),covers=Array.from({length:sheets},(_,i)=>coverage(charts,i,size,triangles,2));
  const count=covers.reduce((s,c)=>s+c.owner.reduce((n,x)=>n+(x?1:0),0),0);
  const points=shared(Float32Array,count*6),normals=shared(Float32Array,count*6),faces=shared(Float32Array,count*6);
  covers.forEach(({owner,b,c},sheet)=>owner.forEach((id,k)=>{
    if(!id)return;
    const t=triangles[id-1],{p,n}=pointOn(t,insideWeights(b[k],c[k])),i=index.length;
    if(!moves.has(t.object))moves.set(t.object,placement(t.object,POSES.open));
    const move=moves.get(t.object);
    const flat=flatNormal(t);points.set(p,i*3);normals.set(n,i*3);faces.set(flat,i*3);
    points.set(move?move(p,1):p,(count+i)*3);normals.set(move?move(n,0):n,(count+i)*3);faces.set(move?move(flat,0):flat,(count+i)*3);
    index.push([sheet,k]);
  }));
  const scenes=[POSES.closed,POSES.open].map(state=>{const bvh=posedBvh(triangles,state);return {bvh,apron:shadeOnApron(bvh)};});
  const stamp=createHash("sha256").update(JSON.stringify([RAYS,CHUNK,LIFT,APRON_SHARE,BOUNCE,GRID,bakeRange.toString(),trace.toString()]));
  for(const a of [points,normals,faces,...scenes.map(s=>s.bvh.tri)])stamp.update(Buffer.from(a.buffer));
  const file=path.join(cache,"occlusion-"+stamp.digest("hex").slice(0,20)+".bin");
  const chunks=Math.ceil(count/CHUNK),out=shared(Uint8Array,count),done=new Uint8Array(chunks);
  fs.mkdirSync(cache,{recursive:true});
  if(fs.existsSync(file)){const old=fs.readFileSync(file);done.set(old.subarray(0,chunks));out.set(old.subarray(chunks));}
  const todo=[...done.keys()].filter(c=>!done[c]),save=()=>{fs.writeFileSync(file+".tmp",Buffer.concat([done,Buffer.from(out.buffer)]));fs.renameSync(file+".tmp",file);};
  log("occlusion:",count,"texels,",todo.length,"of",chunks,"chunks to do");
  if(todo.length){
    let saved=Date.now();
    await Promise.all(Array.from({length:THREADS},()=>new Promise((resolve,reject)=>{
      const worker=new Worker(fileURLToPath(import.meta.url),{workerData:{aircraftBake:true,scenes,points,normals,faces,out,count}});
      const next=()=>{if(todo.length)worker.postMessage(todo.shift());else{worker.terminate();resolve();}};
      worker.on("message",c=>{done[c]=1;if(Date.now()-saved>8000){saved=Date.now();save();log("  ",Math.round(100*(1-todo.length/chunks))+"%");}next();});
      worker.on("error",reject);next();
    })));
    save();
  }
  const sheetsOut=Array.from({length:sheets},()=>new Uint8Array(half*half));
  index.forEach(([sheet,k],j)=>{sheetsOut[sheet][k]=Math.max(1,out[j]);});
  return sheetsOut.map((data,sheet)=>smoothed(data,covers[sheet].owner,triangles,half));
}
/** Two passes over the eight neighbours take the grain out of the rays; nothing crosses from one chart to another. */
function smoothed(data,owner,triangles,side){
  for(let pass=0;pass<2;pass++){
    const next=new Uint8Array(data);
    for(let y=1;y<side-1;y++)for(let x=1;x<side-1;x++){
      const k=y*side+x;if(!owner[k])continue;
      const chart=triangles[owner[k]-1].chart;let sum=0,n=0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const q=k+dy*side+dx;if(owner[q]&&triangles[owner[q]-1].chart===chart){sum+=data[q];n++;}}
      next[k]=Math.max(1,Math.round(sum/n));
    }
    data=next;
  }
  return data;
}
