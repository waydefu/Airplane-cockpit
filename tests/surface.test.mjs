// SPDX-License-Identifier: GPL-2.0-only
// Checks the baked surface data without three.js or npm packages.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import {unpackClass} from "../src/materials-logic.mjs";
import {materialOf,MATERIALS,buildBvh,trace,bake,OUT,FAR} from "../scripts/bake-surface.mjs";

const at=name=>new URL("../public/assets/a320/"+name,import.meta.url);
const sha256=b=>createHash("sha256").update(b).digest("hex");
const meta=JSON.parse(fs.readFileSync(at("cockpit.surface.json"),"utf8")),bin=fs.readFileSync(at("cockpit.surface.bin")),model=fs.readFileSync(at("cockpit.opt.glb"));

// Independent decoder for meshopt vertex streams, format version 0 (EXT_meshopt_compression, mode ATTRIBUTES).
function decodeAttributes(data,count,stride){
  assert.equal(data[0],0xa0,"vertex stream version 0");
  const out=new Uint8Array(count*stride),tail=Math.max(stride,32),last=Uint8Array.from(data.subarray(data.length-stride));
  const block=Math.min(256,Math.floor(8192/stride)&~15);let p=1;
  for(let base=0;base<count;base+=block){
    const n=Math.min(block,count-base),groups=Math.ceil(n/16);
    for(let k=0;k<stride;k++){
      const header=p;p+=Math.ceil(groups/4);let value=last[k];
      for(let g=0;g<groups;g++){
        const bits=[0,2,4,8][data[header+(g>>2)]>>(g&3)*2&3],packed=p;p+=bits*2;
        for(let i=0;i<16;i++){
          let d=0;
          if(bits===8)d=data[packed+i];
          else if(bits){d=data[packed+(i*bits>>3)]>>8-bits-(i*bits&7)&(1<<bits)-1;if(d===(1<<bits)-1)d=data[p++];}
          if(g*16+i<n){value=value+(d>>1^-(d&1))&255;out[(base+g*16+i)*stride+k]=value;}
        }
      }
      last[k]=value;
    }
  }
  assert.equal(p+tail,data.length,"the stream has exactly the expected length");
  return out;
}
const jsonLength=model.readUInt32LE(12),gltf=JSON.parse(model.subarray(20,20+jsonLength)),body=model.subarray(28+jsonLength);
function positions(accessorIndex){
  const a=gltf.accessors[accessorIndex],e=gltf.bufferViews[a.bufferView].extensions.EXT_meshopt_compression;
  assert.equal(e.filter,"EXPONENTIAL");
  const raw=decodeAttributes(body.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.count,e.byteStride),words=new Int32Array(raw.buffer);
  return Float32Array.from(words,v=>(v<<8>>8)*2**(v>>24));
}
/** Upward part of the normals (octahedral filter, 8 bits). */
function upward(accessorIndex){
  const a=gltf.accessors[accessorIndex],e=gltf.bufferViews[a.bufferView].extensions.EXT_meshopt_compression;
  assert.equal(e.filter,"OCTAHEDRAL");assert.equal(e.byteStride,4);
  const q=new Int8Array(decodeAttributes(body.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.count,4).buffer);
  return Float32Array.from({length:e.count},(_,v)=>{
    let x=q[v*4],y=q[v*4+1];const z=q[v*4+2]-Math.abs(x)-Math.abs(y),t=Math.max(-z,0);
    x-=x>=0?t:-t;y-=y>=0?t:-t;return y/Math.hypot(x,y,z);
  });
}
const meshes=new Map(),expected=[];
for(const node of gltf.nodes)if(node.mesh!==undefined)gltf.meshes[node.mesh].primitives.forEach((p,primitive)=>{
  if(gltf.materials[p.material].alphaMode!=="BLEND")expected.push({name:node.name,primitive,count:gltf.accessors[p.attributes.POSITION].count,position:p.attributes.POSITION,normal:p.attributes.NORMAL,material:gltf.materials[p.material].name});
});
for(const m of meta.meshes){
  const read=({byteOffset:o,byteLength:n})=>decodeAttributes(bin.subarray(o,o+n),m.count,4);
  meshes.set(m.name+"/"+m.primitive,{...m,A:read(m.surfaceA),B:read(m.surfaceB)});
}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
/** Mean of one channel over the vertices that lie in a box. */
function region(channel,min,max,materials=/./,facingUp=false){
  const values=[];
  for(const e of expected){
    if(!materials.test(e.material))continue;
    const p=positions(e.position),up=facingUp&&upward(e.normal),m=meshes.get(e.name+"/"+e.primitive),source=channel<4?m.A:m.B;
    for(let v=0;v<e.count;v++)if([0,1,2].every(k=>p[v*3+k]>=min[k]&&p[v*3+k]<=max[k])&&(!up||up[v]>.8))values.push(source[v*4+channel%4]/255);
  }
  assert.ok(values.length>=4,"the region contains vertices");
  return mean(values);
}

test("data belongs to the committed model and is complete",()=>{
  assert.equal(meta.modelHash,sha256(model),"cockpit.opt.glb changed: run scripts/bake-surface.mjs again");
  assert.equal(meta.sha256,sha256(bin));assert.equal(meta.bytes,bin.length);
  assert.deepEqual(meta.meshes.map(({name,primitive,count})=>({name,primitive,count})),expected.map(({name,primitive,count})=>({name,primitive,count})));
  assert.equal(meta.vertices,expected.reduce((n,e)=>n+e.count,0));
  let end=0;
  for(const m of meta.meshes)for(const {byteOffset:o,byteLength:n} of [m.surfaceA,m.surfaceB]){assert.ok(o>=end&&o%4===0);end=o+n;}
  assert.ok(end<=bin.length);
  assert.ok(meta.sources.length&&meta.sources.every(s=>/GPL-2\.0/.test(s.licence)));
});
test("stays inside the download and memory budget",()=>{
  assert.ok(bin.length+fs.statSync(at("cockpit.surface.json")).size<1.8*1048576,"download");
  assert.equal(meta.gpuBytes,meta.vertices*8);assert.ok(meta.gpuBytes<5*1048576,"GPU memory");
});
test("values are physically plausible and match the materials table",()=>{
  const allowed=new Set(Object.values(meta.materials).map(m=>[Math.round(m.roughness*255),Math.round(m.metalness*255),m.detailClass].join()));
  for(const m of Object.values(meta.materials)){
    assert.ok(m.roughness>=.08&&m.roughness<=1&&m.detailClass>=0&&m.detailClass<=6);
    if(m.detailClass!==5)assert.equal(m.metalness,0,"only bare metal is metallic");
  }
  for(const m of meshes.values())for(let v=0;v<m.count;v++){
    const o=v*4;assert.ok(allowed.has([m.A[o+2],m.A[o+3],unpackClass(m.B[o+3]).detail].join()));
    const d=Math.hypot(...[0,1,2].map(k=>m.B[o+k]/127.5-1));assert.ok(d>.93&&d<1.07,"unit window direction");
  }
});
test("displays are glass",()=>{
  const screens=expected.filter(e=>/^display/.test(e.material));assert.ok(screens.length>=8);
  for(const e of screens){const m=meshes.get(e.name+"/"+e.primitive);for(let v=0;v<m.count;v++)assert.deepEqual(unpackClass(m.B[v*4+3]),{detail:6,paint:1});}
});
test("printed legends keep an undisturbed non-metallic surface",()=>{
  for(const e of expected)if(/^(fd_glare|fcu2?):mask$/.test(e.material)){
    const m=meshes.get(e.name+"/"+e.primitive);let smooth=0;
    for(let v=0;v<m.count;v++){assert.equal(m.A[v*4+3],0);if([0,6].includes(unpackClass(m.B[v*4+3]).detail))smooth++;}
    assert.equal(smooth,m.count);
  }
});
test("known places: the light falls where it should",()=>{
  const shield=[[-.62,.47,-.6],[-.36,.56,.6]],footwell=[[-.75,-.46,.3],[-.5,-.2,.75]];
  assert.ok(region(0,...footwell,/fd_other|carpet/,true)<region(0,...shield,/fd_leather/,true)-.1,"footwell is more enclosed than the glareshield top");
  assert.ok(region(1,...footwell,/fd_other|carpet/,true)<.04,"no sky in the footwell");
  assert.ok(region(1,...shield,/fd_leather/,true)>.3,"sky above the glareshield");
  // A ledge below the sill and close to the wall cannot see the window above it, only the opposite one.
  const left=region(6,[-.6,.1,.7],[.6,.3,.9],/./,true),right=region(6,[-.6,.1,-.9],[.6,.3,-.7],/./,true);
  assert.ok(left<.35&&right>.65&&Math.abs(left+right-1)<.05,"ledges are lit from the opposite side, alike on both sides: "+[left,right]);
  const ahead=[4,5].map(channel=>region(channel,...shield,/fd_leather/,true));
  assert.ok(ahead[0]<.5&&ahead[1]>.6,"light on the glareshield comes from ahead and above: "+ahead);
  assert.ok(region(4,[-.6,.1,-.7],[-.45,.35,.7],/fd_main/)>.3);
});
test("paint is corrected on the face of the glareshield only, and light covers are grey",()=>{
  let plates=0,covers=0;
  for(const e of expected){
    const p=positions(e.position),m=meshes.get(e.name+"/"+e.primitive);
    for(let v=0;v<e.count;v++){
      const {paint,detail}=unpackClass(m.B[v*4+3]),x=p[v*3],y=p[v*3+1];
      if(paint>1.01){plates++;assert.ok(paint<=2.3&&x>-.41&&x<-.32&&y>.39&&y<.54,"at "+[x,y]);}
      if(paint<.99){covers++;assert.ok(y>.9&&detail===2,"at "+[x,y]);}
    }
  }
  assert.ok(plates>100&&covers>50,[plates,covers].join());
});
test("material rules",()=>{
  const base={texture:"fd_main.png",material:"fd_main:opaque",part:"fd_main",colour:[81,99,122],uv:[.43,.4],size:[.3,.1,.3],centre:[0,1,0]};
  assert.equal(materialOf(base),"panel");
  assert.equal(materialOf({...base,uv:[.16,.84]}),"fastener");
  assert.equal(materialOf({...base,texture:"fd_leather.png",material:"fd_leather:opaque",part:"fd_leather",colour:[33,37,42]}),"leather");
  const button={...base,texture:"fd_buttons.png",material:"fd_buttons:opaque",uv:[.5,.7]};
  assert.equal(materialOf({...button,part:"BeaconLtSwtch",colour:[128,128,128]}),"toggle");
  assert.equal(materialOf({...button,part:"hdg_sel",colour:[128,128,128]}),"knob");
  assert.equal(materialOf({...button,part:"RATManGuard",colour:[128,0,0],uv:[.2,.9]}),"guard");
  assert.equal(materialOf({...base,texture:"fd_glare.png",material:"fd_glare:mask",colour:[255,255,255]}),"legend");
  for(const [r,m,d] of Object.values(MATERIALS))assert.ok(r>0&&r<=1&&m>=0&&m<=1&&Number.isInteger(d));
});
test("the ray tracer agrees with geometry that can be solved by hand",()=>{
  // A wall one metre high reaching to infinity along a floor: a point on the floor at its foot loses half the sky.
  const L=1e4,wall=buildBvh(Float32Array.from([0,0,-L,0,L,0,0,0,L])),hit={front:true};
  assert.ok(trace(wall,1,.5,0,-1,0,0,FAR,hit)&&Math.abs(hit.t-1)<1e-5);
  assert.equal(trace(wall,1,.5,0,1,0,0,FAR,{}),false);
  const near=buildBvh(Float32Array.from([0,0,-9,0,.8,-9,0,.8,9,0,0,-9,0,.8,9,0,0,9])),out=new Float32Array(OUT*2);
  bake({scene:{fixed:near,movers:[]},points:Float32Array.of(.001,0,0,30,0,0),directions:Float32Array.of(0,1,0,0,1,0),movers:Int16Array.of(-1,-1),rays:Uint16Array.of(512,512),from:0,to:2,out});
  assert.ok(Math.abs(out[0]-.5)<.03,"half open at the foot of the wall: "+out[0]);
  assert.ok(out[OUT]>.99,"open far away");
});
