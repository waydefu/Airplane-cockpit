#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Takes the same close pictures of the aircraft model again, without a browser: to see before and after a change of the
// model side by side. The light is the formula of src/outside-material.mjs, cast ray by ray, so shadows are sharper than
// on the page and the apron is a plain slab. Outlines, pictures and materials are those of the model.
//
//   A320_TOOLS=/dir/with/node_modules KTX_BIN=/path/to/ktx node scripts/render-closeups.mjs [--model DIR] [--out DIR] [--scale .5] [name ...]
//
// --model holds aircraft.glb (default: public/assets/aircraft). Same tools as scripts/build-aircraft.mjs. A picture takes
// about half a minute on one core. The pictures are for review and are not committed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {fileURLToPath,pathToFileURL} from "node:url";
import {buildBvh,trace} from "REPO/scripts/raytrace.mjs";
import {initialAccess} from "REPO/src/access-logic.mjs";
import {AIRCRAFT_PARTS,placesOf,uncovered} from "REPO/src/aircraft-parts.mjs";
import {doorsShut} from "REPO/src/aircraft-gear.mjs";
import {moved} from "REPO/src/aircraft-linkage-logic.mjs";
import {parkedAirframe,travelTo} from "REPO/src/aircraft-moves-logic.mjs";
import {DOOR_IDS} from "REPO/src/doors-logic.mjs";
import * as L from "REPO/src/environment-logic.mjs";
import * as ktx2 from "REPO/src/ktx2-logic.mjs";

const CLOSED={slats:0,flaps:0,spoilers:[0,0,0,0,0],doors:0},OPEN={slats:27,flaps:40,spoilers:[0,20,40,40,0],doors:0},DOORS={...CLOSED,doors:1};
/** Closed, with shares 0..1 of the travel of the table in src/aircraft-moves-logic.mjs; in the air the struts are long. */
const COVERS=(...ids)=>({...CLOSED,access:Object.fromEntries(ids.map(id=>[id,1]))});
const AT=travel=>({...CLOSED,travel}),AIR=gear=>AT({compression:0,gear});
/** name: [eye, target, vertical field of view, pose, brightness] in cockpit metres (+x aft, +y up, +z left). */
export const SHOTS={
  "whole":[[-6,3,20],[13,0,0],52,CLOSED,1],
  "cowls":[[8.6,-3.3,8.8],[10.4,-2.35,6.0],45,COVERS("cowl1L","cowl1R"),1.3],
  "cowls-side":[[10.0,-2.0,11.2],[10.3,-2.0,5.9],42,COVERS("cowl1L","cowl1R"),1.3],
  "oil-door":[[9.9,-2.3,2.4],[10.17,-2.2,4.5],36,COVERS("oil1"),1.6],
  "rat":[[12.0,-3.2,4.2],[13.5,-2.3,1.7],42,COVERS("rat"),1.6],
  "radome":[[-3.6,-.4,3.4],[-1.4,-.45,0],48,COVERS("radome"),1.3],
  "apu":[[33.0,-2.4,.1],[33.5,.4,0],42,COVERS("apuL","apuR"),1.9],
  "wells":[[12.2,-3.3,4.4],[14.6,-1.7,1.2],55,COVERS("wells"),2.2],
  "outflow":[[25.0,-2.6,-3.4],[26.38,-.95,-1.4],22,CLOSED,1.4],
  "vane":[[4.5,-.2,3.6],[5.38,-.18,1.98],16,CLOSED,1],
  "overwing":[[12.4,2.4,7.2],[12.4,.4,1.9],38,CLOSED,1],
  "tip-right":[[17.6,1.4,-19.6],[18.6,.5,-17.0],36,CLOSED,1],
  "wing-top":[[19.6,1.7,10.6],[16.2,-.4,8.3],50,OPEN,1],
  "wing-under":[[20.2,-2.6,9.6],[16.4,-.9,8.2],50,OPEN,1],
  "slats":[[13.6,.95,12.6],[15.5,-.15,10.4],50,OPEN,1],
  "engine-front":[[7.1,-1.9,6.9],[9.5,-2.25,5.7],55,CLOSED,1],
  "engine-rear":[[16.6,-2.7,7.6],[12.6,-2.2,5.7],45,CLOSED,1],
  "nose":[[-2.5,1.15,1.35],[-.6,.45,.45],50,CLOSED,1],
  "gear":[[18.0,-2.9,6.1],[15.3,-2.85,3.8],46,CLOSED,1],
  "well":[[13.2,-3.5,1.3],[15.1,-1.5,3.0],58,CLOSED,4],
  "belly":[[9.6,-3.75,3.0],[12.6,-2.2,-.2],55,CLOSED,2.5],
  "tail":[[37.6,2.3,4.6],[33.4,1.3,.6],50,CLOSED,1],
  "door":[[1.0,.9,5.4],[2.7,.35,1.7],50,DOORS,1],
  "cargo":[[3.6,-1.2,-5.3],[5.7,-1.1,-1.6],50,DOORS,1],
  "gear-half":[[19.6,-3.3,5.4],[15.0,-2.2,2.4],50,AIR(.5),2],
  "gear-up":[[19.6,-3.3,5.4],[15.0,-1.6,2.4],50,AIR(0),2],
  "gear-up-under":[[15.4,-5.4,3.4],[15.4,-1.5,2.6],60,AIR(0),2.2],
  "nose-gear":[[4.6,-3.4,3.2],[1.9,-2.6,0],52,CLOSED,2],
  "nose-gear-half":[[4.6,-3.4,3.2],[1.9,-2.6,0],52,AIR(.5),2],
  "nose-gear-up":[[4.6,-3.4,3.2],[1.9,-2.2,0],52,AIR(0),2],
  "nose-gear-up-under":[[1.6,-4.2,.1],[1.6,-2.0,0],60,AIR(0),2.2],
  "reverser":[[16.6,-2.7,7.6],[12.0,-2.2,5.7],45,AT({reverser:1}),1],
  "spoilers":[[20.2,1.9,9.6],[16.6,-.35,7.4],50,AT({flaps:1,slats:1,spoilers:1}),1],
  "elevators":[[37.6,3.1,6.2],[33.6,1.4,2.2],50,AT({elevator:1,rudder:1,stabiliser:0}),1]
};
if(process.env.SHOTS)for(const [k,v] of Object.entries(JSON.parse(fs.readFileSync(process.env.SHOTS,"utf8"))))SHOTS[k]=[v.eye,v.target,v.fov,v.covers?COVERS(...v.covers):v.pose==="open"?OPEN:v.pose==="doors"?DOORS:CLOSED,v.bright??1];
const HOURS=10,WIDTH=1200,HEIGHT=760;

const args=process.argv.slice(2),option=(name,fallback)=>{const i=args.indexOf("--"+name);return i<0?fallback:args.splice(i,2)[1];};
const ROOT="REPO";
const MODEL=path.resolve(option("model",path.join(ROOT,"public/assets/aircraft"))),OUT=path.resolve(option("out","closeups")),SCALE=+option("scale",1);
const unknown=args.filter(n=>!SHOTS[n]);if(unknown.length)throw new Error("Unknown: "+unknown+". Names: "+Object.keys(SHOTS).join(" "));
if(!process.env.A320_TOOLS)throw new Error("Set A320_TOOLS to a directory containing node_modules");
const require=createRequire(path.join(path.resolve(process.env.A320_TOOLS),"index.js")),sharp=require("sharp"),KTX=process.env.KTX_BIN||"ktx";
const {MeshoptDecoder}=await import(pathToFileURL(require.resolve("meshoptimizer")).href);await MeshoptDecoder.ready;

// ---- the model: triangles with corners {p, n, uv, surface}, of both files
const TYPES={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},FULL={5120:127,5121:255,5122:32767,5123:65535};
async function open(name){
  const file=fs.readFileSync(path.join(MODEL,name)),glb=Buffer.from((await ktx2.unpackGlb(new Uint8Array(file))).buffer),jsonLength=glb.readUInt32LE(12); // packed, see scripts/glb.mjs
  return {gltf:JSON.parse(glb.subarray(20,20+jsonLength)),body:glb.subarray(28+jsonLength)};
}
function readTriangles({gltf,body}){
  const accessor=id=>{
    const a=gltf.accessors[id],view=gltf.bufferViews[a.bufferView],packed=view.extensions?.EXT_meshopt_compression,Type=TYPES[a.componentType];
    let bytes,stride;
    if(packed){
      stride=packed.byteStride;bytes=new Uint8Array(packed.count*stride);
      MeshoptDecoder.decodeGltfBuffer(bytes,packed.count,stride,body.subarray(packed.byteOffset,packed.byteOffset+packed.byteLength),packed.mode,packed.filter);
    }else{bytes=Uint8Array.from(body.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength));stride=view.byteStride||bytes.length/a.count;}
    const data=new Type(bytes.buffer),step=stride/Type.BYTES_PER_ELEMENT,scale=a.normalized?FULL[a.componentType]:1,first=(a.byteOffset||0)/Type.BYTES_PER_ELEMENT;
    return (i,k)=>data[first+i*step+k]/scale;
  },out=[];
  for(const node of gltf.nodes)for(const p of gltf.meshes[node.mesh].primitives){
    const [position,normal,uv,surface]=["POSITION","NORMAL","TEXCOORD_0","_SURFACE"].map(n=>accessor(p.attributes[n])),index=accessor(p.indices),count=gltf.accessors[p.indices].count;
    const corner=v=>({p:[0,1,2].map(k=>position(v,k)*(node.scale?.[k]??1)+(node.translation?.[k]??0)),n:[0,1,2].map(k=>normal(v,k)),uv:[uv(v,0),uv(v,1)],surface:[surface(v,0),surface(v,1),surface(v,3)],gear:Math.round(surface(v,2)*255)});
    for(let i=0;i<count;i+=3)out.push({node:node.name,material:p.material,clear:gltf.materials[p.material].name==="clear",corners:[0,1,2].map(k=>corner(index(i+k,0)))});
  }
  return out;
}
const main=await open("aircraft.glb"),{gltf,body}=main,triangles=[...readTriangles(main),...fs.existsSync(path.join(MODEL,"equipment.glb"))?readTriangles(await open("equipment.glb")):[]];
const pictures=[],temp=fs.mkdtempSync(path.join(os.tmpdir(),"closeups-"));
for(const [i,image] of gltf.images.entries()){
  const view=gltf.bufferViews[image.bufferView],name=path.join(temp,"skin-"+i);fs.writeFileSync(name+".ktx2",body.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength));
  execFileSync(KTX,["extract","--transcode","rgba8",name+".ktx2",name+".png"],{env:{...process.env,LD_LIBRARY_PATH:[path.join(path.dirname(KTX),"../lib"),process.env.LD_LIBRARY_PATH||""].join(":")}});
  pictures.push(await sharp(name+".png").ensureAlpha().raw().toBuffer({resolveWithObject:true}));
}
fs.rmSync(temp,{recursive:true});console.log(triangles.length,"triangles");


const {createMotion}=await import(ROOT+"/src/aircraft-motion.mjs").catch(()=>({}));
const eye=[.2,-2.7,1.6],tar=[2.9,-2.6,0],fov=44,W=2000,H=1280;
const sub=(a,b)=>a.map((x,k)=>x-b[k]),cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],d=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],u=a=>{const n=Math.hypot(...a);return a.map(x=>x/n);};
const f=u(sub(tar,eye)),r=u(cr(f,[0,1,0])),up=cr(r,f),T=Math.tan(fov/2*Math.PI/180);
const L2=triangles.filter(t=>/^NLG|^Fuselage|^Radome|^Hatch/.test(t.node));
for(const [px,py] of [[960,302],[980,310],[1000,318],[1020,326]])for(let q=-3;q<=3;q++){const X=(2*(px+.5)/W-1)*T*W/H,Y=(1-2*(py+q+.5)/H)*T,dir=u([0,1,2].map(k=>f[k]+r[k]*X+up[k]*Y));let best=null;
 for(const t of L2){const [a,b,c]=t.corners.map(q=>q.p),e=sub(b,a),g=sub(c,a),p=cr(dir,g),D=d(e,p);if(D<1e-12)continue;const o=sub(eye,a),m=d(o,p)/D;if(m<0||m>1)continue;const q2=cr(o,e),v=d(dir,q2)/D;if(v<0||m+v>1)continue;const h=d(g,q2)/D;if(h>0&&(!best||h<best[0]))best=[h,t,m,v];}
 if(!best){console.log(px,py+q,"none");continue;}const [h,t,m,v]=best;console.log(px,py+q,t.node,"rough",t.corners[0].surface[0].toFixed(2),eye.map((x,k)=>(x+dir[k]*h).toFixed(4)).join());}
