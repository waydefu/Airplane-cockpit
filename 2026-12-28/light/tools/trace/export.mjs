// 匯出不透明三角形：9 個位置 + 3 個線性反射率（float32）。會動的開關放在模型原本的位置。
import fs from "node:fs";import {createRequire} from "node:module";import {pathToFileURL} from "node:url";
const R="REPO/",require=createRequire(process.argv[2]+"/tools/index.js");
const {MeshoptDecoder}=await import(pathToFileURL(require.resolve("meshoptimizer")).href),sharp=require("sharp");await MeshoptDecoder.ready;
const {readGlb}=await import(R+"scripts/bake-surface.mjs"),{unpackGlb}=await import(R+"src/ktx2-logic.mjs"),{isLampUv,KNOWN_LAMPS}=await import(R+"src/feedback-logic.mjs");
const A=R+"public/assets/a320/";
const all=readGlb(Buffer.from((await unpackGlb(fs.readFileSync(A+"cockpit.opt.glb"))).buffer),MeshoptDecoder).primitives;
const src=readGlb(fs.readFileSync(A+"cockpit.glb"),MeshoptDecoder),img={};
for(const i of src.json.images){const v=src.json.bufferViews[i.bufferView],{data,info}=await sharp(src.bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)).ensureAlpha().raw().toBuffer({resolveWithObject:true});img[i.name]={data,w:info.width,h:info.height};}
const lin=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;},out=[],tex={};
for(const p of all){
  if(p.mode==="BLEND"||p.mode==="MASK"||p.group==="annunciators"||KNOWN_LAMPS.includes(p.part)||/_lit(\.|$)/.test(p.part))continue;
  const im=img[p.texture];tex[p.texture]=(tex[p.texture]||0)+p.index.length/3;
  for(let i=0;i<p.index.length;i+=3){
    const t=[p.index[i],p.index[i+1],p.index[i+2]];
    if(p.texture==="fd_buttons.png"&&t.every(v=>isLampUv(p.uv[v*2],p.uv[v*2+1])))continue;
    const c=[0,0,0];let n=0;
    for(const w of [[1/3,1/3,1/3],[.6,.2,.2],[.2,.6,.2],[.2,.2,.6],[.45,.45,.1],[.1,.45,.45],[.45,.1,.45]]){
      n++;if(im){let u=0,v=0;t.forEach((e,k)=>{u+=p.uv[e*2]*w[k];v+=p.uv[e*2+1]*w[k];});
        const o=(((Math.floor(v*im.h)%im.h)+im.h)%im.h*im.w+((Math.floor(u*im.w)%im.w)+im.w)%im.w)*4;for(let k=0;k<3;k++)c[k]+=lin(im.data[o+k]);
      }else for(let k=0;k<3;k++)c[k]+=p.colour?p.colour[t[0]*4+k]:p.factor[k];
    }
    for(const v of t)out.push(p.position[v*3],p.position[v*3+1],p.position[v*3+2]);
    for(let k=0;k<3;k++){const g=c[k]/n;out.push(Math.min(.8,g*(1-.36*g*g)));}
  }
}
fs.writeFileSync(process.argv[2]+"/tris.f32",Buffer.from(Float32Array.from(out).buffer));console.log(out.length/12,"triangles",tex);
let s=[0,0,0],w=0;for(let i=0;i<out.length;i+=12){const a=out.slice(i,i+9),e=[a[3]-a[0],a[4]-a[1],a[5]-a[2]],f=[a[6]-a[0],a[7]-a[1],a[8]-a[2]],q=Math.hypot(e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]);w+=q;for(let k=0;k<3;k++)s[k]+=q*out[i+9+k];}
console.log("mean albedo",s.map(x=>(x/w).toFixed(3)));
