import fs from "node:fs";
import * as THREE from "three";
const S=process.env.A320_WORK+"/glass/src/";
const {createCockpitGlass}=await import(S+"cockpit-glass.mjs");const {createOutsideMaterial,createOutsideUniforms}=await import(S+"outside-material.mjs");const {LAMP,LAMPS}=await import(S+"aircraft-lamps.mjs");
const deck=createCockpitGlass({mirror:{},lamp:LAMP.cockpit});
const m=createOutsideMaterial({surface:true,lamps:LAMPS.map(()=>new THREE.Vector3()),special:deck.special},createOutsideUniforms());
let src=Object.entries(m.defines).map(([k,v])=>`#define ${k} ${v}`).join("\n")+"\n#define USE_BATCHING\n"+m.fragmentShader.replace(/^\s*#include.*$/gm,"");
fs.writeFileSync("frag.c",src);fs.writeFileSync("vert.glsl",m.vertexShader);console.log(m.defines,src.length);
