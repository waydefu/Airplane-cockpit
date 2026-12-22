// SPDX-License-Identifier: GPL-2.0-only
// Writes a small subset of glTF 2.0: quantized, meshopt-compressed geometry and KTX2 pictures in one .glb file.
const COMPONENT=new Map([[Int8Array,5120],[Uint8Array,5121],[Int16Array,5122],[Uint16Array,5123],[Uint32Array,5125]]);

export function createGlb({MeshoptEncoder,generator}){
  const chunks=[];let offset=0,raw=0;
  const gltf={
    asset:{version:"2.0",generator},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],textures:[],images:[],
    accessors:[],bufferViews:[],buffers:[],
    extensionsUsed:["KHR_mesh_quantization","KHR_texture_basisu","EXT_meshopt_compression"],
    extensionsRequired:["KHR_mesh_quantization","KHR_texture_basisu","EXT_meshopt_compression"]
  };
  function append(bytes){
    const at=offset;chunks.push(Buffer.from(bytes));offset+=bytes.length;
    const pad=(4-offset%4)%4;if(pad){chunks.push(Buffer.alloc(pad));offset+=pad;}
    return at;
  }
  // `size` numbers are stored per entry, of which `used` count; the rest is padding to four bytes.
  function accessor(array,size,{normalized=false,index=false,used=size,bounds=false}={}){
    const stride=size*array.BYTES_PER_ELEMENT,count=array.length/size,bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    const mode=index?"TRIANGLES":"ATTRIBUTES",packed=MeshoptEncoder.encodeGltfBuffer(bytes,count,stride,mode);
    const rawOffset=raw;raw+=bytes.length+(4-bytes.length%4)%4;
    gltf.bufferViews.push({
      buffer:1,byteOffset:rawOffset,byteLength:bytes.length,...(index?{target:34963}:{byteStride:stride,target:34962}),
      extensions:{EXT_meshopt_compression:{buffer:0,byteOffset:append(packed),byteLength:packed.length,byteStride:stride,count,mode}}
    });
    const entry={bufferView:gltf.bufferViews.length-1,componentType:COMPONENT.get(array.constructor),count,type:["SCALAR","VEC2","VEC3","VEC4"][used-1],...(normalized?{normalized}:{})};
    if(bounds){entry.min=[];entry.max=[];for(let k=0;k<3;k++){let a=1e9,b=-1e9;for(let i=k;i<array.length;i+=size){a=Math.min(a,array[i]);b=Math.max(b,array[i]);}entry.min.push(a);entry.max.push(b);}}
    return gltf.accessors.push(entry)-1;
  }
  return {
    gltf,accessor,
    texture(ktx2,name){
      gltf.bufferViews.push({buffer:0,byteOffset:append(ktx2),byteLength:ktx2.length});
      gltf.images.push({name,mimeType:"image/ktx2",bufferView:gltf.bufferViews.length-1});
      return gltf.textures.push({extensions:{KHR_texture_basisu:{source:gltf.images.length-1}}})-1;
    },
    node(node){gltf.nodes.push(node);gltf.scenes[0].nodes.push(gltf.nodes.length-1);},
    finish(){
      gltf.buffers=[{byteLength:offset},{byteLength:raw,extensions:{EXT_meshopt_compression:{fallback:true}}}];
      const json=Buffer.from(JSON.stringify(gltf)),pad=(4-json.length%4)%4,body=Buffer.concat(chunks),head=Buffer.alloc(20),mid=Buffer.alloc(8);
      head.writeUInt32LE(0x46546c67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(28+json.length+pad+body.length,8);
      head.writeUInt32LE(json.length+pad,12);head.writeUInt32LE(0x4e4f534a,16);
      mid.writeUInt32LE(body.length,0);mid.writeUInt32LE(0x004e4942,4);
      return Buffer.concat([head,json,Buffer.alloc(pad,32),mid,body]);
    }
  };
}
