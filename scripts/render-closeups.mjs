#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Takes the same close pictures of the aircraft model again, without a browser: to see before and after a change of the
// model side by side. The light is the formula of src/outside-material.mjs, cast ray by ray, so shadows are sharper than
// on the page and the apron is a plain slab. Outlines, pictures and materials are those of the model.
//
//   A320_TOOLS=/dir/with/node_modules KTX_BIN=/path/to/ktx node scripts/render-closeups.mjs [--model DIR] [--out DIR] [--scale .5] [name ...]
//
// --model holds aircraft.glb (default: public/assets/aircraft). Same tools as scripts/build-aircraft.mjs. A picture takes
// about half a minute on one core. The pictures are for review and are not committed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {fileURLToPath,pathToFileURL} from "node:url";
import {buildBvh,trace} from "./raytrace.mjs";
import {initialAccess} from "../src/access-logic.mjs";
import {AIRCRAFT_PARTS,placesOf,uncovered} from "../src/aircraft-parts.mjs";
import {doorsShut} from "../src/aircraft-gear.mjs";
import {moved} from "../src/aircraft-linkage-logic.mjs";
import {parkedAirframe,travelTo} from "../src/aircraft-moves-logic.mjs";
import {DOOR_IDS} from "../src/doors-logic.mjs";
import * as L from "../src/environment-logic.mjs";
import * as ktx2 from "../src/ktx2-logic.mjs";

const CLOSED={slats:0,flaps:0,spoilers:[0,0,0,0,0],doors:0},OPEN={slats:27,flaps:40,spoilers:[0,20,40,40,0],doors:0},DOORS={...CLOSED,doors:1};
/** Closed, with shares 0..1 of the travel of the table in src/aircraft-moves-logic.mjs; in the air the struts are long. */
const COVERS=(...ids)=>({...CLOSED,access:Object.fromEntries(ids.map(id=>[id,1]))});
const AT=travel=>({...CLOSED,travel}),AIR=gear=>AT({compression:0,gear});
/** name: [eye, target, vertical field of view, pose, brightness] in cockpit metres (+x aft, +y up, +z left). */
export const SHOTS={
  "whole":[[-6,3,20],[13,0,0],52,CLOSED,1],
  "cowls":[[8.6,-3.3,8.8],[10.4,-2.35,6.0],45,COVERS("cowl1L","cowl1R"),1.3],
  "cowls-side":[[10.0,-2.0,11.2],[10.3,-2.0,5.9],42,COVERS("cowl1L","cowl1R"),1.3],
  "oil-door":[[9.9,-2.3,2.4],[10.17,-2.2,4.5],36,COVERS("oil1"),1.6],
  "rat":[[12.0,-3.2,4.2],[13.5,-2.3,1.7],42,COVERS("rat"),1.6],
  "radome":[[-3.6,-.4,3.4],[-1.4,-.45,0],48,COVERS("radome"),1.3],
  "apu":[[33.0,-2.4,.1],[33.5,.4,0],42,COVERS("apuL","apuR"),1.9],
  "wells":[[12.2,-3.3,4.4],[14.6,-1.7,1.2],55,COVERS("wells"),2.2],
  "outflow":[[25.0,-2.6,-3.4],[26.38,-.95,-1.4],22,CLOSED,1.4],
  "vane":[[4.5,-.2,3.6],[5.38,-.18,1.98],16,CLOSED,1],
  "overwing":[[12.4,2.4,7.2],[12.4,.4,1.9],38,CLOSED,1],
  "tip-right":[[17.6,1.4,-19.6],[18.6,.5,-17.0],36,CLOSED,1],
  "wing-top":[[19.6,1.7,10.6],[16.2,-.4,8.3],50,OPEN,1],
  "wing-under":[[20.2,-2.6,9.6],[16.4,-.9,8.2],50,OPEN,1],
  "slats":[[13.6,.95,12.6],[15.5,-.15,10.4],50,OPEN,1],
  "engine-front":[[7.1,-1.9,6.9],[9.5,-2.25,5.7],55,CLOSED,1],
  "engine-rear":[[16.6,-2.7,7.6],[12.6,-2.2,5.7],45,CLOSED,1],
  "nose":[[-2.5,1.15,1.35],[-.6,.45,.45],50,CLOSED,1],
  "gear":[[18.0,-2.9,6.1],[15.3,-2.85,3.8],46,CLOSED,1],
  "well":[[13.2,-3.5,1.3],[15.1,-1.5,3.0],58,CLOSED,4],
  "belly":[[9.6,-3.75,3.0],[12.6,-2.2,-.2],55,CLOSED,2.5],
  "tail":[[37.6,2.3,4.6],[33.4,1.3,.6],50,CLOSED,1],
  "door":[[1.0,.9,5.4],[2.7,.35,1.7],50,DOORS,1],
  "cargo":[[3.6,-1.2,-5.3],[5.7,-1.1,-1.6],50,DOORS,1],
  "gear-half":[[19.6,-3.3,5.4],[15.0,-2.2,2.4],50,AIR(.5),2],
  "gear-up":[[19.6,-3.3,5.4],[15.0,-1.6,2.4],50,AIR(0),2],
  "gear-up-under":[[15.4,-5.4,3.4],[15.4,-1.5,2.6],60,AIR(0),2.2],
  "nose-gear":[[4.6,-3.4,3.2],[1.9,-2.6,0],52,CLOSED,2],
  "nose-gear-half":[[4.6,-3.4,3.2],[1.9,-2.6,0],52,AIR(.5),2],
  "nose-gear-up":[[4.6,-3.4,3.2],[1.9,-2.2,0],52,AIR(0),2],
  "nose-gear-up-under":[[1.6,-4.2,.1],[1.6,-2.0,0],60,AIR(0),2.2],
  "reverser":[[16.6,-2.7,7.6],[12.0,-2.2,5.7],45,AT({reverser:1}),1],
  "spoilers":[[20.2,1.9,9.6],[16.6,-.35,7.4],50,AT({flaps:1,slats:1,spoilers:1}),1],
  "elevators":[[37.6,3.1,6.2],[33.6,1.4,2.2],50,AT({elevator:1,rudder:1,stabiliser:0}),1]
};
const HOURS=10,WIDTH=1200,HEIGHT=760;

const args=process.argv.slice(2),option=(name,fallback)=>{const i=args.indexOf("--"+name);return i<0?fallback:args.splice(i,2)[1];};
const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MODEL=path.resolve(option("model",path.join(ROOT,"public/assets/aircraft"))),OUT=path.resolve(option("out","closeups")),SCALE=+option("scale",1);
const unknown=args.filter(n=>!SHOTS[n]);if(unknown.length)throw new Error("Unknown: "+unknown+". Names: "+Object.keys(SHOTS).join(" "));
if(!process.env.A320_TOOLS)throw new Error("Set A320_TOOLS to a directory containing node_modules");
const require=createRequire(path.join(path.resolve(process.env.A320_TOOLS),"index.js")),sharp=require("sharp"),KTX=process.env.KTX_BIN||"ktx";
const {MeshoptDecoder}=await import(pathToFileURL(require.resolve("meshoptimizer")).href);await MeshoptDecoder.ready;

// ---- the model: triangles with corners {p, n, uv, surface}, of both files
const TYPES={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},FULL={5120:127,5121:255,5122:32767,5123:65535};
async function open(name){
  const file=fs.readFileSync(path.join(MODEL,name)),glb=Buffer.from((await ktx2.unpackGlb(new Uint8Array(file))).buffer),jsonLength=glb.readUInt32LE(12); // packed, see scripts/glb.mjs
  return {gltf:JSON.parse(glb.subarray(20,20+jsonLength)),body:glb.subarray(28+jsonLength)};
}
function readTriangles({gltf,body}){
  const accessor=id=>{
    const a=gltf.accessors[id],view=gltf.bufferViews[a.bufferView],packed=view.extensions?.EXT_meshopt_compression,Type=TYPES[a.componentType];
    let bytes,stride;
    if(packed){
      stride=packed.byteStride;bytes=new Uint8Array(packed.count*stride);
      MeshoptDecoder.decodeGltfBuffer(bytes,packed.count,stride,body.subarray(packed.byteOffset,packed.byteOffset+packed.byteLength),packed.mode,packed.filter);
    }else{bytes=Uint8Array.from(body.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength));stride=view.byteStride||bytes.length/a.count;}
    const data=new Type(bytes.buffer),step=stride/Type.BYTES_PER_ELEMENT,scale=a.normalized?FULL[a.componentType]:1,first=(a.byteOffset||0)/Type.BYTES_PER_ELEMENT;
    return (i,k)=>data[first+i*step+k]/scale;
  },out=[];
  for(const node of gltf.nodes)for(const p of gltf.meshes[node.mesh].primitives){
    const [position,normal,uv,surface]=["POSITION","NORMAL","TEXCOORD_0","_SURFACE"].map(n=>accessor(p.attributes[n])),index=accessor(p.indices),count=gltf.accessors[p.indices].count;
    const corner=v=>({p:[0,1,2].map(k=>position(v,k)*(node.scale?.[k]??1)+(node.translation?.[k]??0)),n:[0,1,2].map(k=>normal(v,k)),uv:[uv(v,0),uv(v,1)],surface:[surface(v,0),surface(v,1),surface(v,3)],gear:Math.round(surface(v,2)*255)});
    for(let i=0;i<count;i+=3)out.push({node:node.name,material:p.material,clear:gltf.materials[p.material].name==="clear",corners:[0,1,2].map(k=>corner(index(i+k,0)))});
  }
  return out;
}
const main=await open("aircraft.glb"),{gltf,body}=main,triangles=[...readTriangles(main),...fs.existsSync(path.join(MODEL,"equipment.glb"))?readTriangles(await open("equipment.glb")):[]];
const pictures=[],temp=fs.mkdtempSync(path.join(os.tmpdir(),"closeups-"));
for(const [i,image] of gltf.images.entries()){
  const view=gltf.bufferViews[image.bufferView],name=path.join(temp,"skin-"+i);fs.writeFileSync(name+".ktx2",body.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength));
  execFileSync(KTX,["extract","--transcode","rgba8",name+".ktx2",name+".png"],{env:{...process.env,LD_LIBRARY_PATH:[path.join(path.dirname(KTX),"../lib"),process.env.LD_LIBRARY_PATH||""].join(":")}});
  pictures.push(await sharp(name+".png").ensureAlpha().raw().toBuffer({resolveWithObject:true}));
}
fs.rmSync(temp,{recursive:true});console.log(triangles.length,"triangles");

// ---- light, as src/outside-material.mjs and src/environment-outside.mjs
const LINEAR=Float32Array.from({length:256},(_,i)=>{const x=i/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}),APRON=[.27,.265,.25],GLASS=[.022,.022,.022],HAZE=[.62,.72,.86];
const mix=(a,b,t)=>a+(b-a)*t,clamp=x=>Math.min(1,Math.max(0,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);},RGB=[0,1,2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>{const l=Math.hypot(...a);return a.map(x=>x/l);};
const weather=L.weatherParams("clear"),panorama=new Float32Array(L.SKY_W*L.SKY_H*4),sky=L.computeSky(HOURS,panorama),exposure=L.exposureFor(HOURS,"clear"),SUN=sky.sun.direction;
const high=Math.sin(Math.max(sky.sun.elevation,0)*Math.PI/180),sunColor=RGB.map(c=>sky.sunColor[c]*exposure*weather.sun/Math.PI);
const skyColor=RGB.map(c=>(sky.ambient[c]*1.45*weather.ambient+sky.sunColor[c]*weather.sun*(.05+.10*high)*[1,.97,.90][c])*exposure/Math.PI);
const row=Math.round(Math.sqrt(.035/(Math.PI/2))*(L.SKY_H-1)),fogColor=RGB.map(c=>{let h=0;for(let i=0;i<L.SKY_W;i++)h+=panorama[(row*L.SKY_W+i)*4+c]/L.SKY_W;return h*exposure;});
const groundColor=RGB.map(c=>APRON[c]*(sunColor[c]*SUN[1]*L.groundSunScale(HOURS)+skyColor[c]));
function surroundings(d,rough){
  const soft=.02+rough*.5,up=Math.sqrt(Math.max(d[1],0)),dim=1-(.55-.45*rough)*smooth(-.03-soft,0,d[1])*(1-smooth(.05,.10+soft,d[1])),above=smooth(-soft,soft,d[1]);
  return RGB.map(c=>mix(groundColor[c],mix(fogColor[c],skyColor[c]*HAZE[c],up)*dim,above));
}
function toneMap(colour){
  const c=colour.map(x=>x*2),a=[.59719*c[0]+.35458*c[1]+.04823*c[2],.07600*c[0]+.90834*c[1]+.01566*c[2],.02840*c[0]+.13383*c[1]+.83777*c[2]].map(v=>(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081));
  return [1.60475*a[0]-.53108*a[1]-.07367*a[2],-.10208*a[0]+1.10813*a[1]-.00605*a[2],-.00327*a[0]-.07276*a[1]+1.07602*a[2]].map(x=>{x=clamp(x);return x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055;});
}

function posed(pose){
  const state={
    ...structuredClone(pose),aileronDroop:0,elevatorDroop:0,apuMaster:false,externalConnected:false,apu:{flap:0},access:initialAccess(),doors:Object.fromEntries(DOOR_IDS.map(d=>[d,pose.doors])),
    exteriorLights:{landing:[0,0]},engines:[{n1:0},{n1:0}],airframe:parkedAirframe()
  };
  Object.assign(state.access.at,pose.access);
  for(const [id,share] of Object.entries(pose.travel||{}))travelTo(state,id,share);
  const places=placesOf(state,{fan:[12,40],disc:[0,0],blur:[0,0],wiper:[0,0],wheel:[0,0,0]});
  const hidden=new Set(AIRCRAFT_PARTS.filter(p=>!uncovered(p,state)).map(p=>p.id));
  const list=triangles.filter(t=>!t.node.startsWith("FanSpinning")&&!hidden.has(t.node)),points=new Float32Array(list.length*9),normals=new Float32Array(list.length*9);
  list.forEach((t,i)=>t.corners.forEach((c,k)=>{const m=places.get(t.node);points.set(m?moved(m,c.p):c.p,i*9+k*3);normals.set(m?moved(m,c.n,0):c.n,i*9+k*3);}));
  return {list,normals,bvh:buildBvh(points),shut:[0,1,2].map(i=>doorsShut(state,i))};
}
function picture({list,normals,bvh,shut},eye,ray){
  const hit={},shade={},lit=(p,far)=>trace(bvh,...p,...SUN,far,shade)?0:1;let from=eye;
  for(let step=0;step<12;step++){
    const floor=L.STAND.groundY,reach=ray[1]<0?(floor-from[1])/ray[1]:1e9;
    if(!trace(bvh,...from,...ray,Math.min(reach,200),hit)){
      if(reach>190)return RGB.map(c=>mix(fogColor[c],skyColor[c]*HAZE[c],Math.sqrt(Math.max(ray[1],0))));
      const p=[from[0]+ray[0]*reach,floor+.004,from[2]+ray[2]*reach],sun=lit(p,60);let open=0;
      for(let q=0;q<6;q++){const a=q*1.047+((p[0]*7919+p[2]*104729)%1);if(!trace(bvh,...p,Math.cos(a)*.7,.71,Math.sin(a)*.7,12,shade))open+=1/6;}
      const joint=[p[0],p[2]].some(v=>Math.abs((v%7.5+7.5)%7.5)<.03)?.6:1;
      return RGB.map(c=>APRON[c]*joint*(sunColor[c]*SUN[1]*sun+skyColor[c]*open));
    }
    const {t:far,u,v,id,front}=hit;
    if(front&&list[id].clear){ // the clear cover of a lamp: what it mirrors, over what is behind it
      const n=unit(RGB.map(k=>normals[id*9+k]*(1-u-v)+normals[id*9+3+k]*u+normals[id*9+6+k]*v)),facing=dot(n,ray),f=.04+.96*(1-clamp(-facing))**5,seen=surroundings(ray.map((x,k)=>x-2*facing*n[k]),.04);
      const behind=picture({list,normals,bvh,shut},from.map((x,k)=>x+ray[k]*(far+2e-4)),ray);return RGB.map(k=>behind[k]*(.95-f)+seen[k]*f);
    }
    if(!front){from=from.map((x,k)=>x+ray[k]*(far+2e-4));continue;}
    const t=list[id],[a,b,c]=t.corners,w=1-u-v,of=(key,k)=>a[key][k]*w+b[key][k]*u+c[key][k]*v,p=from.map((x,k)=>x+ray[k]*far),o=id*9;
    const n=unit(RGB.map(k=>normals[o+k]*w+normals[o+3+k]*u+normals[o+6+k]*v)),rough=of("surface",0),metal=of("surface",1);let open=of("surface",2),paint=GLASS;
    if(pictures[t.material]){
      const {data,info}=pictures[t.material],x=of("uv",0)*info.width-.5,y=of("uv",1)*info.height-.5,i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j;let alpha=0;paint=[0,0,0];
      for(const [dx,dy,share] of [[0,0,(1-f)*(1-g)],[1,0,f*(1-g)],[0,1,(1-f)*g],[1,1,f*g]]){
        const k=(Math.min(info.height-1,Math.max(0,j+dy))*info.width+Math.min(info.width-1,Math.max(0,i+dx)))*4;for(const q of RGB)paint[q]+=LINEAR[data[k+q]]*share;alpha+=data[k+3]/255*share;
      }
      open=a.surface[2]<1?mix(alpha,open,shut[a.gear]):open*alpha; // a door on a leg, see src/outside-material.mjs
    }
    const view=ray.map(x=>-x),facing=dot(n,view),nv=clamp(facing),nl=Math.max(dot(n,SUN),0),sun=lit(p.map((x,k)=>x+n[k]*.004),60);
    const mirror=surroundings(view.map((x,k)=>2*facing*n[k]-x),rough),seen=clamp((nv+open)**(2**(-6*rough-1))-1+open),half=unit(SUN.map((x,k)=>x+view[k]));
    const r=Math.max(rough,.09),a4=r**4,nh=Math.max(dot(n,half),0),lh=Math.max(dot(SUN,half),.05),q=nh*nh*(a4-1)+1,shine=Math.min(a4/(q*q)*.25/(lh*lh*(r+.5))*nl,30);
    return RGB.map(k=>{
      const light=sunColor[k]*nl*sun+mix(groundColor[k],skyColor[k],n[1]*.5+.5)*open,m=mix(.04,paint[k],metal),fresnel=m+(Math.max(1-rough,m)-m)*(1-nv)**5;
      return paint[k]*(1-metal)*light+mirror[k]*fresnel*seen+m*sunColor[k]*shine*sun;
    });
  }
  return [0,0,0];
}

fs.mkdirSync(OUT,{recursive:true});
const width=Math.round(WIDTH*SCALE),height=Math.round(HEIGHT*SCALE),SAMPLES=[[.125,.375],[.375,-.125],[-.125,-.375],[-.375,.125]],scenes=new Map();
for(const name of args.length?args:Object.keys(SHOTS)){
  const [eye,target,fov,pose,gain]=SHOTS[name],begun=Date.now();if(!scenes.has(pose))scenes.set(pose,posed(pose));
  const ahead=unit(target.map((x,k)=>x-eye[k])),right=unit(cross(ahead,[0,1,0])),up=cross(right,ahead),half=Math.tan(fov*Math.PI/360),out=Buffer.alloc(width*height*3);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const sum=[0,0,0];
    for(const [jx,jy] of SAMPLES){
      const a=((x+.5+jx)/width*2-1)*half*width/height,b=(1-(y+.5+jy)/height*2)*half,colour=toneMap(picture(scenes.get(pose),eye,unit(ahead.map((v,k)=>v+right[k]*a+up[k]*b))).map(v=>v*gain));
      for(const k of RGB)sum[k]+=colour[k]/4;
    }
    for(const k of RGB)out[(y*width+x)*3+k]=Math.round(sum[k]*255);
  }
  await sharp(out,{raw:{width,height,channels:3}}).png().toFile(path.join(OUT,name+".png"));console.log(name,((Date.now()-begun)/1000).toFixed(1)+" s");
}
