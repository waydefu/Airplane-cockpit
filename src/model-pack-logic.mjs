// SPDX-License-Identifier: GPL-2.0-only
// Our models travel as a GLB file whose geometry is packed; this makes an ordinary GLB of it again. scripts/glb.mjs packs.
// Works in the page and in Node, without three.js.
//
// The packed file is a valid GLB container: a list of the pictures, then as first buffer view gzip data, then the pictures.
// The gzip data holds: length of the JSON text (u32), {gltf, attributes, vertices} as JSON, and byte streams:
//   1. one byte per vertex of all primitives in order: how many vertices back the same place was used before, or 0
//   2. for each entry of `attributes` {name, type, used, bytes, near, step, oct}, for each of its `used` numbers, for each of
//      its `bytes` from low to high: one byte per vertex of every primitive that has this attribute in this component type
//   3. the triangle lists as they are (EXT_meshopt_compression)
// A number is stored as difference, zigzag coded, from the vertex at the same place if there is one (near) or else from
// the vertex before. Positions that repeat an earlier place take no room at all. step: the numbers are multiples of this,
// written as float; oct: two numbers of an octahedral normal, written as three.
export const PACKED="A320COCKPIT_packed_geometry";

export const gunzip=async bytes=>new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
/** Octahedral normal of 8 bits (x,y: -127..127) as three numbers -127..127 at out[at]. */
export function octNormal(x,y,out,at){
  const z=127-Math.abs(x)-Math.abs(y),t=Math.min(z,0);x+=x>=0?t:-t;y+=y>=0?t:-t;
  const scale=127/Math.hypot(x,y,z);out[at]=Math.round(x*scale);out[at+1]=Math.round(y*scale);out[at+2]=Math.round(z*scale);
}
/** Primitives of a glTF file in the order in which their vertices are packed. */
export const primitivesOf=gltf=>gltf.meshes.flatMap(m=>m.primitives);

// The loops over all vertices are functions of their own, each for one kind of array: half a million vertices have to be
// ready while somebody is waiting.
/** Undoes the differences of one number per vertex. Returns how far the byte planes have been read. */
function addUp(low,middle,high,read,back,near,skip,out){
  let last=0;
  for(let i=0;i<out.length;i++){
    const same=back[i];
    if(skip&&same)last=out[i-same];
    else{const z=low[read]|middle[read]<<8|high[read]<<16;read++;last=(near&&same?out[i-same]:last)+(z>>>1^-(z&1))|0;}
    out[i]=last;
  }
  return read;
}
function putFloats(from,step,out,at,size){for(let i=0;i<from.length;i++,at+=size)out[at]=from[i]*step;}
function putBytes(from,out,at,size){for(let i=0;i<from.length;i++,at+=size)out[at]=from[i];}
function putShorts(from,out,at,size){for(let i=0;i<from.length;i++,at+=size)out[at]=from[i];}
let normals=null; // every one there is, four bytes each
function putNormals(x,y,out){
  if(!normals){const all=new Int8Array(65536*4);for(let i=0;i<65536;i++)octNormal(i<<24>>24,i<<16>>24,all,i*4);normals=new Uint32Array(all.buffer);}
  for(let i=0;i<x.length;i++)out[i]=normals[x[i]&255|(y[i]&255)<<8];
}

/**
 * data: the unzipped geometry. Returns {json, length, write(target)}: an ordinary glTF description whose buffer 0 begins with
 * `length` bytes of geometry, which write() puts into target. The buffer views of the pictures still have to be placed.
 */
export function unpackGeometry(data){
  const textEnd=4+new DataView(data.buffer,data.byteOffset,data.byteLength).getUint32(0,true);
  const {gltf,attributes,vertices}=JSON.parse(new TextDecoder().decode(data.subarray(4,textEnd)));
  const length=gltf.buffers[0].byteLength;
  function write(target){
    let at=textEnd,first=0,most=0,places=0;
    const take=n=>{const part=data.subarray(at,at+=n);if(part.length!==n)throw new Error("模型的外形資料不完整");return part;};
    const back=take(vertices);for(let i=0;i<vertices;i++)if(!back[i])places++;
    const list=primitivesOf(gltf).map(p=>{const {count}=gltf.accessors[p.attributes.POSITION];most=Math.max(most,count);return {p,count,back:back.subarray(first,first+=count)};});
    const scratch=[0,1,2,3].map(()=>new Int32Array(most));
    for(const {name,type,used,bytes,near=false,step,oct} of attributes){
      const position=name==="POSITION",has=list.filter(({p})=>gltf.accessors[p.attributes[name]]?.componentType===type);
      const stored=position?places:has.reduce((n,{count})=>n+count,0),none=new Uint8Array(bytes<3?stored:0);
      const planes=Array.from({length:used},()=>[0,1,2].map(b=>b<bytes?take(stored):none));let read=0;
      for(const {p,count,back} of has){
        const {byteOffset,byteStride}=gltf.bufferViews[gltf.accessors[p.attributes[name]].bufferView],values=scratch.map(a=>a.subarray(0,count));
        const array=Typed=>new Typed(target.buffer,target.byteOffset+byteOffset,count*byteStride/Typed.BYTES_PER_ELEMENT);
        const ends=planes.map((plane,c)=>addUp(...plane,read,back,near,position,values[c]));read=ends[0];
        if(oct)putNormals(values[0],values[1],array(Uint32Array));
        else for(let c=0;c<used;c++){ // numbers wrap around to the size of their type
          if(step)putFloats(values[c],step,array(Float32Array),c,byteStride/4);
          else if(bytes===2)putShorts(values[c],array(Uint16Array),c,byteStride/2);
          else putBytes(values[c],array(Uint8Array),c,byteStride);
        }
      }
    }
    for(const view of gltf.bufferViews){
      const packed=view.extensions?.EXT_meshopt_compression;if(packed)target.set(take(packed.byteLength),packed.byteOffset);
    }
  }
  return {json:gltf,length,write};
}
