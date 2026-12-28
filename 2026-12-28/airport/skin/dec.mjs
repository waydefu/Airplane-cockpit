import fs from "node:fs";import {MeshoptDecoder} from "./md.mjs";import {gunzip,unpackGeometry} from "./new/src/model-pack-logic.mjs";await MeshoptDecoder.ready;
export async function load(dir){
const b=fs.readFileSync(dir+"/public/assets/aircraft/aircraft.glb"),jl=b.readUInt32LE(12),g=JSON.parse(b.slice(20,20+jl)),bin=b.subarray(28+jl);
const v0=g.bufferViews[0],{json,length,write}=unpackGeometry(await gunzip(new Uint8Array(bin.subarray(v0.byteOffset||0,(v0.byteOffset||0)+v0.byteLength))));
const t=new Uint8Array(length);write(t);const buf=Buffer.from(t.buffer);
const view=i=>{const v=json.bufferViews[i],e=v.extensions?.EXT_meshopt_compression;if(!e)return [buf.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength),v.byteStride];const out=new Uint8Array(e.count*e.byteStride);MeshoptDecoder.decodeGltfBuffer(out,e.count,e.byteStride,buf.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.mode,e.filter);return [Buffer.from(out.buffer),e.byteStride];};
const nodes={};
for(const n of json.nodes){if(n.mesh===undefined)continue;const pts=[];for(const pr of json.meshes[n.mesh].primitives){const a=json.accessors[pr.attributes.POSITION],s=json.accessors[pr.attributes._SURFACE];const [d,st]=view(a.bufferView),[sd,ss]=view(s.bufferView);
 for(let i=0;i<a.count;i++){const o=(a.byteOffset||0)+i*st;const p=[0,1,2].map(k=>(a.componentType===5126?d.readFloatLE(o+4*k):d.readInt16LE(o+2*k))*n.scale[k]+n.translation[k]);const q=(s.byteOffset||0)+i*(ss||4);pts.push([...p,sd[q+1]]);}}
 nodes[n.name]=(nodes[n.name]||[]).concat(pts);}
return nodes;}
