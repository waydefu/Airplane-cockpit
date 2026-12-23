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
import {POSES,aroundNormal,besideDoors,flush,gearOfDoor,placement,posedBvh} from "./aircraft/model.mjs";
import {coverage,insideWeights,pointOn} from "./aircraft/atlas.mjs";

const RAYS=64,CHUNK=4096,THREADS=2,FAR=80,APRON=STAND.groundY;
const LIFT=.003;          // rays start this far above the skin
const APRON_SHARE=.45;    // light from the apron against light from the sky, for a whole-day average (示意)
const BOUNCE=.13;         // what a surface that blocks a ray sends back itself (示意)
const NEAR=1.5;           // metres around a door that hangs on a leg, in which the skin is baked with that door shut as well
const HAND=.12;           // metres
const DOOR_RAYS=512;      // per corner of such a door
// The apron under the aircraft as a grid: half-metre cells from here.
const GRID={x:-8,z:-22,width:104,depth:88,step:.5};
const SHUT=.05;           // a point that gets less light than this in both parked poses is not seen in them
const radical=(i,base)=>{let f=1,r=0;while(i){f/=base;r+=f*(i%base);i=Math.floor(i/base);}return r;};
const hash=i=>{let x=Math.imul(i^0x9e3779b9,0x85ebca6b);x=Math.imul(x^x>>>13,0xc2b2ae35);return ((x^x>>>16)>>>0)/4294967296;};

/** Unit normal of the flat triangle; weighed: as long as twice its area. */
function flatNormal(t,weighed=false){
  const [p,q,r]=t.corners.map(c=>c.p),e=p.map((x,k)=>q[k]-x),f=p.map((x,k)=>r[k]-x);
  const n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],l=weighed?1:Math.hypot(...n);return n.map(x=>x/l);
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
 * Light that reaches point i, a share of the most possible. n and f: smooth normal and that of the flat triangle.
 * Near sharp edges a smooth normal leans over its triangle: rays that would start into the surface are turned back out.
 */
function lightAt({bvh,apron},i,[px,py,pz],n,[a,b,c],rays){
  const hit={},d=[0,0,0],spin=hash(i*2),turn=hash(i*2+1),x=px+a*LIFT,y=py+b*LIFT,z=pz+c*LIFT;let light=0,most=0;
  for(let r=0;r<rays;r++){
    aroundNormal(n,((r+.5)/rays+spin/rays)%1,(radical(r,2)+turn)%1,d);
    const inward=Math.min(0,d[0]*a+d[1]*b+d[2]*c)*2;d[0]-=inward*a;d[1]-=inward*b;d[2]-=inward*c;
    const share=d[1]>=0?1:APRON_SHARE;most+=share;
    if(trace(bvh,x,y,z,d[0],d[1],d[2],FAR,hit)){light+=share*BOUNCE;continue;}
    if(d[1]<0){const t=(APRON-y)/d[1];light+=share*apronAt(apron,x+d[0]*t,z+d[2]*t);}else light++;
  }
  return light/most;
}

/**
 * Bakes texels from..to of the list. Positions, smooth normals and normals of the flat triangles hold one set per pose:
 * parked and closed, parked and open, on the way, and parked with the doors on the legs shut. The last one counts where
 * `near` is set, and only if it is brighter: those doors stand open on the ground and would leave a dark fringe in flight.
 */
function bakeRange({scenes,points,normals,faces,near,out,count},from,to){
  for(let i=from;i<to;i++){
    const value=[0,0,0],at=(list,pose)=>{const o=(pose*count+i)*3;return [list[o],list[o+1],list[o+2]];};
    const light=pose=>lightAt(scenes[pose],i,at(points,pose),at(normals,pose),at(faces,pose),RAYS);
    for(let pose=0;pose<3;pose++){
      if(pose&&value[0]>.25||pose===2&&value[1]>SHUT)break; // already in the open when parked
      value[pose]=light(pose);
    }
    const covered=Math.max(0,Math.min(1,(.25-value[0])/.12)); // surfaces that only show when something is open
    const parked=value[0]*(1-covered)+Math.max(value[0],value[1])*covered;
    // What is dark on a parked aircraft stays so, unless nobody sees it there at all: wheel wells, inner sides of gear doors.
    const shut=Math.max(0,Math.min(1,(SHUT-parked)/SHUT*2));
    const seen=parked*(1-shut)+Math.max(parked,value[2])*shut;
    out[i]=Math.round(255*Math.min(1,near[i]?Math.max(seen,light(3)):seen));
  }
}
if(!isMainThread&&workerData?.aircraftBake)parentPort.on("message",i=>{
  bakeRange(workerData,i*CHUNK,Math.min(workerData.count,(i+1)*CHUNK));parentPort.postMessage(i);
});

const shared=(T,length)=>new T(new SharedArrayBuffer(length*T.BYTES_PER_ELEMENT));
/**
 * Occlusion for every sheet at half its size: open is an array of Uint8Array, 0 where no chart lies. shut is the light on
 * the doors that hang on the legs, see bakeShutDoors(), and beside says for each of them how bright it is when shut and
 * how bright the skin within a hand's breadth is, 0 to 1. triangles is the whole visible model, charts its layout.
 */
export async function bakeOcclusion({triangles,charts,sheets,size,cache,log=console.log}){
  const half=size/2,index=[],covers=Array.from({length:sheets},(_,i)=>coverage(charts,i,size,triangles,2));
  const count=covers.reduce((s,c)=>s+c.owner.reduce((n,x)=>n+(x?1:0),0),0);
  const SETS=[...[POSES.closed,POSES.open,POSES.moved].map(state=>object=>placement(object,state)),flush],moves=SETS.map(()=>new Map());
  const points=shared(Float32Array,count*3*SETS.length),normals=shared(Float32Array,count*3*SETS.length),faces=shared(Float32Array,count*3*SETS.length),near=shared(Uint8Array,count),doors=doorBoxes(triangles);
  covers.forEach(({owner,b,c},sheet)=>owner.forEach((id,k)=>{
    if(!id)return;
    const t=triangles[id-1],{p,n}=pointOn(t,insideWeights(b[k],c[k])),i=index.length;
    const flat=flatNormal(t);
    if(besideDoors(t.object)&&doors.some(({low,high})=>p.every((x,k)=>x>low[k]-NEAR&&x<high[k]+NEAR)))near[i]=1;
    SETS.forEach((place,s)=>{
      if(!moves[s].has(t.object))moves[s].set(t.object,place(t.object));
      const move=moves[s].get(t.object),o=(s*count+i)*3;
      points.set(move?move(p,1):p,o);normals.set(move?move(n,0):n,o);faces.set(move?move(flat,0):flat,o);
    });
    index.push([sheet,k]);
  }));
  // With the doors shut the apron stays as it was: only what these doors do close by is wanted.
  const scenes=[];for(const place of SETS){const bvh=posedBvh(triangles,place);scenes.push({bvh,apron:place===flush?scenes[0].apron:shadeOnApron(bvh)});}
  const stamp=createHash("sha256").update(JSON.stringify([RAYS,CHUNK,LIFT,APRON_SHARE,BOUNCE,SHUT,GRID,bakeRange.toString(),lightAt.toString(),trace.toString()]));
  for(const a of [points,normals,faces,near,...scenes.map(s=>s.bvh.tri)])stamp.update(Buffer.from(a.buffer));
  const file=path.join(cache,"occlusion-"+stamp.digest("hex").slice(0,20)+".bin");
  const chunks=Math.ceil(count/CHUNK),out=shared(Uint8Array,count),done=new Uint8Array(chunks);
  fs.mkdirSync(cache,{recursive:true});
  if(fs.existsSync(file)){const old=fs.readFileSync(file);done.set(old.subarray(0,chunks));out.set(old.subarray(chunks));}
  const todo=[...done.keys()].filter(c=>!done[c]),save=()=>{fs.writeFileSync(file+".tmp",Buffer.concat([done,Buffer.from(out.buffer)]));fs.renameSync(file+".tmp",file);};
  log("occlusion:",count,"texels,",todo.length,"of",chunks,"chunks to do");
  if(todo.length){
    let saved=Date.now();
    await Promise.all(Array.from({length:THREADS},()=>new Promise((resolve,reject)=>{
      const worker=new Worker(fileURLToPath(import.meta.url),{workerData:{aircraftBake:true,scenes,points,normals,faces,near,out,count}});
      const next=()=>{if(todo.length)worker.postMessage(todo.shift());else{worker.terminate();resolve();}};
      worker.on("message",c=>{done[c]=1;if(Date.now()-saved>8000){saved=Date.now();save();log("  ",Math.round(100*(1-todo.length/chunks))+"%");}next();});
      worker.on("error",reject);next();
    })));
    save();
  }
  const sheetsOut=Array.from({length:sheets},()=>new Uint8Array(half*half));
  index.forEach(([sheet,k],j)=>{sheetsOut[sheet][k]=Math.max(1,out[j]);});
  // Skin near those doors in the last pose: light around a point, for surfaces that face the same way.
  const last=3*count*3,skin=[];for(let i=0;i<count;i++)if(near[i])skin.push(i);
  const around=(box,normal)=>skin.filter(i=>{const o=last+i*3;return box.low.every((x,k)=>points[o+k]>x-HAND&&points[o+k]<box.high[k]+HAND)&&normal[0]*faces[o]+normal[1]*faces[o+1]+normal[2]*faces[o+2]>.9;}).map(i=>out[i]/255);
  const shut=bakeShutDoors(triangles,scenes[0].apron,around),beside={},mean=list=>+(list.reduce((s,x)=>s+x,0)/list.length).toFixed(3);
  for(const door of doors)beside[door.id]=[mean(triangles.filter(t=>t.object===door.id).flatMap(t=>shut.get(t))),mean(around(door,door.normal))];
  return {open:sheetsOut.map((data,sheet)=>smoothed(data,covers[sheet].owner,triangles,half)),shut,beside};
}
/** Boxes around the doors that hang on the legs, shut, and the way each faces: [{id, low, high, normal}]. */
function doorBoxes(triangles){
  const boxes=new Map();
  for(const t of triangles)if(gearOfDoor(t.object)>=0){
    if(!boxes.has(t.object))boxes.set(t.object,{id:t.object,low:[1e9,1e9,1e9],high:[-1e9,-1e9,-1e9],normal:[0,0,0],place:flush(t.object)});
    const {low,high,normal,place}=boxes.get(t.object),flat=flatNormal(t,true);
    (place?place(flat,0):flat).forEach((x,k)=>{normal[k]+=x;});
    for(const c of t.corners)(place?place(c.p,1):c.p).forEach((x,k)=>{low[k]=Math.min(low[k],x);high[k]=Math.max(high[k],x);});
  }
  for(const b of boxes.values()){const l=Math.hypot(...b.normal);b.normal=b.normal.map(x=>x/l);}
  return [...boxes.values()];
}
/**
 * The picture holds the light on the parked aircraft, where the doors on the legs hang open. This is the light on their
 * outer skin once they are shut: a Map from triangle to one share per corner. The skin is flat, so corners are enough.
 * A corner takes the light of the skin next to it, which around() finds, so that no edge shows; where there is none, or
 * for a face that turns inwards, rays tell.
 */
function bakeShutDoors(triangles,apron,around){
  // The leg is up as well: hanging down it would stick through its own shut doors.
  const scene={bvh:posedBvh(triangles,POSES.up),apron},sums=new Map(),out=new Map();
  const corner=(t,k)=>t.object+t.corners[k].p.concat(t.corners[k].n).map(x=>Math.round(x*1000)).join();
  const list=triangles.filter(t=>gearOfDoor(t.object)>=0);
  for(const t of list){
    const place=flush(t.object),q=t.corners.map(c=>place?place(c.p,1):c.p),middle=q[0].map((_,k)=>(q[0][k]+q[1][k]+q[2][k])/3),flat=flatNormal(t),f=place?place(flat,0):flat;
    q.forEach((p,k)=>{
      const key=corner(t,k),sum=sums.get(key)||[0,0],skin=around({low:p,high:p},f),n=t.corners[k].n;
      // Rays start a little inside, or the rim of the opening would decide.
      sum[0]+=skin.length?skin.reduce((s,x)=>s+x,0)/skin.length:lightAt(scene,k,p.map((x,j)=>x+(middle[j]-x)*.15),place?place(n,0):n,f,DOOR_RAYS);
      sum[1]++;sums.set(key,sum);
    });
  }
  for(const t of list)out.set(t,t.corners.map((_,k)=>{const [sum,n]=sums.get(corner(t,k));return sum/n;}));
  return out;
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
