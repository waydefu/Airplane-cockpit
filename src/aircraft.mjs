// SPDX-License-Identifier: GPL-2.0-only
// The aircraft as seen from outside. All parts that share a picture are one draw call (THREE.BatchedMesh); each part
// keeps its own matrix. aircraft-parts.mjs says what moves and where to, aircraft-logic.mjs when,
// scripts/build-aircraft.mjs makes the model. After every part has its place the wings bend with all that hangs on them, in
// the graphics card and by one function (airframe-bend-logic.mjs); airframe-motion-logic.mjs says how far.
import * as THREE from "three";
import {createMotion} from "./aircraft-logic.mjs";
import {createPlaces} from "./aircraft-parts.mjs";
import {createAircraftLights,GLASS_TINT} from "./aircraft-lights.mjs";
import {nameOfFixed} from "./aircraft-names.mjs";
import {BEND_GLSL} from "./airframe-bend-logic.mjs";
import {cloudsOf,createAirframeMotion,flightOf} from "./airframe-motion-logic.mjs";
import {STAND,weatherParams} from "./environment-logic.mjs";
import {createOutsideMaterial,createShadowMaterial} from "./outside-material.mjs";
import {download,readList,PRIORITY} from "./download.mjs";
import {createWheelClouds} from "./wheel-clouds.mjs";
import {createWind} from "./wind-logic.mjs";

const FOLDER=new URL("../public/assets/aircraft/",import.meta.url);
const ANISOTROPY={low:2,medium:4,high:8};
const WORTH_A_PICTURE=.003,SHADOW_OFF=.06; // m: less is not drawn anew; the shadow map may be this much behind the wing tip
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

/** pictures: see textures.mjs. */
export function createAircraft({renderer,tier="medium",uniforms,pictures}){
  const calm=!!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const object=new THREE.Group();object.name="aircraft";
  const flex=createAirframeMotion({calm}),{tips,engines}=flex.shown,wind=createWind(),flight={},air={};
  const bent={tips:{value:tips},engines:{value:engines}},cast={value:[0,0]}; // castTips: as in the present shadow map
  const bend={uniforms:{...bent,castTips:cast},pars:"uniform vec2 tips,castTips;uniform vec4 engines;"+BEND_GLSL,
    place:"vec3 castNormal=placeNormal;bendAircraft(castPlace,castNormal,castTips,vec4(0.));bendAircraft(place,placeNormal,tips,engines);"};
  const motion=createMotion({calm}),lights=createAircraftLights({uniforms,bend:bent,calm}),clouds=createWheelClouds({uniforms});
  const shadow=createShadowMaterial({bend:{uniforms:{castTips:cast},pars:"uniform vec2 castTips;"+BEND_GLSL,place:"bendAircraft(place,placeNormal,castTips,vec4(0.));"}});
  object.add(lights.object,clouds.object);
  const batches=[],instances=new Map(),textures=[]; // instances: part id -> [{mesh, id}]
  const matrix=new THREE.Matrix4(),places=createPlaces(),gearShut=new THREE.Vector3();
  let ready=false,disposed=false,bytes=0,scale=1,state=null,hurry=1;const drawn=[0,0,0,0,0,0];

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
        map,occlusion:map?"alpha":false,surface:true,gearShut:map?gearShut:null,lamps:lights.lamps,spots:glass?null:lights.spots,bend,tint:new THREE.Color().setScalar(glass?GLASS_TINT:1)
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
  /** Bends and shakes what the state and the weather ask for. True if it is worth a new picture. */
  function flexUp(weather){
    const now=performance.now()/1000,wet=weatherParams(weather).wet;
    wind.setWeather(weather,now);
    flex.update(flightOf(state,flight),now,wind.at(now,air),{wet:wet>.2,hurry});
    let changed=clouds.update(out=>cloudsOf(flight,flex.shown,now,air,wet,out),STAND.groundY-flight.height);
    for(let i=0;i<6;i++){const v=i<2?tips[i]:engines[i-2];if(Math.abs(v-drawn[i])>=(i<2?WORTH_A_PICTURE:WORTH_A_PICTURE/3))changed=true;}
    if(changed)for(let i=0;i<6;i++)drawn[i]=i<2?tips[i]:engines[i-2];
    return changed;
  }
  function place(){
    places.update(motion.poses);gearShut.fromArray(motion.shut);
    motion.parts.forEach((part,i)=>{
      const list=instances.get(part);if(!list)return;
      const visible=motion.visible(part),turned=places.changed[i];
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
    get moving(){return motion.moving||Math.abs(tips[0]-cast.value[0])>SHADOW_OFF||Math.abs(tips[1]-cast.value[1])>SHADOW_OFF;},
    /** Call right before the shadow map is drawn: it shows the wings as they are now, and keeps them so until the next one. */
    pinShadow(){cast.value[0]=tips[0];cast.value[1]=tips[1];},
    /** What airframe-motion-logic.mjs says now: for tests, and for the haze, which has to leave the moved engines. */
    get flex(){return flex.shown;},
    async load({signal,onProgress}={}){
      const meta=await readList(new URL("aircraft.json",FOLDER),signal);bytes=meta.bytes;
      const data=await download(new URL("aircraft.glb",FOLDER),{bytes:meta.bytes,sha256:meta.sha256,what:"機外模型",priority:PRIORITY.asked,signal,onProgress});
      const {gltf,missing}=await pictures.model(data.buffer);
      if(missing||disposed||signal?.aborted){
        gltf.scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();});
        throw disposed||signal?.aborted?new DOMException("aborted","AbortError"):missing;
      }
      build(gltf,meta);place();ready=true;
    },
    setState(next){state=next;motion.setState(next);lights.setState(next);},
    /** How much faster than life time goes: joints then come closer together, but the wings are shaken no harder. */
    setHurry(factor){hurry=factor;},
    /** dt in seconds, height of the picture in pixels, weather: one of WEATHERS. True if a new picture is needed. */
    update(dt,height,weather){
      const moved=motion.update(dt),bends=state!==null&&flexUp(weather);if(moved&&ready)place();
      return lights.update(dt,height)||moved||bends;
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
      lights.dispose();clouds.dispose();shadow.dispose();batches.length=textures.length=0;instances.clear();
    }
  };
}
