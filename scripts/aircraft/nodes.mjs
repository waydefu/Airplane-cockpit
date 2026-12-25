// SPDX-License-Identifier: GPL-2.0-only
// Writes parts of the aircraft as nodes of a .glb file: triangles split by picture, corners shared and put in an order that
// compresses and draws well. scripts/build-aircraft.mjs makes two such files.
import {FILE_STEP as STEP} from "../../src/aircraft-parts.mjs";
import {toSheet} from "./atlas.mjs";
import {gearOfDoor,surfaceOf} from "./model.mjs";

/**
 * glb: see ../glb.mjs. size: of a sheet in texels. materialOf(triangle): number of its material. shutOf(triangle): the light on
 * the outer skin of a door on a leg when it is shut, three numbers, if it is one.
 */
export function createNodes({glb,MeshoptEncoder,size,materialOf,shutOf}){
  const {gltf}=glb,stats={triangles:0,vertices:0},built=new Map();
  function primitive(list,material,pivot,ranges){
    const position=[],normal=[],uv=[],surface=[],index=[],known=new Map();
    list.sort((a,b)=>a.object<b.object?-1:a.object>b.object?1:0);
    for(const t of list){
      const made=surfaceOf(t),shut=shutOf(t),range=ranges?.at(-1);
      if(ranges)if(range?.object===t.object)range.count++;else ranges.push({object:t.object,start:index.length/3,count:1});
      for(const [corner,c] of t.corners.entries()){
        // Outer skin of a door on a leg: number of the gear and the light when it is shut, see src/outside-material.mjs.
        const s=shut?[made[0],made[1],gearOfDoor(t.object),Math.min(254,Math.round(shut[corner]*255))]:made;
        const at=t.chart?toSheet(t.chart,c.uv):[0,0];
        const v=[...c.p.map((x,k)=>Math.round((x-pivot[k])/STEP)),...c.n.map(x=>Math.round(x*127)),...at.map(x=>Math.round(x/size*65535)),...s],key=v.join();
        let id=known.get(key);
        if(id===undefined){
          id=position.length/4;known.set(key,id);
          position.push(v[0],v[1],v[2],0);normal.push(v[3],v[4],v[5],0);uv.push(v[6],v[7]);surface.push(...v.slice(8));
        }
        index.push(id);
      }
    }
    if(position.some(x=>Math.abs(x)>32767))throw new Error("Part too large for STEP");
    // Neighbouring triangles and vertices one after the other compress and draw better; fixed objects stay in their ranges.
    const order=Uint32Array.from(index);
    for(const {start,count} of ranges||[]){
      const part=order.subarray(start*3,(start+count)*3),own=[...new Set(part)],local=new Map(own.map((v,i)=>[v,i])),list=part.map(v=>local.get(v)),[moved]=MeshoptEncoder.reorderMesh(list,true,true);
      const back=[];own.forEach((v,i)=>{back[moved[i]]=v;});part.set(list.map(v=>back[v]));
    }
    const [remap,count]=MeshoptEncoder.reorderMesh(order,!ranges,true); // rewrites order as well
    const move=(T,data,size)=>{const o=new T(count*size);for(let v=0;v<count;v++)for(let k=0;k<size;k++)o[remap[v]*size+k]=data[v*size+k];return o;};
    stats.triangles+=list.length;stats.vertices+=count;
    return {
      attributes:{
        POSITION:glb.accessor(move(Int16Array,position,4),4,{used:3,bounds:true}),
        NORMAL:glb.accessor(move(Int8Array,normal,4),4,{used:3,normalized:true}),
        TEXCOORD_0:glb.accessor(move(Uint16Array,uv,2),2,{normalized:true}),
        _SURFACE:glb.accessor(move(Uint8Array,surface,4),4,{normalized:true})
      },
      indices:glb.accessor(order,1,{index:true}),material
    };
  }
  /** One node: its triangles are split by picture. Returns the ranges of objects for fixed parts, by picture. */
  function addNode(name,list,pivot,keepRanges){
    const byMaterial=new Map(),primitives=[],ranges={};
    for(const t of list){const m=materialOf(t);if(!byMaterial.has(m))byMaterial.set(m,[]);byMaterial.get(m).push(t);}
    for(const [m,part] of [...byMaterial].sort((a,b)=>a[0]-b[0])){const r=keepRanges?[]:null;primitives.push(primitive(part,m,pivot,r));if(r)ranges[gltf.materials[m].name]=r;}
    gltf.meshes.push({primitives});
    glb.node({name,mesh:gltf.meshes.length-1,translation:pivot.map(x=>+x.toFixed(7)),scale:[STEP,STEP,STEP]});
    return ranges;
  }
  /** The same shape once more, for a part that is `like` another one: the file holds it once. */
  function addTwin(part,list,model){
    const id=model.id,step=list=>list.map(t=>[t.chart,...t.corners.flatMap(c=>c.p)]);
    if(list.length!==model.list.length)throw new Error(part.id+" is not like "+id);
    // Neither list was sorted yet: the triangles come in the order in which the scripts made them, see keepTwins().
    const own=step(list),other=step(model.list),apart=part.pivot.map((x,k)=>x-model.pivot[k]);
    own.forEach((t,i)=>{if(t[0]!==other[i][0]||t.slice(1).some((x,k)=>Math.abs(x-other[i][k+1]-apart[k%3])>STEP))throw new Error(part.id+" is not like "+id);});
    glb.node({name:part.id,mesh:model.mesh,translation:part.pivot.map(x=>+x.toFixed(7)),scale:[STEP,STEP,STEP]});
  }
  return {
    stats,fixed:(name,list,pivot)=>addNode(name,list,pivot,true),
    /** parts: Map of a part to its triangles. */
    parts(parts){
      for(const [part,list] of [...parts].sort((a,b)=>a[0].id<b[0].id?-1:1)){
        const model=built.get(part.like);
        if(model)addTwin(part,list,model);
        else{const order=[...list];addNode(part.id,list,part.pivot,false);built.set(part.id,{id:part.id,pivot:part.pivot,list:order,mesh:gltf.meshes.length-1});}
      }
    }
  };
}
