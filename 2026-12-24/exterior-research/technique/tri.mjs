import fs from "node:fs";import {pathToFileURL} from "node:url";const base=process.argv[2];
const m=await import(pathToFileURL(base+"/src/ktx2-logic.mjs"));const b=fs.readFileSync(base+"/public/assets/aircraft/aircraft.glb");
const raw=await m.unpackGlb(new Uint8Array(b));const u=Buffer.from(raw.buffer?raw.buffer:raw,raw.byteOffset||0,raw.byteLength);const l=u.readUInt32LE(12);const j=JSON.parse(u.subarray(20,20+l));let t=0,o={};for(const x of j.meshes)for(const p of x.primitives){const n=(j.accessors[p.indices]?.count||0)/3;t+=n;const k=j.materials[p.material]?.name;o[k]=(o[k]||0)+n;}console.log(t,o);
for(const i of j.images||[]){const v=j.bufferViews[i.bufferView],s=20+l+8+(v.byteOffset||0);console.log(i.name,u.readUInt32LE(s+20),u.readUInt32LE(s+24),v.byteLength,i.mimeType);}
