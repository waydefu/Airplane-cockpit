#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Looks from each lamp of the aircraft into every direction and writes down what of the aircraft itself is in the way:
// src/lamp-sight-data.mjs, read by src/lamp-sight-logic.mjs. Run it again when the model or AIRCRAFT_STARS has changed.
//
//   A320_TOOLS=/dir/with/node_modules node scripts/bake-lamp-sight.mjs
//
// Needs meshoptimizer (MIT) to read the model. Takes about half a minute on one core.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {fileURLToPath,pathToFileURL} from "node:url";
import {buildBvh,trace} from "./raytrace.mjs";
import {AIRCRAFT_STARS} from "../src/aircraft-stars-logic.mjs";
import {LAMP} from "../src/aircraft-lamps.mjs";
import {unpackGlb} from "../src/ktx2-logic.mjs";
import {SIDE,packCell,packRuns,unfold} from "../src/lamp-sight-logic.mjs";

const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url))),FAR=80,FINE=4; // FINE² rays for each cell
const START=.03;          // metres: rays begin this far out, the lamp stands a little before its lens
const PASSES=/^FanSpinning/;    // the blurred fan is there only while the engine turns; the blades hide as much
if(!process.env.A320_TOOLS)throw new Error("Set A320_TOOLS to a directory containing node_modules");
const require=createRequire(path.join(path.resolve(process.env.A320_TOOLS),"index.js"));
const {MeshoptDecoder}=await import(pathToFileURL(require.resolve("meshoptimizer")).href);await MeshoptDecoder.ready;

const bytes=fs.readFileSync(path.join(ROOT,"public/assets/aircraft/aircraft.glb")),plain=Buffer.from((await unpackGlb(new Uint8Array(bytes))).buffer);
const length=plain.readUInt32LE(12),gltf=JSON.parse(plain.subarray(20,20+length)),bin=plain.subarray(28+length);
const KIND={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
/** Numbers of an accessor, `wide` of them for each entry, still quantized. */
function read(id){
  const a=gltf.accessors[id],view=gltf.bufferViews[a.bufferView],packed=view.extensions?.EXT_meshopt_compression,T=KIND[a.componentType];let raw=bin,from=(view.byteOffset||0)+(a.byteOffset||0);
  if(packed){raw=new Uint8Array(packed.count*packed.byteStride);MeshoptDecoder.decodeGltfBuffer(raw,packed.count,packed.byteStride,bin.subarray(packed.byteOffset||0,(packed.byteOffset||0)+packed.byteLength),packed.mode);from=0;}
  const wide=view.byteStride?view.byteStride/T.BYTES_PER_ELEMENT:{SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
  return {wide,count:a.count,list:new T(raw.buffer.slice(raw.byteOffset+from,raw.byteOffset+from+Math.min(raw.length-from,a.count*wide*T.BYTES_PER_ELEMENT)))};
}
const corners=[],lampOf=[];
for(const node of gltf.nodes){
  if(node.mesh===undefined||PASSES.test(node.name))continue;
  const move=node.translation||[0,0,0],scale=node.scale||[1,1,1];
  for(const p of gltf.meshes[node.mesh].primitives){
    const skin=gltf.materials[p.material].name;if(skin==="clear")continue;
    const place=read(p.attributes.POSITION),surface=read(p.attributes._SURFACE),index=read(p.indices);
    for(let i=0;i<index.count;i++){
      const v=index.list[i*index.wide];for(let k=0;k<3;k++)corners.push(place.list[v*place.wide+k]*scale[k]+move[k]);
      if(i%3===0)lampOf.push(surface.list[v*surface.wide+3]===255?surface.list[v*surface.wide+2]:0);
    }
  }
}
const cells=new Uint8Array(SIDE*SIDE),d=[0,0,0],hit={},rows=[];
for(const {lamp,at} of AIRCRAFT_STARS){
  // Its own lens is not in the way.
  const own=LAMP[lamp],keep=own?corners.filter((_,i)=>lampOf[Math.floor(i/9)]!==own):corners,bvh=buildBvh(Float64Array.from(keep));
  for(let j=0;j<SIDE;j++)for(let i=0;i<SIDE;i++){
    let free=0,near=FAR;
    for(let k=0;k<FINE*FINE;k++){
      unfold((i+(k%FINE+.5)/FINE)/SIDE,(j+(Math.floor(k/FINE)+.5)/FINE)/SIDE,d);
      if(trace(bvh,at[0]+d[0]*START,at[1]+d[1]*START,at[2]+d[2]*START,d[0],d[1],d[2],FAR,hit))near=Math.min(near,hit.t+START);else free++;
    }
    cells[j*SIDE+i]=packCell(free/FINE**2,near);
  }
  const runs=Buffer.from(packRuns(cells)).toString("base64");rows.push(runs);console.log(lamp,at.map(x=>x.toFixed(2)).join(),runs.length+" characters");
}
const places=createHash("sha256").update(JSON.stringify(AIRCRAFT_STARS.map(({lamp,at})=>[lamp,at]))).digest("hex");
fs.writeFileSync(path.join(ROOT,"src/lamp-sight-data.mjs"),`// SPDX-License-Identifier: GPL-2.0-only
// Made by scripts/bake-lamp-sight.mjs from aircraft.glb (GPL-2.0): do not edit. What of the aircraft is in the way of each of its lamps,
// in the order of AIRCRAFT_STARS; see lamp-sight-logic.mjs. MODEL and PLACES say what it belongs to.
export const MODEL="${createHash("sha256").update(bytes).digest("hex")}";
export const PLACES="${places}";
export const SIGHT=Object.freeze([
${rows.map(r=>"  "+r.match(/.{1,240}/g).map(part=>`"${part}"`).join("+\n    ")).join(",\n")}
]);
`);
