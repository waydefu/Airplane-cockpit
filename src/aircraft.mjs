// SPDX-License-Identifier: GPL-2.0-only
// The aircraft as seen from outside. All parts that share a picture are one draw call (THREE.BatchedMesh); each part
// keeps its own matrix. aircraft-parts.mjs says what moves and where to, aircraft-logic.mjs when,
// scripts/build-aircraft.mjs makes the model.
import * as THREE from "three";
import {createMotion} from "./aircraft-logic.mjs";
import {createEquipment,LATER} from "./aircraft-equipment.mjs";
import {createPlaces} from "./aircraft-parts.mjs";
import {createAircraftLights,seenFromOutside,GLASS_TINT} from "./aircraft-lights.mjs";
import {darkness} from "./lamp-stars-logic.mjs";
import {LAMP} from "./aircraft-lamps.mjs";
import {createCockpitGlass} from "./cockpit-glass.mjs";
import {withCabinWindows} from "./cabin-windows.mjs";
import {writeBlinds} from "./cabin-windows-logic.mjs";
import {nameOfFixed} from "./aircraft-names.mjs";
import {createOutsideMaterial,createShadowMaterial} from "./outside-material.mjs";
import {POLISHED,TUBE_FROM} from "./outside-shine-logic.mjs";
import {download,readList,PRIORITY} from "./download.mjs";
import {pixelsOnGpu,setAnisotropy} from "./gpu-only.mjs";
import {picturesOf} from "./picture-levels.mjs";

const FOLDER=new URL("../public/assets/aircraft/",import.meta.url);
const CLEAR=.05; // share of what is behind it that the clear cover of a wing tip lamp hides
const ANISOTROPY={low:2,medium:4,high:8};
const MOST=256; // instances in one batch, for the texture with their places at rest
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

/** Corners in metres of the triangles of one fixed object. */
function cornersOf(mesh,{start,count}){
  const {position}=mesh.geometry.attributes,{index}=mesh.geometry,p=new THREE.Vector3();
  return Array.from({length:count*3},(_,i)=>p.fromBufferAttribute(position,index.getX(start*3+i)).applyMatrix4(mesh.matrixWorld).toArray());
}

/** Says at each cabin window how far its blind is down, see cabin-windows.mjs. */
function drawBlinds(mesh){
  const {position,_surface:surface}=mesh.geometry.attributes,p=new THREE.Vector3();
  writeBlinds(position.count,i=>p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).toArray(),
    i=>Math.round(surface.getZ(i)*255)===LAMP.cabin,(i,byte)=>surface.setW(i,byte/255));
}
/** Chrome and bare metal, see POLISHED. name: of the mesh; ranges: the fixed objects in it, or null for a part that moves. */
function polish(mesh,name,ranges){
  const {_surface:surface,position}=mesh.geometry.attributes,{index}=mesh.geometry,p=new THREE.Vector3();
  for(const [names,rough,metal] of POLISHED){
    const shine=i=>{surface.setX(i,rough);surface.setY(i,metal);};
    if(ranges)for(const {start,count} of ranges.filter(r=>names.test(r.object)))for(let i=start*3;i<(start+count)*3;i++)shine(index.getX(i));
    else if(names.test(name)){
      const up=i=>p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).y;
      for(let i=0;i<index.count;i+=3){
        const three=[0,1,2].map(k=>index.getX(i+k)),high=three.map(up);
        if(Math.max(...high)-Math.min(...high)>TUBE_FROM)three.forEach(shine);
      }
    }
  }
}
/** pictures: see textures.mjs. mirror: of the environment, what the windows of the flight deck show of it. ship: where the aircraft is, see viewer-pose.mjs. progress: see progress-logic.mjs. */
export function createAircraft({renderer,tier="medium",uniforms,pictures,mirror,ship,progress,stars}){
  const calm=!!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const object=new THREE.Group();object.name="aircraft";object.matrixAutoUpdate=false;
  const motion=createMotion({calm}),lights=createAircraftLights({uniforms,stars,calm}),deck=createCockpitGlass({mirror,toShip:ship?.toShip,lamp:LAMP.cockpit,tier}),shadow=createShadowMaterial();
  const batches=[],instances=new Map(),textures=[]; // instances: part id -> [{mesh, id}]
  const matrix=new THREE.Matrix4(),places=createPlaces(),gearShut=new THREE.Vector3(),eye=new THREE.Vector3(),spot=[0,0,0];
  let ready=false,disposed=false,bytes=0,scale=1,equipment=null,arrived=0; // arrived: updates left in which new parts count as moving, so that the shadow is drawn anew

  /** One pixel for each instance of a batch, see restPlaces in outside-material.mjs. */
  const createPlacesAtRest=()=>{const t=new THREE.DataTexture(new Float32Array(4*MOST),MOST,1,THREE.RGBAFormat,THREE.FloatType);t.needsUpdate=true;return t;};
  /** An empty batch for everything of the main file that shares a picture. */
  function createBatch(key,map){
    const glass=key==="glass",clear=key==="clear",rest=map&&createPlacesAtRest(),material=createOutsideMaterial({
      map,occlusion:map?"alpha":false,surface:true,gearShut:map?gearShut:null,lamps:lights.lamps,spots:glass||clear?null:lights.spots,special:glass?withCabinWindows(deck.special,LAMP.cabin):null,
      tint:new THREE.Color().setScalar(glass?GLASS_TINT:1),glass:clear&&CLEAR,shine:!glass&&!clear,restPlaces:rest,rivets:tier==="high"
    },uniforms);
    if(map){map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),ANISOTROPY[tier]);pixelsOnGpu(map);textures.push(map);}
    const batch=new THREE.BatchedMesh(0,0,0,material);
    batch.name="aircraft:"+key;batch.sortObjects=false;batch.castShadow=!clear;batch.userData={shadowMaterial:shadow,rest,entries:[],vertices:0,indices:0};
    batches.push(batch);object.add(batch);return batch;
  }
  /** Puts the parts of a file into the batches. meta: of the main file; null for the equipment, which joins them later without a draw call of its own. */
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
      const batch=meta?createBatch(key,map):batches.find(b=>b.name==="aircraft:"+key);if(!batch)throw new Error("沒有圖片 "+key);
      if(key==="glass"){deck.setPanes(cornersOf(list[0].mesh,meta.ranges.glass.find(r=>r.object==="Windsheild")));drawBlinds(list[0].mesh);}
      if(tier!=="low")for(const {name,mesh} of list)if(motion.parts.some(p=>p.id===name))polish(mesh,name,null);else if(meta?.ranges[key])polish(mesh,name,meta.ranges[key]);
      // Two parts may have one shape, as what hangs on both engines: it is on the GPU once.
      const shapes=new Map();for(const {mesh} of list)if(!shapes.has(mesh.geometry))shapes.set(mesh.geometry,{plain:plainGeometry(mesh.geometry),id:-1});
      const count=f=>[...shapes.values()].reduce((s,{plain})=>s+f(plain),0);
      const size=batch.userData;size.vertices+=count(g=>g.attributes.position.count);size.indices+=count(g=>g.index.count);
      batch.setInstanceCount(batch.instanceCount+list.length);batch.setGeometrySize(size.vertices,size.indices);
      for(const shape of shapes.values())shape.id=batch.addGeometry(shape.plain);
      list.forEach(({name,mesh})=>{
        const geometry=shapes.get(mesh.geometry).id,id=batch.addInstance(geometry),part=motion.parts.find(p=>p.id===name);
        scale=mesh.matrixWorld.elements[0];batch.setMatrixAt(id,mesh.matrixWorld);
        if(size.rest){if(id>=MOST)throw new Error("too many parts");size.rest.image.data.set([...mesh.matrixWorld.elements.slice(12,15),scale],4*id);size.rest.needsUpdate=true;}
        batch.userData.entries[id]={part,ranges:part?null:meta?.ranges[key],start:batch.getGeometryRangeAt(geometry).start/3};
        if(part){if(!instances.has(part))instances.set(part,[]);instances.get(part).push({mesh:batch,id});}
      });
      for(const shape of shapes.keys())shape.dispose();
      if(meta){batch.computeBoundingSphere();batch.boundingSphere.radius+=3;} // room for open doors and flaps
    }
  }
  /** What lay under the covers has arrived. */
  async function addEquipment(data,signal){
    const {gltf}=await pictures.model(data.buffer);if(disposed||signal.aborted)return;
    build(gltf,null);place(true);arrived=2;
  }
  /** fresh: the parts of the equipment have just arrived and stand as they were built. */
  function place(fresh=false){
    places.update(motion.poses);gearShut.fromArray(motion.shut);
    motion.parts.forEach((part,i)=>{
      const list=instances.get(part);if(!list)return;
      const visible=motion.visible(part),turned=places.changed[i]||fresh&&part.later;
      if(turned){
        // The pivot is the origin of the node; the file counts in whole steps, hence the scale.
        const m=places.matrices[i],[x,y,z]=part.pivot,s=scale,to=k=>m[k]*x+m[k+1]*y+m[k+2]*z+m[k+3];
        matrix.set(m[0]*s,m[1]*s,m[2]*s,to(0),m[4]*s,m[5]*s,m[6]*s,to(4),m[8]*s,m[9]*s,m[10]*s,to(8),0,0,0,1);
      }
      for(const {mesh,id} of list){
        if(turned)mesh.setMatrixAt(id,matrix);
        if(mesh.getVisibleAt(id)!==visible)mesh.setVisibleAt(id,visible);
      }
    });
  }
  return {
    object,uniforms,
    get bytes(){return bytes;},
    get ready(){return ready;},
    /** True while something moves that changes the shadow, see aircraft-logic.mjs; it is drawn anew once that stops. */
    get moving(){return motion.moving||arrived>0;},
    async load({signal,onProgress}={}){
      const meta=await readList(new URL("aircraft.json",FOLDER),signal);bytes=meta.bytes;
      const file={url:new URL("aircraft.glb",FOLDER),bytes:meta.bytes,sha256:meta.sha256,what:"機外模型"};
      const data=await download(file.url,{...file,priority:PRIORITY.asked,signal,onProgress});
      const {gltf,missing}=await pictures.model(data.buffer);
      if(missing||disposed||signal?.aborted){
        gltf.scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();});
        throw disposed||signal?.aborted?new DOMException("aborted","AbortError"):missing;
      }
      build(gltf,meta);place();ready=true;
      equipment=createEquipment({url:new URL("equipment.glb",FOLDER),list:new URL("aircraft.json",FOLDER),meta,read:addEquipment,progress});
      pictures.levels.add("outside",file,picturesOf(gltf,textures));
    },
    setState(state){motion.setState(state);lights.setState(state);deck.setState(state);},
    /** dt in seconds, outlook: see outlook-logic.mjs. True if a new picture is needed. */
    update(dt,_height,outlook){
      const moved=motion.update(dt)||arrived>0;if(moved&&ready)place();
      if(arrived)arrived--;
      equipment?.update(LATER.some(p=>motion.visible(p)),outlook?.eye&&eye.fromArray(outlook.eye).applyMatrix4(matrix.copy(object.matrix).invert()).toArray(spot));
      const relit=deck.stale;if(relit)deck.relight(seenFromOutside(darkness(uniforms)));
      return lights.update(dt)||moved||relit;
    },
    relight(){lights.relight();deck.relight(seenFromOutside(darkness(uniforms)));},
    /** toScene: matrix from the frame of the aircraft, in which it was built, to the scene. */
    place(toScene){object.matrix.copy(toScene);object.matrixWorldNeedsUpdate=true;lights.place(toScene);},
    setTier(id){
      tier=id;deck.setTier(id);
      // The rows are only in the program of the highest quality. three.js keeps both programs of a material, so only the first change compiles one.
      for(const {material,userData:{rest}} of batches)if(rest&&!!material.defines.RIVETS!==(id==="high")){if(id==="high")material.defines.RIVETS=1;else delete material.defines.RIVETS;material.needsUpdate=true;}
      for(const t of textures)setAnisotropy(renderer,t,Math.min(renderer.capabilities.getMaxAnisotropy(),ANISOTROPY[id]));
    },
    pick(raycaster){
      const hits=[];for(const b of batches)b.raycast(raycaster,hits);
      if(!hits.length)return null;
      const hit=hits.reduce((a,b)=>b.distance<a.distance?b:a),entry=hit.object.userData.entries[hit.batchId];
      if(entry.part)return {distance:hit.distance,name:entry.part.name,text:entry.part.text,door:entry.part.door};
      const at=hit.faceIndex-entry.start,range=entry.ranges.find(r=>at>=r.start&&at<r.start+r.count);
      return {distance:hit.distance,...nameOfFixed(range.object,object.worldToLocal(hit.point))};
    },
    dispose(){
      disposed=true;ready=false;pictures.levels.remove(textures);equipment?.dispose();
      for(const b of batches){b.dispose();b.material.dispose();b.userData.rest?.dispose();object.remove(b);}
      for(const t of textures)t.dispose();
      lights.dispose();shadow.dispose();batches.length=textures.length=0;instances.clear();
    }
  };
}
