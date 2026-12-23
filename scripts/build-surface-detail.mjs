#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Bakes the reflection cube of the flight deck: public/assets/a320/surface-detail.bin.gz and surface-detail.json.
//
//   A320_TOOLS=/dir/with/node_modules node scripts/build-surface-detail.mjs [--out DIR] [--samples 9]
//
// Rays per texel: 9 made the shipped file; the number is recorded in the JSON. Takes about a minute on one core. Needs meshoptimizer (MIT) and sharp (Apache-2.0) as build tools only.
// Input: cockpit.opt.glb (shapes) and cockpit.glb (colours), both from the GPL-2.0 A320-family model in this
// repository. Everything in the output is ray traced from them; no photograph or third-party texture is used.
//
// Light is linear, so nothing has to be captured or filtered again when time, weather or power change. The four
// channels are four light sources seen from between the seats, and the shader multiplies each with its present colour:
//   R sky through the windows, G ground through the windows, B the cabin itself lit by the windows, A display screens.
// Mip levels hold the same picture filtered for rising roughness (GGX, N=V=R), like a PMREM.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {fileURLToPath,pathToFileURL} from "node:url";
import {ROOM_SIZE,ROOM_LEVELS,ROOM_BYTES,roomRoughness} from "../src/materials-logic.mjs";
import {unpackGlb} from "../src/ktx2-logic.mjs";

const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url))),ASSETS=path.join(ROOT,"public/assets/a320");
const args=process.argv.slice(2),option=(name,value)=>args.includes(name)?args[args.indexOf(name)+1]:value;
const OUT=path.resolve(option("--out",ASSETS)),SPP=Number(option("--samples",9));
if(!process.env.A320_TOOLS)throw new Error("Set A320_TOOLS to a directory containing node_modules");
const require=createRequire(path.join(path.resolve(process.env.A320_TOOLS),"index.js"));
const {MeshoptDecoder}=await import(pathToFileURL(require.resolve("meshoptimizer")).href);
const sharp=require("sharp");
await MeshoptDecoder.ready;
// Between the seats at eye height: every window is visible from there.
const EYE=[.12,.52,0];

// ---------------------------------------------------------------- model
async function openGlb(file){
  const bytes=fs.readFileSync(file),plain=await unpackGlb(bytes),data=Buffer.from(plain.buffer,plain.byteOffset,plain.byteLength),n=data.readUInt32LE(12);
  return {json:JSON.parse(data.subarray(20,20+n)),bin:data.subarray(28+n),hash:createHash("sha256").update(bytes).digest("hex")};
}
const COMPONENT={5120:["getInt8",1,127],5121:["getUint8",1,255],5122:["getInt16",2,32767],5123:["getUint16",2,65535],5125:["getUint32",4,1],5126:["getFloat32",4,1]};
function reader({json,bin}){
  const cache=new Map();
  const bytes=i=>{
    if(cache.has(i))return cache.get(i);
    const v=json.bufferViews[i],m=v.extensions?.EXT_meshopt_compression;let out;
    if(m){out=new Uint8Array(m.count*m.byteStride);MeshoptDecoder.decodeGltfBuffer(out,m.count,m.byteStride,bin.subarray(m.byteOffset||0,(m.byteOffset||0)+m.byteLength),m.mode,m.filter);}
    else out=bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);
    cache.set(i,out);return out;
  };
  return i=>{
    const a=json.accessors[i],v=json.bufferViews[a.bufferView],d=bytes(a.bufferView),view=new DataView(d.buffer,d.byteOffset,d.byteLength);
    const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],[get,size,unit]=COMPONENT[a.componentType];
    const stride=v.extensions?.EXT_meshopt_compression?.byteStride||v.byteStride||width*size,out=new Float64Array(a.count*width);
    for(let k=0;k<a.count;k++)for(let c=0;c<width;c++){
      const x=view[get](k*stride+c*size+(a.byteOffset||0),true);out[k*width+c]=a.normalized?Math.max(-1,x/unit):x;
    }
    return out;
  };
}
const model=await openGlb(path.join(ASSETS,"cockpit.opt.glb")),source=await openGlb(path.join(ASSETS,"cockpit.glb"));
const pictures=new Map();
async function picture(name){
  if(!pictures.has(name)){
    const image=source.json.images.find(i=>i.name===name);
    if(!image)pictures.set(name,null);
    else{
      const v=source.json.bufferViews[image.bufferView];
      const {data,info}=await sharp(source.bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      pictures.set(name,{data,width:info.width,height:info.height});
    }
  }
  return pictures.get(name);
}
const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const triangles=[],owner=[],uvs=[],normals=[],surfaces=[];
const read=reader(model),{json}=model;
for(const node of json.nodes){
  if(node.mesh===undefined)continue;
  for(const p of json.meshes[node.mesh].primitives){
    const m=json.materials[p.material],pbr=m.pbrMetallicRoughness||{};
    if(m.alphaMode==="BLEND")continue; // window glass counts as open
    const t=json.textures?.[pbr.baseColorTexture?.index],image=json.images[t?.extensions?.KHR_texture_basisu?.source??t?.source];
    const pos=read(p.attributes.POSITION),nor=read(p.attributes.NORMAL),uv=p.attributes.TEXCOORD_0===undefined?null:read(p.attributes.TEXCOORD_0),index=read(p.indices);
    surfaces.push({screen:/^display/.test(m.name),factor:pbr.baseColorFactor||[1,1,1,1],picture:image?await picture(image.name):null});
    for(let i=0;i<index.length;i+=3){
      owner.push(surfaces.length-1);
      for(let k=0;k<3;k++){const v=index[i+k];triangles.push(pos[v*3],pos[v*3+1],pos[v*3+2]);normals.push(nor[v*3],nor[v*3+1],nor[v*3+2]);uvs.push(uv?uv[v*2]:0,uv?uv[v*2+1]:0);}
    }
  }
}

// ---------------------------------------------------------------- ray casting (median-split BVH)
const T=new Float32Array(triangles),COUNT=owner.length,order=Uint32Array.from({length:COUNT},(_,i)=>i),bounds=[],left=[],right=[];
(function split(start,end){
  const id=left.length;left.push(0);right.push(0);
  const box=[1e9,1e9,1e9,-1e9,-1e9,-1e9],mid=[1e9,1e9,1e9,-1e9,-1e9,-1e9];
  for(let i=start;i<end;i++){
    const o=order[i]*9;
    for(let k=0;k<3;k++){
      for(let v=0;v<9;v+=3){box[k]=Math.min(box[k],T[o+v+k]);box[k+3]=Math.max(box[k+3],T[o+v+k]);}
      const c=T[o+k]+T[o+3+k]+T[o+6+k];mid[k]=Math.min(mid[k],c);mid[k+3]=Math.max(mid[k+3],c);
    }
  }
  bounds.push(...box);
  if(end-start<=4){left[id]=-start-1;right[id]=end-start;return id;}
  const size=[mid[3]-mid[0],mid[4]-mid[1],mid[5]-mid[2]],axis=size.indexOf(Math.max(...size)),key=i=>T[i*9+axis]+T[i*9+3+axis]+T[i*9+6+axis];
  order.subarray(start,end).sort((a,b)=>key(a)-key(b));
  const half=(start+end)>>1,l=split(start,half),r=split(half,end);left[id]=l;right[id]=r;return id;
})(0,COUNT);
const B=new Float32Array(bounds),L=Int32Array.from(left),R=Int32Array.from(right),stack=new Int32Array(256),hit={t:0,tri:-1,u:0,v:0};
function cast(ox,oy,oz,dx,dy,dz){
  const ix=1/dx,iy=1/dy,iz=1/dz;let sp=1,best=1e9;stack[0]=0;hit.tri=-1;
  while(sp){
    const i=stack[--sp],o=i*6;
    const x0=(B[o]-ox)*ix,x1=(B[o+3]-ox)*ix,y0=(B[o+1]-oy)*iy,y1=(B[o+4]-oy)*iy,z0=(B[o+2]-oz)*iz,z1=(B[o+5]-oz)*iz;
    const near=Math.max(Math.min(x0,x1),Math.min(y0,y1),Math.min(z0,z1)),far=Math.min(Math.max(x0,x1),Math.max(y0,y1),Math.max(z0,z1));
    if(!(far>=Math.max(near,0))||near>best)continue;
    if(L[i]>=0){stack[sp++]=L[i];stack[sp++]=R[i];continue;}
    for(let q=-L[i]-1,e=q+R[i];q<e;q++){
      const p=order[q]*9,ax=T[p],ay=T[p+1],az=T[p+2],ex=T[p+3]-ax,ey=T[p+4]-ay,ez=T[p+5]-az,fx=T[p+6]-ax,fy=T[p+7]-ay,fz=T[p+8]-az;
      const px=dy*fz-dz*fy,py=dz*fx-dx*fz,pz=dx*fy-dy*fx,det=ex*px+ey*py+ez*pz;if(Math.abs(det)<1e-14)continue;
      const f=1/det,tx=ox-ax,ty=oy-ay,tz=oz-az,u=(tx*px+ty*py+tz*pz)*f;if(u<0||u>1)continue;
      const qx=ty*ez-tz*ey,qy=tz*ex-tx*ez,qz=tx*ey-ty*ex,v=(dx*qx+dy*qy+dz*qz)*f;if(v<0||u+v>1)continue;
      const t=(fx*qx+fy*qy+fz*qz)*f;if(t>1e-5&&t<best){best=t;hit.t=t;hit.tri=order[q];hit.u=u;hit.v=v;}
    }
  }
  return hit.tri>=0;
}

// ---------------------------------------------------------------- radiance along one ray
let seed=1;const random=()=>(seed=seed*48271%2147483647)/2147483647;
const HEMI=12;
function radiance(d,out){
  if(!cast(...EYE,...d)){ // sky brighter towards the zenith side, ground below the horizon
    const s=Math.min(1,Math.max(0,(d[1]+.015)/.03));out[0]=s;out[1]=1-s;out[2]=0;out[3]=0;return;
  }
  const {tri,u,v,t}=hit,surface=surfaces[owner[tri]],w=1-u-v,o=tri*9,q=tri*6;
  out[0]=out[1]=out[2]=out[3]=0;
  if(surface.screen){out[3]=1;return;}
  let albedo=surface.factor[0]*.2126+surface.factor[1]*.7152+surface.factor[2]*.0722;
  if(surface.picture){
    const {data,width,height}=surface.picture,wrap=x=>x-Math.floor(x);
    const x=Math.min(width-1,wrap(uvs[q]*w+uvs[q+2]*u+uvs[q+4]*v)*width|0),y=Math.min(height-1,wrap(uvs[q+1]*w+uvs[q+3]*u+uvs[q+5]*v)*height|0),k=(y*width+x)*4;
    albedo*=linear(data[k]/255)*.2126+linear(data[k+1]/255)*.7152+linear(data[k+2]/255)*.0722;
  }
  const n=[0,1,2].map(c=>normals[o+c]*w+normals[o+3+c]*u+normals[o+6+c]*v),size=Math.hypot(...n)||1;for(let c=0;c<3;c++)n[c]/=size;
  if(n[0]*d[0]+n[1]*d[1]+n[2]*d[2]>0)for(let c=0;c<3;c++)n[c]=-n[c];
  const p=[0,1,2].map(c=>EYE[c]+d[c]*t+n[c]*1e-4);
  const ax=Math.abs(n[0])<.6?[1,0,0]:[0,1,0],tx=[n[1]*ax[2]-n[2]*ax[1],n[2]*ax[0]-n[0]*ax[2],n[0]*ax[1]-n[1]*ax[0]],tl=Math.hypot(...tx);for(let c=0;c<3;c++)tx[c]/=tl;
  const by=[n[1]*tx[2]-n[2]*tx[1],n[2]*tx[0]-n[0]*tx[2],n[0]*tx[1]-n[1]*tx[0]];
  let open=0,near=0;
  for(let i=0;i<HEMI;i++){
    const r=Math.sqrt((i+random())/HEMI),a=2*Math.PI*random(),x=r*Math.cos(a),y=r*Math.sin(a),z=Math.sqrt(1-r*r);
    if(!cast(...p,...[0,1,2].map(c=>tx[c]*x+by[c]*y+n[c]*z)))open++;else if(hit.t>.35)near++;
  }
  out[2]=albedo*(open/HEMI+.15*near/HEMI); // window light, plus what the cabin throws back
}

// ---------------------------------------------------------------- cube faces and filtering
// Texel direction for WebGL cube faces +x -x +y -y +z -z.
function direction(face,x,y){
  const d=[[1,-y,-x],[-1,-y,x],[x,1,y],[x,-1,-y],[x,-y,1],[-x,-y,-1]][face],l=Math.hypot(...d);
  return [d[0]/l,d[1]/l,d[2]/l];
}
const N=ROOM_SIZE,base=new Float32Array(6*N*N*4),one=[0,0,0,0],began=Date.now(),grid=Math.max(1,Math.round(Math.sqrt(SPP)));
for(let f=0;f<6;f++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const o=(f*N*N+y*N+x)*4;
  for(let s=0;s<grid*grid;s++){
    radiance(direction(f,(x+(s%grid+random())/grid)/N*2-1,(y+((s/grid|0)+random())/grid)/N*2-1),one);
    for(let c=0;c<4;c++)base[o+c]+=one[c]/(grid*grid);
  }
}
console.log("traced",N+"x"+N+"x6",((Date.now()-began)/1000).toFixed(1)+" s");
const levels=[base];
const dirs=new Float32Array(6*N*N*3),solid=new Float32Array(6*N*N);
for(let f=0;f<6;f++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const a=(x+.5)/N*2-1,b=(y+.5)/N*2-1,i=f*N*N+y*N+x;dirs.set(direction(f,a,b),i*3);solid[i]=1/(1+a*a+b*b)**1.5;
}
for(let level=1;level<ROOM_LEVELS;level++){
  const n=N>>level,out=new Float32Array(6*n*n*4),a2=Math.max(.02,roomRoughness(level))**4;
  for(let f=0;f<6;f++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const d=direction(f,(x+.5)/n*2-1,(y+.5)/n*2-1),o=(f*n*n+y*n+x)*4;let sum=0,r=0,g=0,b=0,a=0;
    for(let i=0;i<solid.length;i++){
      const c=d[0]*dirs[i*3]+d[1]*dirs[i*3+1]+d[2]*dirs[i*3+2];if(c<=0)continue;
      const h2=(1+c)/2,q=h2*(a2-1)+1,w=a2/(q*q)*c*solid[i]; // GGX of the half vector, N=V=R
      sum+=w;r+=w*base[i*4];g+=w*base[i*4+1];b+=w*base[i*4+2];a+=w*base[i*4+3];
    }
    out[o]=r/sum;out[o+1]=g/sum;out[o+2]=b/sum;out[o+3]=a/sum;
  }
  levels.push(out);
}
let cabin=0;for(let i=2;i<base.length;i+=4)cabin=Math.max(cabin,base[i]);
// The cabin channel is scaled to use all 8 bits; the shader gets the factor back from the JSON file.
const bytes=new Uint8Array(ROOM_BYTES);let at=0;
for(const level of levels)for(let i=0;i<level.length;i++)bytes[at++]=Math.round(Math.min(1,Math.max(0,level[i]/(i%4===2?cabin:1)))*255);
if(at!==ROOM_BYTES)throw new Error("size mismatch");
const packed=zlib.gzipSync(bytes,{level:9});
fs.writeFileSync(path.join(OUT,"surface-detail.bin.gz"),packed);
fs.writeFileSync(path.join(OUT,"surface-detail.json"),JSON.stringify({
  version:1,modelHash:model.hash,size:N,levels:ROOM_LEVELS,bytes:ROOM_BYTES,cabin:Number(cabin.toFixed(5)),samples:grid*grid,eye:EYE,
  sha256:createHash("sha256").update(packed).digest("hex"),
  source:"Ray traced by scripts/build-surface-detail.mjs from cockpit.opt.glb and cockpit.glb (FlightGear A320-family, GPL-2.0)",license:"GPL-2.0-only"
},null,1)+"\n");
const mean=[0,1,2,3].map(c=>{let s=0,w=0;for(let i=0;i<solid.length;i++){s+=base[i*4+c]*solid[i];w+=solid[i];}return (s/w).toFixed(4);});
console.log("mean sky, ground, cabin, screens",mean.join(" "),"cabin peak",cabin.toFixed(3),"file",packed.length,"bytes, GPU",ROOM_BYTES,"bytes",((Date.now()-began)/1000).toFixed(1)+" s");
