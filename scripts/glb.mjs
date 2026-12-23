// SPDX-License-Identifier: GPL-2.0-only
// Writes a small subset of glTF 2.0: quantized geometry and KTX2 pictures in one .glb file, packed the way that
// src/model-pack-logic.mjs describes. unpackGlb() in src/ktx2-logic.mjs gives scripts and tests the ordinary kind of file.
import {gzipSync} from "node:zlib";
import {PACKED,octNormal,primitivesOf} from "../src/model-pack-logic.mjs";
import {composeGlb,unpackGlb} from "../src/ktx2-logic.mjs";
const COMPONENT=new Map([[Int8Array,5120],[Uint8Array,5121],[Int16Array,5122],[Uint16Array,5123],[Uint32Array,5125],[Float32Array,5126]]);
const MESHOPT="EXT_meshopt_compression",SHARED=["KHR_mesh_quantization","KHR_texture_basisu",MESHOPT];
const aligned=n=>n+3&~3,bytesOf=a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength);

function writeGlb(gltf,chunks){
  const json=Buffer.from(JSON.stringify(gltf)),pad=aligned(json.length)-json.length,body=Buffer.concat(chunks),head=Buffer.alloc(20),mid=Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(28+json.length+pad+body.length,8);
  head.writeUInt32LE(json.length+pad,12);head.writeUInt32LE(0x4e4f534a,16);
  mid.writeUInt32LE(body.length,0);mid.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([head,json,Buffer.alloc(pad,32),mid,body]);
}
/** Bytes one after the other, each on a multiple of four. */
function row(){
  const chunks=[];let length=0;
  return {chunks,get length(){return length;},add(bytes){
    const at=length;chunks.push(Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength));length+=bytes.length;
    const pad=aligned(length)-length;if(pad){chunks.push(Buffer.alloc(pad));length+=pad;}
    return at;
  }};
}

/**
 * Attributes given to accessor() may be stored in fewer numbers than the GPU gets. step: whole multiples of `step` in an
 * Int32Array become floats. oct: x,y of an octahedral normal, 8 bits each, become three numbers.
 */
export function createGlb({MeshoptEncoder,generator,copyright}){
  const pictures=[],vertexData=new Map(),triangleLists=new Map();
  const gltf={
    asset:{version:"2.0",generator,...(copyright?{copyright}:{})},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],textures:[],images:[],
    accessors:[],bufferViews:[],buffers:[],extensionsUsed:SHARED,extensionsRequired:SHARED
  };
  /** What the GPU gets, as plain typed array. */
  function shown({array,size,step,oct}){
    if(step)return Float32Array.from(array,v=>v*step);
    if(!oct)return array;
    const count=array.length/2,out=new Int8Array(count*size);for(let i=0;i<count;i++)octNormal(array[i*2],array[i*2+1],out,i*size);return out;
  }
  // `size` numbers are stored per entry, of which `used` count; the rest is padding to four bytes.
  function accessor(array,size,{normalized=false,index=false,used=size,bounds=false,step=0,oct=false}={}){
    const final=index?array:shown({array,size,step,oct}),count=final.length/size,stride=size*final.BYTES_PER_ELEMENT,view=gltf.bufferViews.length,id=gltf.accessors.length;
    gltf.bufferViews.push({buffer:0,byteOffset:0,byteLength:final.byteLength,...(index?{target:34963}:{byteStride:stride,target:34962})});
    if(index)triangleLists.set(view,{count,stride,data:MeshoptEncoder.encodeGltfBuffer(bytesOf(array),count,stride,"TRIANGLES")});
    else vertexData.set(id,{array,size,used:oct?2:used,step,oct,count,stride,final});
    const entry={bufferView:view,componentType:COMPONENT.get(final.constructor),count,type:["SCALAR","VEC2","VEC3","VEC4"][used-1],...(normalized?{normalized}:{})};
    if(bounds){entry.min=[];entry.max=[];for(let k=0;k<3;k++){let a=1e9,b=-1e9;for(let i=k;i<final.length;i+=size){a=Math.min(a,final[i]);b=Math.max(b,final[i]);}entry.min.push(a);entry.max.push(b);}}
    return gltf.accessors.push(entry)-1;
  }
  /** Resolves to the finished file. */
  async function finish(){
    const list=primitivesOf(gltf).map(p=>({p,count:gltf.accessors[p.attributes.POSITION].count})),vertices=list.reduce((n,x)=>n+x.count,0);
    // ---- how many vertices back the same place was used last
    const back=new Uint8Array(vertices);let first=0;
    for(const {p,count} of list){
      const {array,size}=vertexData.get(p.attributes.POSITION),last=new Map();
      for(let i=0;i<count;i++){const key=array[i*size]+","+array[i*size+1]+","+array[i*size+2],n=i-(last.get(key)??-999);if(n<256)back[first+i]=n;last.set(key,i);}
      first+=count;
    }
    // ---- one stream per attribute and component type
    const kinds=new Map();
    for(const {p} of list)for(const [name,id] of Object.entries(p.attributes)){
      const {used,step,oct,final}=vertexData.get(id),type=COMPONENT.get(final.constructor),key=name+type,bytes=step?3:oct?1:final.BYTES_PER_ELEMENT;
      if(kinds.has(key)){if(kinds.get(key).step!==(step||undefined))throw new Error(name+": all parts need the same step");continue;}
      kinds.set(key,{name,type,used,bytes,...(step?{step}:{}),...(oct?{oct}:{})});
    }
    function encode({name,type,used,bytes},near){
      const planes=Array.from({length:used},()=>Array.from({length:bytes},()=>[])),position=name==="POSITION";let first=0;
      for(const {p,count} of list){
        const id=p.attributes[name];
        if(gltf.accessors[id]?.componentType===type){
          const {array,size,oct}=vertexData.get(id),width=oct?2:size,wrap=bytes===3?0:32-bytes*8;
          for(let c=0;c<used;c++)for(let i=0;i<count;i++){
            const same=back[first+i];if(position&&same)continue;
            let d=array[i*width+c]-(near&&same?array[(i-same)*width+c]:i?array[(i-1)*width+c]:0);
            if(wrap)d=d<<wrap>>wrap;else if(Math.abs(d)>=1<<23)throw new Error(name+": numbers too far apart");
            const z=d<<1^d>>31;for(let b=0;b<bytes;b++)planes[c][b].push(z>>>b*8&255);
          }
        }
        first+=count;
      }
      return Buffer.concat(planes.flat().map(x=>Buffer.from(x)));
    }
    const size=b=>gzipSync(b,{level:9}).length,attributes=[],streams=[];
    for(const kind of [...kinds.values()].sort((a,b)=>(b.name==="POSITION")-(a.name==="POSITION"))){
      const plain=encode(kind,false),near=kind.name==="POSITION"?plain:encode(kind,true),better=size(near)<size(plain);
      attributes.push({...kind,...(better?{near:true}:{})});streams.push(better?near:plain);
    }
    // ---- what the unpacked file looks like
    const store=row();let unpacked=0; // the triangle lists would lie in a second, imaginary buffer
    for(const {p} of list)for(const id of Object.values(p.attributes))gltf.bufferViews[gltf.accessors[id].bufferView].byteOffset=store.add(bytesOf(vertexData.get(id).final));
    for(const [view,{count,stride,data}] of triangleLists){
      Object.assign(gltf.bufferViews[view],{buffer:1,byteOffset:unpacked,
        extensions:{[MESHOPT]:{buffer:0,byteOffset:store.add(data),byteLength:data.length,byteStride:stride,count,mode:"TRIANGLES"}}});
      unpacked+=aligned(count*stride);streams.push(data);
    }
    gltf.buffers=[{byteLength:store.length},{byteLength:unpacked,extensions:{[MESHOPT]:{fallback:true}}}];
    gltf.images.forEach((image,i)=>{gltf.bufferViews.push({buffer:0,byteOffset:0,byteLength:pictures[i].length});image.bufferView=gltf.bufferViews.length-1;});
    const text=Buffer.from(JSON.stringify({gltf,attributes,vertices})),begin=Buffer.alloc(4);begin.writeUInt32LE(text.length);
    const packed=gzipSync(Buffer.concat([begin,text,back,...streams]),{level:9}),file=row();
    const outer={asset:gltf.asset,extensionsUsed:[PACKED],extensionsRequired:[PACKED],extensions:{[PACKED]:{bufferView:0}},
      bufferViews:[{buffer:0,byteOffset:file.add(packed),byteLength:packed.length}],images:gltf.images.map(({name,mimeType},i)=>({name,mimeType,bufferView:i+1}))};
    for(const ktx2 of pictures)outer.bufferViews.push({buffer:0,byteOffset:file.add(ktx2),byteLength:ktx2.length});
    outer.buffers=[{byteLength:file.length}];
    const out=writeGlb(outer,file.chunks),expected=composeGlb({json:gltf,length:store.length,write:target=>target.set(Buffer.concat(store.chunks))},pictures);
    if(Buffer.compare(await unpackGlb(out),expected))throw new Error("The packed model does not unpack to the same content");
    return out;
  }
  return {
    gltf,accessor,finish,
    texture(ktx2,name){
      pictures.push(ktx2);gltf.images.push({name,mimeType:"image/ktx2"});
      return gltf.textures.push({extensions:{KHR_texture_basisu:{source:gltf.images.length-1}}})-1;
    },
    node(node){gltf.nodes.push(node);gltf.scenes[0].nodes.push(gltf.nodes.length-1);}
  };
}
