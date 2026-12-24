import {createRequire} from "node:module";import fs from "node:fs";
const rq=createRequire(process.cwd()+"/x.js");
const b=fs.readFileSync("public/assets/aircraft/aircraft.glb");const jl=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+jl));
console.log(Object.keys(j),j.extensionsUsed,j.materials.map(m=>m.name));
j.nodes.forEach((n,i)=>{const m=n.mesh!==undefined&&j.meshes[n.mesh];if(m)for(const p of m.primitives)if(j.materials[p.material].name==="glass")console.log(n.name,n.scale,n.translation,j.accessors[p.attributes.POSITION].count,j.accessors[p.indices].count/3,JSON.stringify(j.accessors[p.attributes.POSITION]),JSON.stringify(p))});
