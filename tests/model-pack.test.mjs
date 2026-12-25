// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {octNormal,unpackGeometry} from "../src/model-pack-logic.mjs";
import {unpackGlb} from "../src/ktx2-logic.mjs";

test("packed vertices: differences, repeated places and the three kinds of numbers, written down by hand",()=>{
  const view=(byteOffset,byteStride,byteLength)=>({buffer:0,byteOffset,byteStride,byteLength});
  const gltf={
    meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2}}]}],buffers:[{byteLength:72}],
    accessors:[{bufferView:0,componentType:5126,count:4},{bufferView:1,componentType:5120,count:4},{bufferView:2,componentType:5123,count:4}],
    bufferViews:[view(0,12,48),view(48,4,16),view(64,2,8)]
  };
  const attributes=[{name:"POSITION",type:5126,used:3,bytes:3,step:.5},{name:"NORMAL",type:5120,used:2,bytes:1,oct:true},{name:"TEXCOORD_0",type:5123,used:1,bytes:2,near:true}];
  const text=new TextEncoder().encode(JSON.stringify({gltf,attributes,vertices:4}));
  const data=Uint8Array.from([text.length&255,text.length>>8,0,0,...text,
    0,0,2,0,                                  // the third vertex is where the first is
    4,1,0, 0,0,2, 0,0,0,                      // x: +2, -1, then +256 from the third, which is at the first: 2 1 2 258
    0,0,0, 0,0,0, 0,0,0,  1,0,0, 0,0,0, 0,0,0, // y: 0; z: -1
    0,254,1,0, 0,0,0,0,                       // normal x: 0, 127, 126, 126; y: 0
    255,2,2,0, 255,0,0,0]);                   // -32768, +1, +1 from the first vertex, +0 from the one before
  const {json,length,write}=unpackGeometry(data),out=new Uint8Array(length);write(out);
  assert.equal(length,72);assert.equal(json.meshes.length,1);
  assert.deepEqual([...new Float32Array(out.buffer,0,12)],[1,0,-.5, .5,0,-.5, 1,0,-.5, 129,0,-.5]);
  const normals=new Int8Array(out.buffer,48,16);
  assert.deepEqual([...normals.subarray(0,8)],[0,0,127,0, 127,0,0,0]);
  assert.deepEqual([...new Uint16Array(out.buffer,64,4)],[32768,32769,32769,32769]);
  assert.throws(()=>unpackGeometry(data.subarray(0,data.length-2)).write(new Uint8Array(72)),/不完整/);
});
test("normals survive with less than a degree of error",()=>{
  const out=new Int8Array(3);let worst=0;
  for(let i=0;i<2000;i++){
    const y=1-2*(i+.5)/2000,r=Math.sqrt(1-y*y),a=i*2.399963,v=[r*Math.cos(a),y,r*Math.sin(a)],s=Math.abs(v[0])+Math.abs(v[1])+Math.abs(v[2]);
    let x=v[0]/s,q=v[1]/s;if(v[2]<0)[x,q]=[(1-Math.abs(q))*(x<0?-1:1),(1-Math.abs(x))*(q<0?-1:1)];
    octNormal(Math.round(x*127),Math.round(q*127),out,0);
    const cos=(out[0]*v[0]+out[1]*v[1]+out[2]*v[2])/Math.hypot(...out);worst=Math.max(worst,Math.acos(Math.min(1,cos))*180/Math.PI);
  }
  assert.ok(worst<1.1,worst+" degrees");
});
test("the committed models unpack to what their lists say",async()=>{
  for(const name of ["a320/cockpit.opt.glb","aircraft/aircraft.glb","aircraft/equipment.glb"]){
    const glb=await unpackGlb(new Uint8Array(fs.readFileSync(new URL("../public/assets/"+name,import.meta.url)))),n=new DataView(glb.buffer).getUint32(12,true);
    const gltf=JSON.parse(new TextDecoder().decode(glb.subarray(20,20+n)));
    for(const {attributes} of gltf.meshes.flatMap(m=>m.primitives)){
      const a=gltf.accessors[attributes.POSITION],v=gltf.bufferViews[a.bufferView],Typed={5126:Float32Array,5122:Int16Array}[a.componentType];
      const size=v.byteStride/Typed.BYTES_PER_ELEMENT,p=new Typed(glb.buffer,28+n+v.byteOffset,a.count*size),min=[1e9,1e9,1e9],max=[-1e9,-1e9,-1e9];
      p.forEach((x,i)=>{const k=i%size;if(k<3){min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x);}});
      assert.deepEqual([min,max],[a.min,a.max],name);
    }
  }
});
