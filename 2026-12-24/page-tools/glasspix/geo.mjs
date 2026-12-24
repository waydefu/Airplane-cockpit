import {createRequire} from "node:module";import fs from "node:fs";import {pathToFileURL} from "node:url";
const {MeshoptDecoder:M}=await import("./dec/meshopt_decoder.mjs");
await M.ready;const {unpackGlb}=await import("../glass/src/ktx2-logic.mjs");
 let raw=fs.readFileSync("../glass/public/assets/aircraft/aircraft.glb");const u=await unpackGlb(new Uint8Array(raw));const b=Buffer.from(u.bytes||u);
const jl=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+jl)),bin=20+jl+8;
const view=i=>{const v=j.bufferViews[i],e=Object.values(v.extensions||{})[0];if(!e||e.count===undefined)return {d:new Uint8Array(b.subarray(bin+(v.byteOffset||0),bin+(v.byteOffset||0)+v.byteLength)),s:v.byteStride};const o=new Uint8Array(e.count*e.byteStride);M.decodeGltfBuffer(o,e.count,e.byteStride,new Uint8Array(b.subarray(bin+(e.byteOffset||0),bin+(e.byteOffset||0)+e.byteLength)),e.mode,e.filter);return {d:o,s:e.byteStride};};
const mi=j.materials.findIndex(m=>m.name==="glass"),n=j.nodes.find(n=>n.name==="Airframe"),pr=j.meshes[n.mesh].primitives.find(p=>p.material===mi);
const get=i=>{const a=j.accessors[i],{d,s}=view(a.bufferView);return {a,d,s,dv:new DataView(d.buffer)};};
const P=get(pr.attributes.POSITION),N=get(pr.attributes.NORMAL),Q=get(pr.attributes._SURFACE),I=get(pr.indices);const w=I.a.componentType===5125?4:2,ix=k=>w===4?I.dv.getUint32(k*4,true):I.dv.getUint16(k*2,true);
console.log(P.a,n.scale,n.translation);const fl=P.a.componentType===5126;
const tri=[];for(let t=1260;t<1296;t++)tri.push([0,1,2].map(k=>{const v=ix(t*3+k);const sc=n.scale||[1,1,1],tr=n.translation||[0,0,0];const q=[0,1,2].map(c=>+((fl?P.dv.getFloat32(v*P.s+c*4,true):P.dv.getInt16(v*P.s+c*2,true))*sc[c]+tr[c]).toFixed(3));return {v,q,n:[0,1,2].map(c=>+(N.dv.getInt8(v*N.s+c)/127).toFixed(2)),s:[...Q.d.slice(v*Q.s,v*Q.s+4)]};}));
fs.writeFileSync("panes.json",JSON.stringify(tri));
const g=[];for(const t of tri){const key=c=>c.q.join();const hit=g.filter(x=>t.some(c=>x.vs.has(key(c))));const m={vs:new Map(t.map(c=>[key(c),c])),t:1};for(const h of hit){h.vs.forEach((v,k)=>m.vs.set(k,v));m.t+=h.t;g.splice(g.indexOf(h),1);}g.push(m);}
for(const m of g){console.log("pane",m.t,"tris");for(const c of m.vs.values())console.log("  ",c.q.join(" "),"| n",c.n.join(" "),"|",c.s.join(" "));}
