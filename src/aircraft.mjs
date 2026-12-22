// SPDX-License-Identifier: GPL-2.0-only
// The aircraft as seen from outside. All parts that share a picture are one draw call (THREE.BatchedMesh); each part
// keeps its own matrix. aircraft-parts.mjs says what moves, aircraft-logic.mjs when, scripts/build-aircraft.mjs makes
// the model.
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {KTX2Loader} from "three/addons/loaders/KTX2Loader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {createMotion} from "./aircraft-logic.mjs";
import {createAircraftLights,GLASS_TINT} from "./aircraft-lights.mjs";
import {nameOfFixed} from "./aircraft-names.mjs";
import {createOutsideMaterial,createShadowMaterial} from "./outside-material.mjs";
import {download,readList,PRIORITY} from "./download.mjs";

const FOLDER=new URL("../public/assets/aircraft/",import.meta.url);
const ANISOTROPY={low:2,medium:4,high:8};
/** Attribute names in our material, by their names in the file. */
const ATTRIBUTES={position:"position",normal:"normal",uv:"uv",_surface:"surface"};

/** Whole four-byte entries of the file, padding included: the GPU wants them aligned. */
function plainGeometry(source){
  const out=new THREE.BufferGeometry();
  for(const [name,own] of Object.entries(ATTRIBUTES)){
    const a=source.getAttribute(name),array=a.isInterleavedBufferAttribute?a.data.array:a.array;
    out.setAttribute(own,new THREE.BufferAttribute(array,array.length/a.count,a.normalized));
  }
  out.setIndex(source.index);
  return out;
}

export function createAircraft({renderer,tier="medium",uniforms}){
  const calm=!!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const object=new THREE.Group();object.name="aircraft";
  const motion=createMotion({calm}),lights=createAircraftLights({uniforms,calm}),shadow=createShadowMaterial();
  object.add(lights.object);
  const batches=[],instances=new Map(),textures=[]; // instances: part id -> [{mesh, id}]
  const matrix=new THREE.Matrix4(),turn=new THREE.Matrix4(),axis=new THREE.Vector3(),unit=new THREE.Vector3();
  let ready=false,disposed=false,bytes=0,scale=1;

  function build(gltf,meta){
    const byMaterial=new Map();gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(mesh=>{
      if(!mesh.isMesh)return;
      // A node with several pictures arrives as a group of meshes that carries the name.
      const name=mesh.parent.name&&mesh.parent!==gltf.scene?mesh.parent.name:mesh.name,key=mesh.material.name;
      if(!byMaterial.has(key))byMaterial.set(key,{map:mesh.material.map,list:[]});
      byMaterial.get(key).list.push({name,mesh});
    });
    for(const [key,{map,list}] of [...byMaterial].sort((a,b)=>a[0]<b[0]?-1:1)){
      const glass=key==="glass",material=createOutsideMaterial({
        map,occlusion:map?"alpha":false,surface:true,lamps:lights.lamps,spots:glass?null:lights.spots,tint:new THREE.Color().setScalar(glass?GLASS_TINT:1)
      },uniforms);
      if(map){map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),ANISOTROPY[tier]);textures.push(map);}
      const geometries=list.map(x=>plainGeometry(x.mesh.geometry)),count=f=>geometries.reduce((s,g)=>s+f(g),0);
      const batch=new THREE.BatchedMesh(list.length,count(g=>g.attributes.position.count),count(g=>g.index.count),material);
      batch.name="aircraft:"+key;batch.sortObjects=false;batch.castShadow=true;batch.userData={shadowMaterial:shadow,entries:[]};
      list.forEach(({name,mesh},i)=>{
        const geometry=batch.addGeometry(geometries[i]),id=batch.addInstance(geometry),part=motion.parts.find(p=>p.id===name);
        scale=mesh.matrixWorld.elements[0];batch.setMatrixAt(id,mesh.matrixWorld);
        batch.userData.entries[id]={part,ranges:part?null:meta.ranges[key],start:batch.getGeometryRangeAt(geometry).start/3};
        if(part){if(!instances.has(part))instances.set(part,[]);instances.get(part).push({mesh:batch,id});}
        mesh.geometry.dispose();
      });
      batch.computeBoundingSphere();batch.boundingSphere.radius+=3; // room for open doors and flaps
      batches.push(batch);object.add(batch);
    }
  }
  function place(){
    motion.parts.forEach((part,i)=>{
      const list=instances.get(part);if(!list)return;
      const pose=motion.poses[i],visible=motion.visible(part);
      // Turned about an axis through the pivot, which is the origin of the node.
      matrix.makeRotationAxis(axis.fromArray(part.axis),pose.angle*Math.PI/180).scale(unit.setScalar(scale));
      matrix.setPosition(part.pivot[0]+pose.x,part.pivot[1]+pose.y,part.pivot[2]+pose.z);
      for(const {mesh,id} of list){
        mesh.getMatrixAt(id,turn);if(!turn.equals(matrix))mesh.setMatrixAt(id,matrix);
        if(mesh.getVisibleAt(id)!==visible)mesh.setVisibleAt(id,visible);
      }
    });
  }
  return {
    object,uniforms,
    get bytes(){return bytes;},
    get ready(){return ready;},
    /** True while something other than fans and wipers moves; the shadow is drawn anew once it stops. */
    get moving(){return motion.moving;},
    async load({signal,onProgress}={}){
      const meta=await readList(new URL("aircraft.json",FOLDER),signal);bytes=meta.bytes;
      const data=await download(new URL("aircraft.glb",FOLDER),{bytes:meta.bytes,sha256:meta.sha256,what:"機外模型",priority:PRIORITY.outside,signal,onProgress});
      const ktx2=new KTX2Loader().setTranscoderPath(new URL("libs/basis/",import.meta.resolve("three/addons/")).href).setWorkerLimit(2).detectSupport(renderer);
      try{
        await ktx2.init();
        const gltf=await new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer,"");
        if(disposed||signal?.aborted){gltf.scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();});throw new DOMException("aborted","AbortError");}
        build(gltf,meta);place();ready=true;
      }finally{ktx2.dispose();}
    },
    setState(state){motion.setState(state);lights.setState(state);},
    /** dt in seconds, height of the picture in pixels. True if a new picture is needed. */
    update(dt,height){
      const moved=motion.update(dt);if(moved&&ready)place();
      return lights.update(dt,height)||moved;
    },
    relight(){lights.relight();},
    setTier(id){tier=id;for(const t of textures){t.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),ANISOTROPY[id]);t.needsUpdate=true;}},
    pick(raycaster){
      const hits=[];for(const b of batches)b.raycast(raycaster,hits);
      if(!hits.length)return null;
      const hit=hits.reduce((a,b)=>b.distance<a.distance?b:a),entry=hit.object.userData.entries[hit.batchId];
      if(entry.part)return {distance:hit.distance,name:entry.part.name,text:entry.part.text,door:entry.part.door};
      const at=hit.faceIndex-entry.start,range=entry.ranges.find(r=>at>=r.start&&at<r.start+r.count);
      return {distance:hit.distance,...nameOfFixed(range.object,hit.point)};
    },
    dispose(){
      disposed=true;ready=false;
      for(const b of batches){b.dispose();b.material.dispose();object.remove(b);}
      for(const t of textures)t.dispose();
      lights.dispose();shadow.dispose();batches.length=textures.length=0;instances.clear();
    }
  };
}
