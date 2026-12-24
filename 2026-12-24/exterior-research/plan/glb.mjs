// Read only: where on the sheets the lamp surfaces of the shipped model take their colour from.
import fs from "node:fs";import path from "node:path";import {createRequire} from "node:module";import {pathToFileURL} from "node:url";
const [S,tools]=process.argv.slice(2),{unpackGlb}=await import(pathToFileURL(S+"/src/ktx2-logic.mjs").href);
const require=createRequire(path.join(tools,"index.js")),{MeshoptDecoder}=await import(pathToFileURL(require.resolve("meshoptimizer")).href);await MeshoptDecoder.ready;
const {LAMPS}=await import(pathToFileURL(S+"/src/aircraft-lamps.mjs").href);
const raw=fs.readFileSync(S+"/public/assets/aircraft/aircraft.glb");const u=await unpackGlb(new Uint8Array(raw)),b=Buffer.from(u instanceof Uint8Array?u:new Uint8Array(u));
const jl=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+jl)),bin=b.subarray(20+jl+8),views=new Map();
const view=i=>{if(views.has(i))return views.get(i);const v=g.bufferViews[i],e=Object.values(v.extensions||{})[0];let r;
 if(e){r=new Uint8Array(e.count*e.byteStride);MeshoptDecoder.decodeGltfBuffer(r,e.count,e.byteStride,bin.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.mode,e.filter);}else r=bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);views.set(i,[r,(e||v).byteStride]);return views.get(i);};
const T={5120:[Int8Array,1],5121:[Uint8Array,1],5122:[Int16Array,2],5123:[Uint16Array,2],5125:[Uint32Array,4],5126:[Float32Array,4]},N={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
const read=i=>{const a=g.accessors[i],[r,st]=view(a.bufferView),[C,s]=T[a.componentType],n=N[a.type],step=st||n*s,dv=new DataView(r.buffer,r.byteOffset),m={5120:"getInt8",5121:"getUint8",5122:"getInt16",5123:"getUint16",5125:"getUint32",5126:"getFloat32"}[a.componentType];
 return Array.from({length:a.count},(_,k)=>Array.from({length:n},(_,c)=>dv[m]((a.byteOffset||0)+k*step+c*s,true)));};
const names=new Map();for(const n of g.nodes)if(n.mesh!==undefined)names.set(n.mesh,n);
if(process.argv[4])console.log(JSON.stringify(g.meshes[0]),JSON.stringify(g.nodes[0]));
const rows=new Map();
g.meshes.forEach((m,mi)=>{for(const p of m.primitives){const A=p.attributes,sk=Object.keys(A).find(k=>/^_|COLOR|SURF/i.test(k)&&!/POS|NORM|TEX/.test(k));if(!A.TEXCOORD_0||!sk)continue;
 const P=read(A.POSITION),U=read(A.TEXCOORD_0),F=read(A[sk]);
 F.forEach((s,i)=>{const l=s[2];if(!l||l>4||s[3]!==255)return;const k=LAMPS[l-1]+" "+(P[i][2]>=0?"left":"right")+" "+g.materials[p.material].name;const r=rows.get(k)||{n:0,set:new Set()};r.n++;r.set.add(U[i].slice(0,2).map(x=>(x/65535*2048).toFixed(0)).join());rows.set(k,r);});}});
const sets=[...rows];for(const [k,r] of sets){const xs=[...r.set].map(s=>s.split(",").map(Number)),x=xs.map(v=>v[0]),y=xs.map(v=>v[1]);console.log(k,"verts",r.n,"texels x",Math.min(...x),Math.max(...x),"y",Math.min(...y),Math.max(...y),"| shares places with",sets.filter(([q])=>q!==k).map(([q,o])=>q+":"+[...r.set].filter(z=>o.set.has(z)).length).join(" "));}
