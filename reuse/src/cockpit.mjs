// SPDX-License-Identifier: GPL-2.0-only
// The real flight deck of the game: its model, baked surfaces, shaders, displays, small windows, tablets and lamps, made by the
// game's own modules. Only the download and the picture decoder's worker are replaced (both live in this page).
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {KTX2Loader} from "three/addons/loaders/KTX2Loader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {createSurfaces} from "@game/materials.mjs";
import {createFeedback} from "@game/feedback.mjs";
import {createDisplaySet} from "@game/displays.mjs";
import {createScreens} from "@game/viewer-screens.mjs";
import {createCockpitLight} from "@game/viewer-light.mjs";
import {unpackGlb} from "@game/ktx2-logic.mjs";
import {displayKind,getName} from "@game/interaction.mjs";
import {initialState,settle,advance} from "@game/sim.mjs";
import {interiorLight} from "@game/environment-logic.mjs";
import {shapesOnGpu,dropUploaded} from "@game/gpu-only.mjs";
import {take} from "./embed.mjs";
/** What a mesh is drawn as. SCREEN: glowing glass whose picture changes often; it is flat, dear to blur, and cheap to draw. BACK: see backing(). */
export const LAYER={OPAQUE:0,GLASS:1,SCREEN:2,BACK:3};
const pause=()=>new Promise(r=>setTimeout(r,0));

function poweredState(){
  const s=initialState();s.batteries=[true,true];s.externalPower=true;s.ir=[1,1,1];s.fd=[true,true];s.seatbelts=true;settle(s);advance(s,60);
  s.engines=s.engines.map(e=>({...e}));return s;
}
/**
 * A dark sheet just behind every display, 5 mm larger on all sides. The hole in the kept picture has soft edges; without
 * this the sky would shine through them. The frame of the display hides the rest.
 */
function backing(meshes,model){
  const at=[],index=[],v=new THREE.Vector3(),w=new THREE.Vector3(),toModel=new THREE.Matrix4(),n=new THREE.Vector3();
  for(const m of meshes){
    const p=m.geometry.attributes.position,ix=m.geometry.index,count=ix?ix.count:p.count,read=i=>v.fromBufferAttribute(p,i).applyMatrix4(toModel).clone();toModel.copy(model.matrixWorld).invert().multiply(m.matrixWorld);
    // Which corners belong together: those joined by triangles, equal positions counted as one.
    const id=new Map(),root=[],find=i=>root[i]===i?i:root[i]=find(root[i]),place=[],name=i=>{const q=read(i),k=q.toArray().map(x=>Math.round(x*1e4)).join();if(!id.has(k)){id.set(k,place.length);root.push(place.length);place.push(q);}return id.get(k);},tris=[];
    for(let i=0;i<count;i+=3){const t=[0,1,2].map(k=>name(ix?ix.getX(i+k):i+k));tris.push(t);root[find(t[1])]=find(t[0]);root[find(t[2])]=find(t[0]);}
    const middle=new Map(),normal=new Map();place.forEach((q,i)=>{const r=find(i),c=middle.get(r)||middle.set(r,[new THREE.Vector3(),0]).get(r);c[0].add(q);c[1]++;});
    for(const t of tris){const r=find(t[0]);n.crossVectors(v.subVectors(place[t[1]],place[t[0]]),w.subVectors(place[t[2]],place[t[0]]));(normal.get(r)||normal.set(r,new THREE.Vector3()).get(r)).add(n);}
    const from=at.length/3;place.forEach((q,i)=>{const r=find(i),[sum,k]=middle.get(r);w.copy(sum).divideScalar(k);v.subVectors(q,w);v.multiplyScalar(1+.007/Math.max(.005,v.length())).add(w).addScaledVector(n.copy(normal.get(r)).normalize(),-.0004);at.push(v.x,v.y,v.z);});
    for(const t of tris)index.push(...t.map(i=>i+from));
  }
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(new Float32Array(at),3));g.setIndex(index);
  const o=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0x020304,side:THREE.DoubleSide}));o.name="behind displays";o.layers.set(LAYER.BACK);o.userData.backing=true;o.updateMatrixWorld();return o;
}
/**
 * The model comes as a dozen large meshes that each reach through the whole flight deck, so a strip of the picture would
 * send every triangle. Cut into neighbourhoods of a few thousand triangles, most are left out. All ways of drawing get it.
 */
const PART=4500;
function neighbourhoods(model){
  const list=[];model.traverse(o=>{if(o.isMesh&&o.visible&&!o.userData.live&&!Array.isArray(o.material)&&!o.material.transparent&&o.frustumCulled&&o.geometry.index&&o.geometry.index.count>PART*4.5&&!o.geometry.groups.length)list.push(o);});
  const a=new THREE.Vector3(),sphere=new THREE.Box3();
  for(const o of list){
    const {index,attributes}=o.geometry,p=attributes.position,n=index.count/3,centre=new Float32Array(n*3),parts=[];
    for(let t=0;t<n;t++)for(let k=0;k<3;k++){a.fromBufferAttribute(p,index.getX(t*3+k));centre[t*3]+=a.x/3;centre[t*3+1]+=a.y/3;centre[t*3+2]+=a.z/3;}
    (function cut(tris){
      if(tris.length<=PART){parts.push(tris.sort());return;}
      const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const t of tris)for(let k=0;k<3;k++){const v=centre[t*3+k];if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v;}
      const size=hi.map((v,k)=>v-lo[k]),k=size.indexOf(Math.max(...size));tris.sort((x,y)=>centre[x*3+k]-centre[y*3+k]);cut(tris.slice(0,tris.length>>1));cut(tris.slice(tris.length>>1));
    })(Uint32Array.from({length:n},(_,i)=>i));
    for(const tris of parts){
      const g=new THREE.BufferGeometry(),ix=new index.array.constructor(tris.length*3);sphere.makeEmpty();for(const k in attributes)g.setAttribute(k,attributes[k]);
      tris.forEach((t,i)=>{for(let k=0;k<3;k++){const v=index.getX(t*3+k);ix[i*3+k]=v;sphere.expandByPoint(a.fromBufferAttribute(p,v));}});
      g.setIndex(new THREE.BufferAttribute(ix,1));g.boundingBox=sphere.clone();g.boundingSphere=sphere.getBoundingSphere(new THREE.Sphere());
      const m=new THREE.Mesh(g,o.material);m.name=o.name+" part";m.position.copy(o.position);m.quaternion.copy(o.quaternion);m.scale.copy(o.scale);m.updateMatrix();m.matrixAutoUpdate=false;o.parent.add(m);
    }
    o.removeFromParent();
  }
}
export async function createCockpit({renderer,tell=()=>{}}){
  const base="https://page.invalid/",anisotropy=4,scene=new THREE.Scene();scene.matrixWorldAutoUpdate=false;
  const state=poweredState(),place={headingDeg:51,trueHeadingDeg:46,elevationFt:18,icao:"RCSS",timeText:"04:10",localText:"12:10"},getState=()=>({...state,scene:{...place}});
  tell("解開座艙模型");await pause();
  const loader=new KTX2Loader().detectSupport(renderer);loader.wasm=take("basis_transcoder.wasm");
  const {buffer}=await unpackGlb(take("cockpit.opt.glb"));await pause();tell("解開座艙圖片");
  // The model's pictures come as addresses of blobs; this page may fetch nothing, not even those, so they are taken by hand.
  const blobs=new Map(),create=URL.createObjectURL;loader.load=(url,ok,_,fail)=>{const b=blobs.get(url);blobs.delete(url);b.arrayBuffer().then(x=>loader.parse(x,ok,fail),fail);};
  URL.createObjectURL=b=>{const url=create.call(URL,b);blobs.set(url,b);return url;};
  let gltf;try{gltf=await new GLTFLoader().setKTX2Loader(loader).setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer,"");}finally{URL.createObjectURL=create;}
  loader.dispose();const model=gltf.scene,meta=JSON.parse(new TextDecoder().decode(take("cockpit.opt.json")));
  if((await gltf.parser.getDependencies("texture")).some(t=>!t))throw new Error("座艙圖片解不開");
  const displays=createDisplaySet({anisotropy}),screenMaterials=new Set();
  model.traverse(o=>{
    if(!o.isMesh)return;if(o.userData.static){o.updateMatrix();o.matrixAutoUpdate=false;}
    const name=getName(o),kind=displayKind[name];if(kind){o.material=displays.screen(kind,/2\.screen$|_R\./.test(name)?"fo":"capt");o.userData.live=true;}
  });
  const screens=createScreens({tier:"medium",anisotropy,onBroken:(w,e)=>console.warn(w,e)});for(const m of screens.meshes){m.userData.live=true;model.add(m);}
  model.updateMatrixWorld(true);tell("準備座艙材質");await pause();
  const surfaces=createSurfaces({renderer,tier:"medium"});await surfaces.load(base,{modelHash:meta.sha256});
  if(!surfaces.apply(model,{maxAnisotropy:renderer.capabilities.getMaxAnisotropy()}))throw new Error("座艙材質用不上");
  const feedback=createFeedback({model,meta,getState});feedback.setHaptics(false);
  neighbourhoods(model);
  const light=createCockpitLight({scene,layers:Object.values(LAYER)});
  model.traverse(o=>{
    if(!o.isMesh)return;const live=o.userData.live;if(live)screenMaterials.add(o.material);
    o.layers.set(live?LAYER.SCREEN:[].concat(o.material).some(m=>m.transparent)?LAYER.GLASS:LAYER.OPAQUE);
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
  });
  model.add(backing([...model.children.flatMap(function all(o){return [o,...o.children.flatMap(all)];})].filter(o=>o.isMesh&&o.userData.live),model));
  scene.add(model);scene.updateMatrixWorld(true);shapesOnGpu(model);
  const pictures=new Set();model.traverse(o=>{for(const m of [].concat(o.material||[]))for(const v of Object.values(m))if(v?.isTexture)pictures.add(v);});
  for(const t of pictures)if(!t.isCanvasTexture)t.anisotropy=anisotropy;
  displays.update(getState());screens.update(getState());
  let since=performance.now();for(const t of pictures){renderer.initTexture(t);if(performance.now()-since>12){await pause();since=performance.now();}}
  dropUploaded([...pictures]);
  // Print cut out by coverage writes that coverage as alpha as well. In a picture that keeps its alpha the panel below must
  // stay closed there; so it comes after the panel, and the larger of the two alphas counts.
  const cutOut=new Set(),print=[];model.traverse(o=>{for(const m of [].concat(o.material||[]))if(m.alphaToCoverage){cutOut.add(m);print.push(o);}});
  let hours=-1,ticks=0;
  const api={
    scene,model,state,surfaces,displays,screens,cutOut,screenMaterials,
    setHours(h){
      if(h===hours)return;hours=h;const l=interiorLight(h);light.apply(l);feedback.setNight(l.isNight);feedback.sync(getState());
      surfaces.setLight(light.surfaceLight(l,feedback.getLevels()));feedback.update(.02);
    },
    /** Before drawing: the sun map and moving parts. True when the flight deck looks different. */
    update(){const a=surfaces.update(performance.now()+1e6*++ticks),b=feedback.update(1/60);return a||b;},
    /** New numbers on the displays, painted and sent to the GPU as in the game: heading, height of the ground and engines. Nothing that moves a knob. */
    change(n){
      place.headingDeg=51+n%40;place.trueHeadingDeg=46+n%40;place.elevationFt=18+n%50;
      state.engines.forEach((e,i)=>{for(const k of Object.keys(e))if(/^(n1|n2|egt|ff)$/i.test(k)&&typeof e[k]==="number")e[k]=20+15*Math.sin(n*.1+i);});
      return displays.update(getState());
    },
    /** For the cached picture: the displays become holes, and print leaves alpha alone. */
    asHoles(on){
      for(const m of screenMaterials){m.blending=on?THREE.CustomBlending:THREE.NormalBlending;m.blendSrc=m.blendDst=THREE.ZeroFactor;m.blendSrcAlpha=m.blendDstAlpha=null;}
for(const m of cutOut){m.blending=on?THREE.CustomBlending:THREE.NormalBlending;m.blendSrc=THREE.OneFactor;m.blendDst=THREE.ZeroFactor;m.blendEquationAlpha=on?THREE.MaxEquation:null;}
      for(const o of print)o.renderOrder=on?1:0;
    },
    get bytes(){let n=surfaces.info.gpuBytes+displays.bytes+screens.bytes;for(const t of pictures){if(t.isCanvasTexture)continue;const {width:w=0,height:h=0}=t.image||{};n+=w*h*(t.isCompressedTexture?1:4)*4/3;}
      const seen=new Set();model.traverse(o=>{if(!o.geometry)return;for(const a of [o.geometry.index,...Object.values(o.geometry.attributes)]){const x=a?.isInterleavedBufferAttribute?a.data:a;if(!x||seen.has(x))continue;seen.add(x);n+=x.count*(x.stride||x.itemSize)*(x.array?.BYTES_PER_ELEMENT||x.BYTES_PER_ELEMENT||2);}});return n;}
  };
  api.setHours(12);return api;
}
