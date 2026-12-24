#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Builds the aircraft seen from outside: public/assets/aircraft/aircraft.glb and aircraft.json, from the upstream
// FlightGear model inside public/assets/a320/flightgear-source.tar.gz (GPL-2.0).
//
//   A320_TOOLS=/dir/with/node_modules KTX_BIN=/path/to/ktx A320_CACHE=/dir \
//     node scripts/build-aircraft.mjs [--draft] [--no-bake] [--out DIR]
//
// Same tools and versions as scripts/optimize-assets.mjs. The first run takes some minutes for the light bake
// (scripts/bake-aircraft.mjs) and can be interrupted and started again. --draft encodes pictures quickly;
// --no-bake leaves the occlusion out. Neither may be committed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {fileURLToPath,pathToFileURL} from "node:url";
import {buildBvh,trace} from "./raytrace.mjs";
import {coverage,fillGaps,makeCharts,pack,pointOn,toSheet} from "./aircraft/atlas.mjs";
import {createGlb} from "./glb.mjs";
import {FILE_STEP as STEP} from "../src/aircraft-parts.mjs";
import {createPictures} from "./pictures.mjs";
import {WINDOW,createPainter,findWindows,loadSkins} from "./aircraft/livery.mjs";
import {insideEngine,DISC,withReflections} from "./aircraft/engine.mjs";
import {modelInputs} from "./aircraft/inputs.mjs";
import {dropHidden,gearOfDoor,inPieces,kindOfChart,loadModel,makeRound,partOfObject,surfaceOf,texelSize} from "./aircraft/model.mjs";
import {checkDimensions,measure} from "./aircraft/dimensions.mjs";
import {bakeOcclusion} from "./bake-aircraft.mjs";

const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url))),SOURCE=path.join(ROOT,"public/assets/a320/flightgear-source.tar.gz");
const args=process.argv.slice(2),DRAFT=args.includes("--draft"),BAKE=!args.includes("--no-bake");
const OUT=args.includes("--out")?path.resolve(args[args.indexOf("--out")+1]):path.join(ROOT,"public/assets/aircraft");
if(!process.env.A320_TOOLS)throw new Error("Set A320_TOOLS to a directory containing node_modules");
const require=createRequire(path.join(path.resolve(process.env.A320_TOOLS),"index.js"));
const KTX=process.env.KTX_BIN||"ktx",CACHE=process.env.A320_CACHE||path.join(os.tmpdir(),"a320-aircraft-cache");
const {MeshoptEncoder}=await import(pathToFileURL(require.resolve("meshoptimizer")).href);
const {Earcut}=await import(pathToFileURL(path.join(path.dirname(require.resolve("three")),"../src/extras/Earcut.js")).href);
const sharp=require("sharp");
await MeshoptEncoder.ready;
const SHEETS=4,SIZE=2048; // skin pictures
const sha256=bytes=>createHash("sha256").update(bytes).digest("hex");
const say=(...words)=>console.log(((performance.now()/1000)|0)+" s:",...words);

// ---- source files, straight from the audited archive
fs.mkdirSync(CACHE,{recursive:true});
const sourceSha256=sha256(fs.readFileSync(SOURCE)),unpacked=path.join(CACHE,"source-"+sourceSha256.slice(0,16));
if(!fs.existsSync(unpacked)){
  const temp=unpacked+".tmp";fs.rmSync(temp,{recursive:true,force:true});fs.mkdirSync(temp);
  execFileSync("tar",["-xzf",SOURCE,"-C",temp,"vendor/flightgear-a320/Models/Fuselage"],{stdio:["ignore","ignore","ignore"]});
  fs.renameSync(temp,unpacked);
}
const folder=path.join(unpacked,"vendor/flightgear-a320/Models/Fuselage/res");

// ---- triangles and their places on the sheets
const {triangles:all,placards}=loadModel(folder,Earcut);
const visible=makeRound(dropHidden(all));say(all.length,"triangles,",visible.length,"after dropping the hidden ones and rounding");
const objects=new Map();for(const t of visible){if(!objects.has(t.object))objects.set(t.object,{name:t.object,faces:[]});objects.get(t.object).faces.push(t.corners.map(c=>c.p));}
const dimensions=measure([...objects.values()]);checkDimensions(dimensions);
const windscreen=visible.filter(t=>t.object==="Windsheild");
const skin=inPieces(visible.filter(t=>t.object!=="Windsheild"));
const charts=makeCharts(skin,texelSize,SIZE,kindOfChart),used=pack(charts,SHEETS,SIZE,c=>c.object==="Fuselage");
if(!used)throw new Error("The skin does not fit on "+SHEETS+" sheets: choose larger texels in texelSize()");
say(charts.length,"charts, sheets used to",used.map(x=>Math.round(x*100)+"%").join(" "));

// ---- pictures
const skins=await loadSkins(folder,sharp),windows=findWindows(skins,all);say(windows.length,"cabin windows");
const paint=createPainter({skins,triangles:all,placards,windows});
const occlusion=BAKE?await bakeOcclusion({triangles:[...skin,...windscreen],charts,sheets:SHEETS,size:SIZE,cache:CACHE,log:say}):null;
function paintSheet(sheet){
  const {owner,b,c}=coverage(charts,sheet,SIZE,skin),out=new Float32Array(SIZE*SIZE*4),colour=[0,0,0];
  for(let k=0;k<SIZE*SIZE;k++){
    if(!owner[k])continue;
    const t=skin[owner[k]-1],chart=t.chart,[p,q,r]=t.corners.map(x=>toSheet(chart,x.uv));
    const d=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]),texel=t.texel;
    for(const [sx,sy] of [[-.25,-.25],[.25,-.25],[-.25,.25],[.25,.25]]){
      const db=Math.abs(d)<1e-6?0:(sx*(r[1]-p[1])-sy*(r[0]-p[0]))/d,dc=Math.abs(d)<1e-6?0:(sy*(q[0]-p[0])-sx*(q[1]-p[1]))/d;
      const x=b[k]+db,y=c[k]+dc,at=pointOn(t,[1-x-y,x,y]); // a little outside is right for paint: the plane goes on
      paint(t,at.p,at.n,at.uv,texel,colour);
      for(let i=0;i<3;i++)out[k*4+i]+=colour[i]/4;
    }
  }
  const half=SIZE/2,open=occlusion?.open[sheet],soft=open&&fillGaps(open,1,open,half);
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    // Occlusion is baked at half the size and is smooth, so it is stretched.
    const u=Math.min(half-1.001,Math.max(0,x/2-.25)),v=Math.min(half-1.001,Math.max(0,y/2-.25)),i=u|0,j=v|0,f=u-i,g=v-j,o=j*half+i;
    let value=soft?(soft[o]*(1-f)+soft[o+1]*f)*(1-g)+(soft[o+half]*(1-f)+soft[o+half+1]*f)*g:255;
    const object=soft&&skin[owner[y*SIZE+x]-1]?.object;
    if(object&&partOfObject(object)?.disc)value=DISC.open;else if(object&&insideEngine(object))value=withReflections(value);
    out[(y*SIZE+x)*4+3]=value;
  }
  const filled=fillGaps(out,4,owner,SIZE),bytes=Buffer.alloc(SIZE*SIZE*4);
  for(let i=0;i<bytes.length;i++)bytes[i]=Math.max(0,Math.min(255,Math.round(filled[i])));
  return {pixels:bytes,used:Uint8Array.from(owner,x=>x?1:0)};
}
// Settings of scripts/pictures.mjs: at least 50 dB for the paint, 47 dB for the occlusion in alpha.
const encode=createPictures({ktx:KTX,cache:CACHE,draft:DRAFT}),LOSS={rdo:2,errorPerByte:40};
const encodeSheet=async ({pixels,used})=>encode({used,png:await sharp(pixels,{raw:{width:SIZE,height:SIZE,channels:4}}).png({compressionLevel:3}).toBuffer(),alpha:true,...LOSS});
for(const t of skin)t.texel=texelSize(t)/1000;
const pictures=[];
for(let i=0;i<SHEETS;i++){const pixels=paintSheet(i);say("painted sheet",i);pictures.push(await encodeSheet(pixels));say("encoded sheet",i,(pictures[i].length/1048576).toFixed(2)+" MB");}

// ---- glass: the windscreen of the model, and one small pane for every cabin window whose blind is up
function cabinPanes(){
  const wall=all.filter(t=>t.object==="Fuselage"),bvh=buildBvh(Float32Array.from(wall.flatMap(t=>t.corners.flatMap(c=>c.p)))),hit={},out=[];
  const corner=(x,y,side)=>{
    if(!trace(bvh,x,y,side*5,0,0,-side,4,hit))throw new Error("No fuselage behind the window at "+x);
    const p=[x,y,side*(5-hit.t+.010)],l=Math.hypot(p[1]+.13,p[2]);return {p,n:[0,(p[1]+.13)/l,p[2]/l],uv:[0,0]};
  };
  for(const w of windows){
    if(!w.open)continue;
    const middle=corner(w.x,w.y,w.side),rim=[],r=WINDOW.round,a=WINDOW.width/2-r,b=WINDOW.height/2-r;
    for(let i=0;i<20;i++){const f=(i+.5)/20*2*Math.PI,c=Math.cos(f),s=Math.sin(f);rim.push(corner(w.x+Math.sign(c)*a+c*r*.97,w.y+Math.sign(s)*b+s*r*.97,w.side));}
    rim.forEach((p,i)=>{const q=rim[(i+1)%rim.length];out.push({object:"CabinWindows",colour:{material:"glass"},corners:w.side>0?[middle,p,q]:[middle,q,p]});});
  }
  return out;
}

// ---- geometry
const glb=createGlb({MeshoptEncoder,generator:"Airplane-cockpit scripts/build-aircraft.mjs"}),{gltf}=glb;
pictures.forEach((ktx2,i)=>gltf.materials.push({name:"skin-"+i,pbrMetallicRoughness:{baseColorTexture:{index:glb.texture(ktx2,"skin-"+i)}}}));
gltf.materials.push({name:"glass",pbrMetallicRoughness:{baseColorFactor:[.02,.024,.03,1],roughnessFactor:.05}});
const GLASS=SHEETS;let triangleCount=0,vertexCount=0;
function primitive(list,material,pivot,ranges){
  const position=[],normal=[],uv=[],surface=[],index=[],known=new Map();
  list.sort((a,b)=>a.object<b.object?-1:a.object>b.object?1:0);
  for(const t of list){
    const made=surfaceOf(t),shut=occlusion?.shut.get(t),range=ranges?.at(-1);
    if(ranges)if(range?.object===t.object)range.count++;else ranges.push({object:t.object,start:index.length/3,count:1});
    for(const [corner,c] of t.corners.entries()){
      // Outer skin of a door on a leg: number of the gear and the light when it is shut, see src/outside-material.mjs.
      const s=shut?[made[0],made[1],gearOfDoor(t.object),Math.min(254,Math.round(shut[corner]*255))]:made;
      const at=t.chart?toSheet(t.chart,c.uv):[0,0];
      const v=[...c.p.map((x,k)=>Math.round((x-pivot[k])/STEP)),...c.n.map(x=>Math.round(x*127)),...at.map(x=>Math.round(x/SIZE*65535)),...s],key=v.join();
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
  triangleCount+=list.length;vertexCount+=count;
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
  for(const t of list){const m=t.chart?t.chart.sheet:GLASS;if(!byMaterial.has(m))byMaterial.set(m,[]);byMaterial.get(m).push(t);}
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
const fixed=[],moving=new Map(),built=new Map();
for(const t of [...skin,...windscreen,...cabinPanes()]){
  const part=partOfObject(t.object);
  if(!part)fixed.push(t);else{if(!moving.has(part))moving.set(part,[]);moving.get(part).push(t);}
}
const ranges=addNode("Airframe",fixed,[16,0,0],true);
for(const [part,list] of [...moving].sort((a,b)=>a[0].id<b[0].id?-1:1)){
  const model=built.get(part.like);
  if(model)addTwin(part,list,model);
  else{const order=[...list];addNode(part.id,list,part.pivot,false);built.set(part.id,{id:part.id,pivot:part.pivot,list:order,mesh:gltf.meshes.length-1});}
}

const file=await glb.finish(),textureBytes=SHEETS*Array.from({length:Math.log2(SIZE)+1},(_,i)=>Math.max(1,(SIZE>>i)/4)**2*16).reduce((a,b)=>a+b);
const meta={
  sourceSha256,inputs:modelInputs(),sha256:sha256(file),bytes:file.length,parts:[...moving.keys()].map(p=>p.id).sort(),ranges,
  stats:{triangles:triangleCount,vertices:vertexCount,textureBytes,geometryBytes:vertexCount*20+triangleCount*12,...(DRAFT||!BAKE?{draft:true}:{})},
  ...(occlusion&&{shutDoors:occlusion.beside}),
  dimensions:Object.fromEntries(Object.entries(dimensions).map(([k,v])=>[k,+v.toFixed(3)]))
};
fs.mkdirSync(OUT,{recursive:true});
for(const [name,data] of [["aircraft.glb",file],["aircraft.json",JSON.stringify(meta)+"\n"]]){
  const target=path.join(OUT,name),temp=target+".tmp-"+process.pid;fs.writeFileSync(temp,data);fs.renameSync(temp,target);
}
say(JSON.stringify(meta.stats),(file.length/1048576).toFixed(2)+" MB",meta.sha256);
