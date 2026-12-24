// three.js itself on a pretend WebGL 2 with the 16 fragment units of phones: which units does it give the glass?
import * as THREE from "three";import fs from "node:fs";
const S=process.env.A320_WORK+"/glass/src/";
const {createCockpitGlass}=await import(S+"cockpit-glass.mjs"),{createOutsideMaterial,createOutsideUniforms}=await import(S+"outside-material.mjs"),{LAMP,LAMPS}=await import(S+"aircraft-lamps.mjs");
const samplers=[...fs.readFileSync("frag.pp","utf8").matchAll(/uniform (?:highp )?(sampler\w+) ([^;]+);/g)].flatMap(m=>m[2].split(",").map(n=>[m[1],n.trim()]));
samplers.push(["sampler2D","batchingTexture"],["usampler2D","batchingIdTexture"]);
const K={};let next=1e5;const C=new Proxy({},{get:(t,k)=>K[k]??=({MAX_TEXTURE_IMAGE_UNITS:0x8872,MAX_COMBINED_TEXTURE_IMAGE_UNITS:0x8B4D,ACTIVE_UNIFORMS:0x8B86,ACTIVE_ATTRIBUTES:0x8B89,LINK_STATUS:0x8B82,SAMPLER_2D:0x8B5E,SAMPLER_2D_SHADOW:0x8B62,UNSIGNED_INT_SAMPLER_2D:0x8DD2,TEXTURE0:0x84C0,VERSION:0x1F02,SCISSOR_BOX:0x0C10,VIEWPORT:0x0BA2,SHADING_LANGUAGE_VERSION:0x8B8C}[k]??next++)});
const types={sampler2D:C.SAMPLER_2D,sampler2DShadow:C.SAMPLER_2D_SHADOW,usampler2D:C.UNSIGNED_INT_SAMPLER_2D},set={};let glassProgram=null,used=null;
const fn={getParameter:p=>p===C.MAX_TEXTURE_IMAGE_UNITS?16:p===C.MAX_COMBINED_TEXTURE_IMAGE_UNITS?32:p===C.VERSION?"WebGL 2.0":p===C.SCISSOR_BOX||p===C.VIEWPORT?[0,0,1,1]:16,
 getContextAttributes:()=>({}),getExtension:()=>null,getSupportedExtensions:()=>[],getShaderPrecisionFormat:()=>({precision:23,rangeMin:127,rangeMax:127}),
 createProgram:()=>({}),createShader:()=>({}),createTexture:()=>({}),createBuffer:()=>({}),createVertexArray:()=>({}),createFramebuffer:()=>({}),
 getProgramParameter:(p,k)=>k===C.ACTIVE_UNIFORMS?samplers.length:k===C.ACTIVE_ATTRIBUTES?0:true,getActiveUniform:(p,i)=>({name:samplers[i][1],type:types[samplers[i][0]],size:1}),getUniformLocation:(p,n)=>n,
 uniform1i:(at,u)=>{set[at]=u;},getError:()=>0,getProgramInfoLog:()=>"",getShaderInfoLog:()=>"",getShaderParameter:()=>true,isContextLost:()=>false,checkFramebufferStatus:()=>0,getAttribLocation:()=>0};
const gl=new Proxy({},{get:(t,k)=>typeof k!=="string"?undefined:fn[k]||(/^[A-Z][A-Z0-9_]*$/.test(k)?C[k]:()=>{})});
globalThis.WebGL2RenderingContext=class{};globalThis.self=globalThis;
const canvas={width:1,height:1,style:{},addEventListener(){},removeEventListener(){},getContext:()=>gl,setAttribute(){}};
const r=new THREE.WebGLRenderer({canvas,context:gl});
const deck=createCockpitGlass({mirror:{},lamp:LAMP.cockpit}),m=createOutsideMaterial({surface:true,lamps:LAMPS.map(()=>new THREE.Vector3()),special:deck.special},createOutsideUniforms());
for(const [t,n] of samplers)if(!n.startsWith("batching"))m.uniforms[n]??={value:null};
const g=new THREE.BoxGeometry(),b=new THREE.BatchedMesh(1,24,36,m);b.addInstance(b.addGeometry(g));b.frustumCulled=false;b.perObjectFrustumCulled=false;
const s=new THREE.Scene();s.add(b);const other=new THREE.Mesh(g,new THREE.MeshBasicMaterial());other.frustumCulled=false;s.add(other);
const warned=[];console.warn=(...a)=>warned.push(a.join(" "));
const cam=new THREE.PerspectiveCamera();
for(let i=1;i<=3;i++){warned.length=0;r.render(s,cam);console.log("picture",i,"warnings",warned.length,warned[0]);}
console.log(set);
