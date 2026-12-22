#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Build the runtime cockpit (cockpit.opt.glb + cockpit.opt.json) from the
// unmodified GPL-2.0 source model cockpit.glb. Nothing in the source is edited.
//
//   A320_TOOLS=/dir/with/node_modules KTX_BIN=/path/to/ktx \
//     node scripts/optimize-assets.mjs [--draft] [--out DIR]
//
// Tool versions used for the committed output (another version may give other
// bytes; scripts/verify-assets.sh pins the hashes of the committed output):
//   Node 22.23.5, meshoptimizer 1.3.0 (MIT), three 0.186.1 (MIT), sharp 0.35.6 (Apache-2.0),
//   KTX-Software 4.4.0 "ktx" (Apache-2.0),
//   https://github.com/KhronosGroup/KTX-Software/releases/tag/v4.4.0
// --draft encodes textures quickly at low quality. Encoded textures are cached
// in A320_CACHE (default: a directory under the system temp directory).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {fileURLToPath,pathToFileURL} from "node:url";
import {CONTROLS,controlOfPart} from "../src/controls.mjs";

const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ASSETS=path.join(ROOT,"public/assets/a320");
const args=process.argv.slice(2),DRAFT=args.includes("--draft");
const OUT=args.includes("--out")?path.resolve(args[args.indexOf("--out")+1]):ASSETS;
if(!process.env.A320_TOOLS)throw new Error("Set A320_TOOLS to a directory containing node_modules");
const require=createRequire(path.join(path.resolve(process.env.A320_TOOLS),"index.js"));
const KTX=process.env.KTX_BIN||"ktx";
const CACHE=process.env.A320_CACHE||path.join(os.tmpdir(),"a320-ktx-cache");
const {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier}=await import(pathToFileURL(require.resolve("meshoptimizer")).href);
const {Earcut}=await import(pathToFileURL(path.join(path.dirname(require.resolve("three")),"../src/extras/Earcut.js")).href);
const sharp=require("sharp");
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,MeshoptSimplifier.ready]);
const run=promisify(execFile);
const SOURCE_BLOB="b9f584c21f00fba72e31aeb08a2a521fd44c14a7";

// ---------------------------------------------------------------- policy

// Position error bounds in metres. Every static triangle belongs to one zone, a
// zone is one draw call and is frustum culled on its own. Meshes are simplified
// as a whole and split into zones afterwards, so no cracks open between zones.
// "rear" is the breaker wall behind the seats, which no preset view looks at.
const SIMPLIFY={
  "fd_main.png":{front:0.0002,overhead:0.0003,overheadAft:0.0006,rear:0.002},
  "fd_other.png":{left:0.0006,right:0.0006,aftLeft:0.001,aftRight:0.001},
  "fd_buttons.png":{front:0.0002,overhead:0.0003,overheadAft:0.0004},
  "fd_leather.png":{all:0.0008},
  "fabric2.png":{all:0.0008}
};
const ZONE={
  "fd_main.png":(x,y)=>x>1?"rear":y<0.6?"front":x>0.25?"overheadAft":"overhead",
  "fd_other.png":(x,y,z)=>(x>0.3?"aft":"")+(z>0?x>0.3?"Left":"left":x>0.3?"Right":"right"),
  "fd_buttons.png":(x,y)=>y<0.6?"front":x>0.25?"overheadAft":"overhead"
};
// How much turning a normal or sliding a UV counts, in metres of position error
// per unit. Zones seen from close by keep their shading more strictly.
const UV_WEIGHT=1,normalWeight=limit=>limit<=0.0003?0.3:0.1;
// UASTC keeps lettering and dark leather clean. Measured on the base level:
// fd_other 49 dB PSNR against 37 dB with ETC1S, for 11 MB more GPU memory.
// "rdo" trades quality for download size only. With several
// threads its result is not reproducible, hence --uastc-rdo-m.
const TEXTURE_RDO={"fd_main.png":1,"fd_other.png":1,"fd_leather.png":2,"carpet2.png":2};
// These images are used by a few small stickers, lamps and foils only (14 by 14
// texels in one case). The used regions are packed into one small texture.
const ATLAS="small-parts.png",ATLAS_SIZE=[1024,512],GUTTER=12;
const ATLASED=new Set(["Pedestal_low.png","Radio.jpg","ECAM.png","checklist.png","dcdu.png","glare_sw.png"]);
const DISPLAYS=new Set(["pfd1.screen","pfd2.screen","ND.screen","ND_R.screen","uecam.screen","lecam.screen","mcdu1.screen","mcdu2.screen"]);
// FCU window lettering and dashes, master warning/caution, and glass.
const FCU_WINDOW=/^(fcu_labels|(alt|fpa|hdg|hdg2|lvlch|mach|spd|trk|trk2|vs)\.ind(\.\d+)?|(lat|spd|vs)\.dash|(lat|spd|ver)\.fmgc)$/;
const MASTER=/^master_(warning|caution)(_on)?$/;
// Lamps and marks belong to their control, see controlOfPart(). "alt-sel-mode", the 100/1000 ft ring, is kept
// apart from the static model as well although nothing turns it yet.
const controlOf=name=>controlOfPart(name)||(name.endsWith("-mode")?controlOfPart(name.slice(0,-5)):null);
// Upstream shows these only with options/enable-hud or options/eng=IAE, and
// shows an overlapping part otherwise. The converted source draws both on top
// of each other. This aircraft is a no-HUD, LEAP-1A (CFM) A320neo.
// The two duplicates share every vertex with the part that is kept.
const VARIANT_OFF=/^(hud_|fcu_labels_hud\.plug|autoland_light(_on)?\.plug)/;
const DUPLICATES=new Set(["clock_display_illuminated","uecam.screen2"]);

// ---------------------------------------------------------------- input

const sha256=b=>createHash("sha256").update(b).digest("hex");
const gitBlob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const sourceBytes=fs.readFileSync(path.join(ASSETS,"cockpit.glb"));
if(gitBlob(sourceBytes)!==SOURCE_BLOB)throw new Error("cockpit.glb is not the audited source model");
const manifest=JSON.parse(fs.readFileSync(path.join(ASSETS,"cockpit-manifest.json"),"utf8"));
const jsonLength=sourceBytes.readUInt32LE(12);
const src=JSON.parse(sourceBytes.subarray(20,20+jsonLength));
const bin=sourceBytes.subarray(20+jsonLength+8);
function readAccessor(i){
  const a=src.accessors[i],v=src.bufferViews[a.bufferView],n=a.count*{SCALAR:1,VEC2:2,VEC3:3}[a.type];
  const T={5126:Float32Array,5125:Uint32Array}[a.componentType];
  const start=bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0);
  return new T(bin.buffer.slice(start,start+n*4));
}
function readFromTar(file,wanted){
  const tar=zlib.gunzipSync(fs.readFileSync(file));
  for(let p=0;p+512<=tar.length;){
    const str=(o,n)=>tar.subarray(p+o,p+o+n).toString("utf8").replace(/\0.*$/s,"");
    const name=(str(345,155)?str(345,155)+"/":"")+str(0,100),size=parseInt(str(124,12).trim()||"0",8);
    if(name.replace(/^\.\//,"").endsWith(wanted))return tar.subarray(p+512,p+512+size);
    p+=512+Math.ceil(size/512)*512;
  }
  throw new Error(wanted+" not found in "+file);
}
// Animation definitions from the corresponding upstream source archive.
const xml=readFromTar(path.join(ASSETS,"flightgear-source.tar.gz"),"Models/FlightDeck/a320.flightdeck.xml").toString("utf8").replace(/<!--[\s\S]*?-->/g,"");
const animations=[...xml.matchAll(/<animation>([\s\S]*?)<\/animation>/g)].map(([,body])=>{
  const get=tag=>body.match(new RegExp("<"+tag+">([^<]*)</"+tag+">"))?.[1].trim();
  const objects=[...body.matchAll(/<object-name>([^<]*)<\/object-name>/g)].map(m=>m[1].trim());
  const axisBody=body.match(/<axis>([\s\S]*?)<\/axis>/)?.[1]||"";
  const axisObject=axisBody.match(/<object-name>([^<]*)</)?.[1].trim();
  const num=k=>{const m=axisBody.match(new RegExp("<"+k+">([^<]*)<"));return m?Number(m[1]):undefined;};
  return {type:get("type"),property:get("property"),factor:Number(get("factor")??1),offsetDeg:Number(get("offset-deg")??0),
    objects:objects.filter(o=>o!==axisObject),axisObject,
    axis:num("x1-m")!==undefined?["x","y","z"].map(k=>num(k+"2-m")-num(k+"1-m")):num("x")!==undefined||num("y")!==undefined||num("z")!==undefined?["x","y","z"].map(k=>num(k)??0):null,
    condition:body.match(/<condition>([\s\S]*?)<\/condition>/)?.[1].replace(/\s+/g,"")};
});
const conditional=new Set(),iaeOnly=new Set(),hudOnly=new Set();
for(const a of animations){
  if(a.type!=="select"||!a.condition)continue;
  for(const name of a.objects){
    if(a.condition.includes("options/eng<")&&a.condition.startsWith("<equals>"))iaeOnly.add(name);
    else if(a.condition==="<property>options/enable-hud</property>")hudOnly.add(name);
    // Lights that upstream switches with a system state or bus voltage.
    else if(/controls\/indicators|annun-test|electrical\/bus|elt\/light|atc\/failed/.test(a.condition))conditional.add(name);
  }
}
const dropped=[];
function classify(name){
  if(iaeOnly.has(name)||hudOnly.has(name)||VARIANT_OFF.test(name)||DUPLICATES.has(name))return "drop";
  if(controlOf(name)||DISPLAYS.has(name)||FCU_WINDOW.test(name)||MASTER.test(name))return "dynamic";
  return conditional.has(name)?"annunciator":"static";
}

// ---------------------------------------------------------------- textures

const images=await Promise.all(src.images.map(async image=>{
  const v=src.bufferViews[image.bufferView],bytes=bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);
  const {data,info}=await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let minAlpha=255,maxAlpha=0;
  for(let i=3;i<data.length;i+=4){const a=data[i];if(a<minAlpha)minAlpha=a;if(a>maxAlpha)maxAlpha=a;}
  return {name:image.name,data,width:info.width,height:info.height,minAlpha,maxAlpha,opaqueUse:false};
}));
{ // Upstream prints "R TK PUMPS" above both groups of fuel pumps. The left group gets the L of "L XFR", same picture and size.
  const {data,width}=images.find(i=>i.name==="fd_glare.png"),size=[10,12],from=[909,2759],to=[652,2743],at=([x,y],i,j)=>((y+j)*width+x+i)*4;
  const ink=([x,y])=>{let n=0;for(let j=0;j<size[1];j++)for(let i=0;i<size[0];i++)n+=data[at([x,y],i,j)+3];return n;};
  if(data[at(to,1,5)+3]<200||data[at(from,1,5)+3]<200||ink(from)>=ink(to))throw new Error("fd_glare.png: the fuel pump label is not where it was");
  for(let j=0;j<size[1];j++)for(let i=0;i<size[0];i++)data.copy(data,at(to,i,j),at(from,i,j),at(from,i,j)+4);
}
const CUTOFF=64;
const textureOf=primitive=>{const t=src.materials[primitive.material].pbrMetallicRoughness.baseColorTexture;return t?images[src.textures[t.index].source]:null;};
const regions=new Map();
let whiteTexel=null; // centre of a white patch: untextured parts share the atlas and its draw call
for(const node of src.nodes){
  if(classify(node.extras.sourceName)==="drop")continue;
  for(const primitive of src.meshes[node.mesh].primitives){
    const image=textureOf(primitive);
    if(!image||!ATLASED.has(image.name))continue;
    if(image.minAlpha<CUTOFF)throw new Error(image.name+": the atlas is opaque");
    const uv=readAccessor(primitive.attributes.TEXCOORD_0);
    if(!regions.has(image.name))regions.set(image.name,{image,x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity});
    const r=regions.get(image.name);
    for(let i=0;i<uv.length;i+=2){const x=uv[i]*image.width,y=uv[i+1]*image.height;r.x0=Math.min(r.x0,Math.floor(x));r.x1=Math.max(r.x1,Math.ceil(x));r.y0=Math.min(r.y0,Math.floor(y));r.y1=Math.max(r.y1,Math.ceil(y));}
  }
}
{
  const [W,H]=ATLAS_SIZE,data=Buffer.alloc(W*H*4,255);let x=0,y=0,shelf=0;
  for(const r of [...regions.values()].sort((a,b)=>(b.y1-b.y0)-(a.y1-a.y0)||(a.image.name<b.image.name?-1:1))){
    const w=Math.ceil((r.x1-r.x0)/4)*4+GUTTER*2,h=Math.ceil((r.y1-r.y0)/4)*4+GUTTER*2,{image}=r;
    if(x+w>W){x=0;y+=shelf;shelf=0;}
    if(x+w>W||y+h>H)throw new Error("Small-part atlas is full");
    const clamp=(v,n)=>Math.min(n-1,Math.max(0,v));
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const from=(clamp(r.y0-GUTTER+j,image.height)*image.width+clamp(r.x0-GUTTER+i,image.width))*4;
      for(let k=0;k<3;k++)data[((y+j)*W+x+i)*4+k]=image.data[from+k];
    }
    const left=x+GUTTER-r.x0,top=y+GUTTER-r.y0;
    r.map=(u,v)=>[(u*image.width+left)/W,(v*image.height+top)/H];
    x+=w;shelf=Math.max(shelf,h);
  }
  if(x+GUTTER*2>W||y+GUTTER*2>H)throw new Error("Small-part atlas is full");
  whiteTexel=[(x+GUTTER)/W,(y+GUTTER)/H]; // unused texels are already white
  images.push({name:ATLAS,data,width:W,height:H,minAlpha:255,maxAlpha:255});
}
// Which texels can a triangle sample? "opaque", "clear" (fully discarded) or "mixed".
function alphaUse(image,uv,t,margin=3){
  if(image.minAlpha>=CUTOFF)return "opaque";
  if(image.maxAlpha<CUTOFF)return "clear";
  const {width:w,height:h,data}=image,p=t.map(i=>[uv[i*2]*w-.5,uv[i*2+1]*h-.5]);
  const x0=Math.floor(Math.min(...p.map(q=>q[0]))-margin),x1=Math.ceil(Math.max(...p.map(q=>q[0]))+margin);
  const y0=Math.floor(Math.min(...p.map(q=>q[1]))-margin),y1=Math.ceil(Math.max(...p.map(q=>q[1]))+margin);
  const area=(p[1][0]-p[0][0])*(p[2][1]-p[0][1])-(p[2][0]-p[0][0])*(p[1][1]-p[0][1]),s=area<0?-1:1;
  const edges=[0,1,2].map(i=>{const a=p[i],b=p[(i+1)%3],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [-(b[1]-a[1])/l*s,(b[0]-a[0])/l*s,a];});
  let clear=false,solid=false;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    if(edges.some(([nx,ny,a])=>nx*(x-a[0])+ny*(y-a[1])<-margin))continue;
    if(data[((((y%h)+h)%h)*w+(((x%w)+w)%w))*4+3]<CUTOFF)clear=true;else solid=true;
    if(clear&&solid)return "mixed";
  }
  return solid?"opaque":"clear";
}

// ---------------------------------------------------------------- gather

const buckets=new Map(),dynamic=[],materials=new Map();
const hex=c=>c.map(v=>Math.round(v*1000)/1000).join(",");
function material(def){
  const key=JSON.stringify(def);
  if(!materials.has(key))materials.set(key,{...def,key});
  return materials.get(key);
}
function newSoup(){return {position:[],normal:[],uv:[],color:[],index:[]};}
function append(soup,g,tris,{flip=false,color=null}={}){
  const map=new Map();
  for(const t of tris)for(const i of flip?[t[0],t[2],t[1]]:t){
    let j=map.get(i);
    if(j===undefined){
      j=soup.position.length/3;map.set(i,j);
      for(let k=0;k<3;k++){soup.position.push(g.position[i*3+k]);soup.normal.push(g.normal[i*3+k]*(flip?-1:1));}
      soup.uv.push(g.uv[i*2],g.uv[i*2+1]);
      if(color)soup.color.push(...color);
    }
    soup.index.push(j);
  }
}
// The upstream converter split every polygon into a fan around its first corner.
// For concave polygons that fills the notches: panel sheets then cover cut-outs
// and the buttons in them (APU MASTER and START, for example). Fans are
// recognised by their shared first corner, and concave ones that are flat to 5 mm are
// triangulated again by ear clipping. No vertex is moved or added.
const repair={polygons:0,trianglesBefore:0,trianglesAfter:0,skipped:0};
function repairConcaveFans(g,index){
  const n=g.position.length/3,keys=new Map(),id=new Uint32Array(n),twins=[];
  for(let i=0;i<n;i++){
    const k=[...g.position.subarray(i*3,i*3+3)].map(v=>Math.round(v*1e6)).join()+"|"+[...g.uv.subarray(i*2,i*2+2)].map(v=>Math.round(v*1e5)).join();
    if(!keys.has(k)){keys.set(k,twins.length);twins.push([]);}
    id[i]=keys.get(k);twins[id[i]].push(i);
  }
  const at=v=>g.position.subarray(v*3,v*3+3),sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const out=[],added={position:[],normal:[],uv:[]};
  for(let i=0;i<index.length;){
    const ring=[index[i],index[i+1],index[i+2]];let end=i+3;
    while(end<index.length&&id[index[end]]===id[ring[0]]&&id[index[end+1]]===id[ring.at(-1)]){ring.push(index[end+2]);end+=3;}
    const original=index.subarray(i,end);i=end;
    const faces=[];for(let k=1;k<ring.length-1;k++)faces.push(cross(sub(at(ring[k]),at(ring[0])),sub(at(ring[k+1]),at(ring[0]))));
    const sum=faces.reduce((a,f)=>[a[0]+f[0],a[1]+f[1],a[2]+f[2]],[0,0,0]),area=Math.hypot(...sum),normal=sum.map(v=>v/(area||1));
    const concave=ring.length>3&&area>1e-12&&faces.some(f=>dot(f,normal)<-1e-9);
    if(!concave){out.push(...original);continue;}
    const flat=ring.every(v=>Math.abs(dot(sub(at(v),at(ring[0])),normal))<0.005);
    const u=Math.abs(normal[0])<.8?cross(normal,[1,0,0]):cross(normal,[0,1,0]),ul=Math.hypot(...u),ux=u.map(v=>v/ul),uy=cross(normal,ux);
    const corners=ring.filter((v,k)=>id[v]!==id[ring[(k+1)%ring.length]]);
    const plane=corners.flatMap(v=>[dot(at(v),ux)*1000,dot(at(v),uy)*1000]);
    const tris=flat?Earcut.triangulate(plane,null,2):[];
    let covered=0;for(let k=0;k<tris.length;k+=3)covered+=Math.abs(dot(cross(sub(at(corners[tris[k+1]]),at(corners[tris[k]])),sub(at(corners[tris[k+2]]),at(corners[tris[k]]))),normal));
    if(!tris.length||Math.abs(covered-area)>area*.01){repair.skipped++;if(process.env.A320_DEBUG)console.log("skipped",ring.length,flat,tris.length/3,(area*5e5).toFixed(2)+"mm2",(covered*5e5).toFixed(2),at(ring[0]).join());out.push(...original);continue;}
    // A corner may exist several times with different normals: take the one that faces along the polygon.
    // Inverted fan triangles left corners that only face backwards: those get the polygon normal.
    const pick=v=>{
      const facing=t=>dot(g.normal.subarray(t*3,t*3+3),normal),best=twins[id[v]].reduce((a,t)=>facing(t)>facing(a)?t:a,v);
      if(facing(best)>.7)return best;
      const t=added.position.length/3+n;
      added.position.push(...at(v));added.normal.push(...normal);added.uv.push(g.uv[v*2],g.uv[v*2+1]);
      return t;
    };
    for(let k=0;k<tris.length;k+=3){
      const q=[tris[k],tris[k+1],tris[k+2]].map(c=>corners[c]),t=q.map(pick);
      const f=cross(sub(at(q[1]),at(q[0])),sub(at(q[2]),at(q[0])));
      out.push(...(dot(f,normal)<0?[t[0],t[2],t[1]]:t));
    }
    repair.polygons++;repair.trianglesBefore+=original.length/3;repair.trianglesAfter+=tris.length/3;
  }
  for(const k of ["position","normal","uv"]){const a=new Float32Array(g[k].length+added[k].length);a.set(g[k]);a.set(added[k],g[k].length);g[k]=a;}
  return new Uint32Array(out);
}
// The foot of the centre window post stands 4 mm off the overhead lining. That slot is too narrow for the sun map, so its
// back wall lit up as a bright slit. Its triangles take a black spot of the same picture instead, and a normal that points
// straight down, where the sun never is.
const SLOT={part:"pedestal_low_glare.001",low:[-.51,.803,-.08],high:[-.45,.82,.08],black:[2868/4096,480/4096],triangles:12};
function darkenSlot(g,index){
  const extra=[];let n=g.position.length/3,found=0;
  for(let i=0;i<index.length;i+=3){
    const p=[0,1,2].map(k=>g.position.subarray(index[i+k]*3,index[i+k]*3+3));
    if(!p.every(v=>v.every((x,k)=>x>SLOT.low[k]&&x<SLOT.high[k])))continue;
    const [a,b]=[1,2].map(k=>p[k].map((x,c)=>x-p[0][c])),f=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],l=Math.hypot(...f);
    if(f[0]<l*.5||Math.abs(f[1])>l*.2)continue;
    for(let k=0;k<3;k++){extra.push(index[i+k]);index[i+k]=n++;}
    found++;
  }
  if(found!==SLOT.triangles)throw new Error("slot at the centre post: "+found+" triangles");
  const more=(a,size,value)=>{const out=new Float32Array(a.length+extra.length*size);out.set(a);extra.forEach((v,i)=>out.set(value||a.subarray(v*size,v*size+size),a.length+i*size));return out;};
  g.position=more(g.position,3);g.normal=more(g.normal,3,[0,-1,0]);g.uv=more(g.uv,2,SLOT.black);
}
let sourceTriangles=0,clearTriangles=0;
for(const node of src.nodes){
  const name=node.extras.sourceName,role=classify(name);
  if(node.matrix||node.translation||node.rotation||node.scale)throw new Error(name+": source transform is not identity");
  for(const primitive of src.meshes[node.mesh].primitives){
    const m=src.materials[primitive.material],pbr=m.pbrMetallicRoughness;
    const g={position:readAccessor(primitive.attributes.POSITION),normal:readAccessor(primitive.attributes.NORMAL),uv:readAccessor(primitive.attributes.TEXCOORD_0)};
    const fans=readAccessor(primitive.indices),index=role==="drop"?fans:repairConcaveFans(g,fans);
    sourceTriangles+=fans.length/3;
    if(role==="drop"){dropped.push(name);continue;}
    if(name===SLOT.part)darkenSlot(g,index);
    let image=textureOf(primitive);const color=pbr.baseColorFactor;
    if(image&&regions.has(image.name)){
      const {map}=regions.get(image.name);
      for(let i=0;i<g.uv.length;i+=2)g.uv.set(map(g.uv[i],g.uv[i+1]),i);
      image=images.find(i=>i.name===ATLAS);
    }
    const black=color[0]+color[1]+color[2]===0,blend=m.alphaMode==="BLEND";
    const sets={opaque:[],mixed:[]};
    for(let i=0;i<index.length;i+=3){
      const t=[index[i],index[i+1],index[i+2]];
      // Displays get a canvas texture at runtime: keep their geometry whatever the source alpha.
      const use=DISPLAYS.has(name)?"opaque":!image||blend?"opaque":alphaUse(image,g.uv,t);
      if(use==="clear"){clearTriangles++;continue;}
      sets[use].push(t);
    }
    // A black factor hides the texture, so opaque black needs no texture at all.
    for(const [use,tris] of Object.entries(sets)){
      if(!tris.length)continue;
      const texture=image&&(use==="mixed"||blend||!black)&&!DISPLAYS.has(name)?image.name:null;
      const isGlass=blend||/glass|visor/i.test(m.name);
      // The two sun visors are the only glossy opaque parts: not worth their own draw calls.
      const base={roughness:isGlass&&!blend?.77:pbr.roughnessFactor,metallic:pbr.metallicFactor,texture,mode:blend?"BLEND":use==="mixed"?"MASK":"OPAQUE"};
      if(role==="dynamic"||blend){
        dynamic.push({name,control:controlOf(name),glass:isGlass,g,tris,material:material({...base,color,vertexColor:false,doubleSided:m.doubleSided})});
        continue;
      }
      // Stickers and plain painted parts keep their colour factor per vertex and merge into one mesh.
      const vertexColor=!texture||texture===ATLAS;
      const mat=material({...base,...(vertexColor?{texture:ATLAS}:{}),color:vertexColor?[1,1,1,1]:color,vertexColor,doubleSided:false});
      const plain=texture?null:{...g,uv:g.uv.map((_,i)=>whiteTexel[i%2])};
      const key=role+"|"+mat.key;
      if(!buckets.has(key))buckets.set(key,{role,material:mat,soup:newSoup(),exact:newSoup()});
      const bucket=buckets.get(key),c=vertexColor?color.slice(0,3):null;
      // Two-sided source surfaces get real back faces, so they share the culled
      // material. Coincident faces would confuse the simplifier: keep them exact.
      append(m.doubleSided?bucket.exact:bucket.soup,plain||g,tris,{color:c});
      if(m.doubleSided)append(bucket.exact,plain||g,tris,{color:c,flip:true});
    }
  }
}

// ---------------------------------------------------------------- geometry

function pack(soup){
  const n=soup.position.length/3,hasColor=soup.color.length>0;
  return {position:new Float32Array(soup.position),normal:new Float32Array(soup.normal),uv:new Float32Array(soup.uv),
    color:hasColor?new Float32Array(soup.color):null,index:new Uint32Array(soup.index),count:n};
}
function weld(g){
  const keys=new Map(),remap=new Uint32Array(g.count),kept=[];
  const q=(v,s)=>Math.round(v*s);
  for(let i=0;i<g.count;i++){
    const key=[q(g.position[i*3],1e6),q(g.position[i*3+1],1e6),q(g.position[i*3+2],1e6),q(g.normal[i*3],250),q(g.normal[i*3+1],250),q(g.normal[i*3+2],250),
      q(g.uv[i*2],65536),q(g.uv[i*2+1],65536),g.color?hex([...g.color.subarray(i*3,i*3+3)]):""].join();
    let j=keys.get(key);if(j===undefined){j=kept.length;keys.set(key,j);kept.push(i);}
    remap[i]=j;
  }
  const seen=new Set(),index=[];
  for(let i=0;i<g.index.length;i+=3){
    const a=remap[g.index[i]],b=remap[g.index[i+1]],c=remap[g.index[i+2]];
    if(a===b||b===c||a===c)continue;
    const r=a<b&&a<c?[a,b,c]:b<c?[b,c,a]:[c,a,b],k=r.join();
    if(seen.has(k))continue;seen.add(k);index.push(a,b,c);
  }
  return select(g,kept,new Uint32Array(index));
}
function select(g,kept,index){
  const take=(a,s)=>{if(!a)return null;const o=new Float32Array(kept.length*s);kept.forEach((v,i)=>{for(let k=0;k<s;k++)o[i*s+k]=a[v*s+k];});return o;};
  return {position:take(g.position,3),normal:take(g.normal,3),uv:take(g.uv,2),color:take(g.color,3),index,count:kept.length};
}
function join(a,b){
  const cat=(x,y)=>{if(!x||!y)return x&&a.count?x:y;const o=new Float32Array(x.length+y.length);o.set(x);o.set(y,x.length);return o;};
  const index=new Uint32Array(a.index.length+b.index.length);index.set(a.index);b.index.forEach((v,i)=>{index[a.index.length+i]=v+a.count;});
  return {position:cat(a.position,b.position),normal:cat(a.normal,b.normal),uv:cat(a.uv,b.uv),color:cat(a.color,b.color),index,count:a.count+b.count};
}
function compact(g){
  const remap=new Int32Array(g.count).fill(-1),kept=[],index=new Uint32Array(g.index.length);
  g.index.forEach((v,i)=>{if(remap[v]<0){remap[v]=kept.length;kept.push(v);}index[i]=remap[v];});
  return select(g,kept,index);
}
const centroid=(g,i)=>[0,1,2].map(k=>(g.position[g.index[i]*3+k]+g.position[g.index[i+1]*3+k]+g.position[g.index[i+2]*3+k])/3);
// Separate pieces no deeper than their own error bound, such as the 217 blanking plugs of the
// breaker wall (16.5 mm wide, 1 mm deep), could vanish completely: they get a tighter bound.
const SHALLOW_LIMIT=0.0005;
function shallowTriangles(g,first,bound){
  const parent=Uint32Array.from({length:g.count},(_,i)=>first[i]),box=new Map(),index=g.index;
  const root=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i;};
  for(let i=0;i<index.length;i+=3){const r=root(index[i]);parent[root(index[i+1])]=r;parent[root(index[i+2])]=root(r);}
  for(const v of index){
    const r=root(v),p=g.position.subarray(v*3,v*3+3);
    if(!box.has(r))box.set(r,[...p,...p]);
    const b=box.get(r);for(let k=0;k<3;k++){b[k]=Math.min(b[k],p[k]);b[k+3]=Math.max(b[k+3],p[k]);}
  }
  return i=>{const b=box.get(root(index[i]));return Math.min(b[3]-b[0],b[4]-b[1],b[5]-b[2])<=bound;};
}
function simplify(g,errors,zone){
  let worst=0;const limits=new Set(Object.values(errors));
  if(Math.max(...limits)>0.001)limits.add(SHALLOW_LIMIT);
  for(const limit of [...limits].sort((a,b)=>a-b)){
    const attributes=new Float32Array(g.count*5),lock=new Uint8Array(g.count);
    for(let i=0;i<g.count;i++){attributes.set(g.normal.subarray(i*3,i*3+3),i*5);attributes.set(g.uv.subarray(i*2,i*2+2),i*5+3);}
    // Hard-edge normals may collapse; texture seams may only collapse along the seam.
    const first=MeshoptSimplifier.generatePositionRemap(g.position,3),seam=new Uint8Array(g.count),PROTECT=2,LOCK=1;
    for(let i=0;i<g.count;i++){const q=first[i];if(Math.abs(g.uv[i*2]-g.uv[q*2])>1e-5||Math.abs(g.uv[i*2+1]-g.uv[q*2+1])>1e-5)seam[q]=1;}
    for(let i=0;i<g.count;i++)if(seam[first[i]])lock[i]=PROTECT;
    // Zones with a tighter bound are finished: hold every vertex position they use.
    const held=new Uint8Array(g.count),shallow=limit>0.001?shallowTriangles(g,first,limit):()=>false;
    for(let i=0;i<g.index.length;i+=3)if(errors[zone(...centroid(g,i))]<limit||shallow(i))for(let k=0;k<3;k++)held[first[g.index[i+k]]]=1;
    for(let i=0;i<g.count;i++)if(held[first[i]])lock[i]=LOCK;
    const [index,error]=MeshoptSimplifier.simplifyWithAttributes(g.index,g.position,3,attributes,5,
      [normalWeight(limit),normalWeight(limit),normalWeight(limit),UV_WEIGHT,UV_WEIGHT],lock,0,limit,["ErrorAbsolute","Permissive"]);
    g=compact({...g,index});worst=Math.max(worst,error);
  }
  return {g,error:worst};
}
function split(g,zone){
  const zones=new Map();
  for(let i=0;i<g.index.length;i+=3){
    const z=zone(...centroid(g,i));
    if(!zones.has(z))zones.set(z,[]);zones.get(z).push(g.index[i],g.index[i+1],g.index[i+2]);
  }
  return [...zones].sort((a,b)=>a[0]<b[0]?-1:1).map(([name,index])=>({name,g:compact({...g,index:new Uint32Array(index)})}));
}
function optimize(g){
  const [remap,unique]=MeshoptEncoder.reorderMesh(g.index,true,true);
  const order=new Uint32Array(unique);
  for(let i=0;i<remap.length;i++)if(remap[i]!==0xffffffff)order[remap[i]]=i;
  return select(g,[...order],g.index);
}

// ---------------------------------------------------------------- output

const gltf={asset:{version:"2.0",generator:"Airplane-cockpit optimize-assets.mjs",copyright:"FlightGear A320-family contributors, GPL-2.0; modified, see NOTICE.txt"},
  extensionsUsed:["KHR_mesh_quantization","KHR_texture_basisu","EXT_meshopt_compression"],
  extensionsRequired:["KHR_mesh_quantization","KHR_texture_basisu","EXT_meshopt_compression"],
  scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],textures:[],images:[],
  samplers:[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}],accessors:[],bufferViews:[],buffers:[]};
const chunksOut=[];let offset=0,rawOffset=0;
function put(bytes){
  const start=offset;chunksOut.push(Buffer.from(bytes));offset+=bytes.length;
  const pad=(4-offset%4)%4;if(pad){chunksOut.push(Buffer.alloc(pad));offset+=pad;}
  return start;
}
function meshoptView(data,count,stride,mode,filter,target){
  const encoded=MeshoptEncoder.encodeGltfBuffer(data,count,stride,mode);
  const byteOffset=put(encoded),byteLength=count*stride;
  gltf.bufferViews.push({buffer:1,byteOffset:rawOffset,byteLength,...(mode==="ATTRIBUTES"?{byteStride:stride}:{}),target,
    extensions:{EXT_meshopt_compression:{buffer:0,byteOffset,byteLength:encoded.length,byteStride:stride,count,mode,...(filter?{filter}:{})}}});
  rawOffset+=Math.ceil(byteLength/4)*4;
  const decoded=new Uint8Array(byteLength);
  MeshoptDecoder.decodeGltfBuffer(decoded,count,stride,encoded,mode,filter);
  return {view:gltf.bufferViews.length-1,decoded};
}
const accessor=a=>gltf.accessors.push(a)-1;
let gpuVertexBytes=0;
function writePrimitive(g,mat){
  const attributes={},n=g.count;
  let stride=12;
  // Shared-exponent float32: about 0.03 mm steps at 1 m, no node transform needed.
  let {view,decoded}=meshoptView(MeshoptEncoder.encodeFilterExp(g.position,n,12,16,"SharedVector"),n,12,"ATTRIBUTES","EXPONENTIAL",34962);
  const p=new Float32Array(decoded.buffer),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<p.length;i++){min[i%3]=Math.min(min[i%3],p[i]);max[i%3]=Math.max(max[i%3],p[i]);}
  attributes.POSITION=accessor({bufferView:view,componentType:5126,count:n,type:"VEC3",min,max});
  const n4=new Float32Array(n*4);for(let i=0;i<n;i++){const v=g.normal.subarray(i*3,i*3+3),l=Math.hypot(...v)||1;n4[i*4]=v[0]/l;n4[i*4+1]=v[1]/l;n4[i*4+2]=v[2]/l;}
  ({view}=meshoptView(MeshoptEncoder.encodeFilterOct(n4,n,4,8),n,4,"ATTRIBUTES","OCTAHEDRAL",34962));
  attributes.NORMAL=accessor({bufferView:view,componentType:5120,normalized:true,count:n,type:"VEC3"});stride+=4;
  if(mat.texture||mat.display){
    let inside=true;for(const v of g.uv)if(v<0||v>1)inside=false;
    if(inside){
      const u=new Uint16Array(n*2);for(let i=0;i<u.length;i++)u[i]=Math.round(g.uv[i]*65535);
      ({view}=meshoptView(new Uint8Array(u.buffer),n,4,"ATTRIBUTES",undefined,34962));
      attributes.TEXCOORD_0=accessor({bufferView:view,componentType:5123,normalized:true,count:n,type:"VEC2"});stride+=4;
    }else{
      ({view}=meshoptView(new Uint8Array(g.uv.buffer),n,8,"ATTRIBUTES",undefined,34962));
      attributes.TEXCOORD_0=accessor({bufferView:view,componentType:5126,count:n,type:"VEC2"});stride+=8;
    }
  }
  if(g.color){
    const c=new Uint8Array(n*4).fill(255);for(let i=0;i<n;i++)for(let k=0;k<3;k++)c[i*4+k]=Math.round(g.color[i*3+k]*255);
    ({view}=meshoptView(c,n,4,"ATTRIBUTES",undefined,34962));
    attributes.COLOR_0=accessor({bufferView:view,componentType:5121,normalized:true,count:n,type:"VEC4"});stride+=4;
  }
  const small=n<=65535,index=small?new Uint16Array(g.index):g.index,size=small?2:4;
  ({view}=meshoptView(new Uint8Array(index.buffer,index.byteOffset,index.byteLength),index.length,size,"TRIANGLES",undefined,34963));
  gpuVertexBytes+=n*stride+index.byteLength;
  return {primitive:{attributes,indices:accessor({bufferView:view,componentType:small?5123:5125,count:index.length,type:"SCALAR"}),material:writeMaterial(mat)},min,max};
}
const usedImages=new Map();
function writeTexture(name){
  if(!usedImages.has(name)){
    usedImages.set(name,gltf.textures.length);
    gltf.textures.push({sampler:0,extensions:{KHR_texture_basisu:{source:gltf.images.length}}});
    gltf.images.push({name,mimeType:"image/ktx2"});
  }
  return usedImages.get(name);
}
const writtenMaterials=new Map();
function writeMaterial(m){
  if(writtenMaterials.has(m.key))return writtenMaterials.get(m.key);
  const label=(m.texture?m.texture.replace(/\.\w+$/,""):m.display?"display":"flat:"+hex(m.color))+":"+m.mode.toLowerCase();
  const i=gltf.materials.push({name:label,pbrMetallicRoughness:{baseColorFactor:m.color,metallicFactor:m.metallic,roughnessFactor:m.roughness,
    ...(m.texture?{baseColorTexture:{index:writeTexture(m.texture)}}:{})},doubleSided:m.doubleSided,
    ...(m.mode==="MASK"?{alphaMode:"MASK",alphaCutoff:.25}:m.mode==="BLEND"?{alphaMode:"BLEND"}:{})})-1;
  writtenMaterials.set(m.key,i);return i;
}
function writeNode(name,extras,primitives){
  gltf.meshes.push({name,primitives});
  gltf.scenes[0].nodes.push(gltf.nodes.push({name,mesh:gltf.meshes.length-1,extras})-1);
}

const report=[],statics=[];let triangles=0,serial=0;
const order={OPAQUE:0,MASK:1,BLEND:2};
const sorted=[...buckets.values()].sort((a,b)=>(a.role<b.role?1:a.role>b.role?-1:0)||order[a.material.mode]-order[b.material.mode]||(a.material.key<b.material.key?-1:1));
for(const b of sorted){
  const texture=b.material.texture,zoned=b.role==="static"&&b.material.mode==="OPAQUE";
  const errors=zoned&&SIMPLIFY[texture],zone=zoned&&ZONE[texture]||(()=>"all");
  const welded=weld(pack(b.soup)),exact=weld(pack(b.exact));
  const {g:reduced,error}=errors&&welded.count?simplify(welded,errors,zone):{g:welded,error:0};
  const g=join(reduced,exact);
  const before={};for(const s of [welded,exact])for(let i=0;i<s.index.length;i+=3){const z=zone(...centroid(s,i));before[z]=(before[z]||0)+1;}
  for(const {name:chunk,g:piece} of split(g,zone)){
    const {primitive,min,max}=writePrimitive(optimize(piece),b.material);
    const name="static:"+serial++,group=b.role==="annunciator"?"annunciators":"shell",count=piece.index.length/3;
    writeNode(name,{static:true,group,zone:chunk},[primitive]);
    statics.push({name,group,zone:chunk,material:gltf.materials[primitive.material].name,triangles:count,min,max});
    triangles+=count;
    report.push([name,group,chunk,gltf.materials[primitive.material].name,before[chunk],count,piece.count,(error*1000).toFixed(2)+" mm"]);
  }
}
const parts=[],byName=new Map();
for(const d of dynamic){if(!byName.has(d.name))byName.set(d.name,[]);byName.get(d.name).push(d);}
let dynamicTriangles=0;
for(const [name,list] of byName){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  const primitives=list.map(d=>{
    if(DISPLAYS.has(name))d.material=material({...d.material,key:undefined,display:true});
    const soup=newSoup();append(soup,d.g,d.tris);
    const w=writePrimitive(optimize(weld(pack(soup))),d.material);
    for(let k=0;k<3;k++){min[k]=Math.min(min[k],w.min[k]);max[k]=Math.max(max[k],w.max[k]);}
    dynamicTriangles+=d.tris.length;return w.primitive;
  });
  const control=list[0].control;
  writeNode(name,{sourceName:name,...(control?{control}:{}),...(list[0].glass?{glass:true}:{})},primitives);
  parts.push({name,min,max,...(control?{control}:{}),...(list[0].glass?{glass:true}:{})});
}
triangles+=dynamicTriangles;

// Motion of every control, from the upstream animation definitions.
// FlightGear model axes (x aft, y right, z up) map to world (x, z, -y).
const round=v=>v.map(x=>Math.round(x*1e6)/1e6);
// "direction" is the manifest's, which ignores two upstream rules: SimGear (animation.cxx,
// LineCollector::addLine) follows the line's vertex order in the .ac file and then lets the axis
// point towards the smaller x, reversing the line when both ends have the same x. The sign of
// factorDeg and offsetDeg accounts for it: turning by offsetDeg+factorDeg*value about "direction"
// with the right-hand rule gives the upstream movement.
const ac=readFromTar(path.join(ASSETS,"flightgear-source.tar.gz"),"Models/FlightDeck/res/fd_complete.ac").toString("latin1");
function upstreamSign(axisObject,direction){
  const from=ac.indexOf('name "'+axisObject+'"\n');
  const m=from<0?null:ac.slice(from,from+2000).match(/\nnumvert 2\n(.+)\n(.+)\nnumsurf 1\nSURF .+\n(?:mat .+\n)?refs 2\n(\d)[^\n]*\n(\d)/);
  if(!m)throw new Error("Axis "+axisObject+" is not a single line");
  const ends=[m[1],m[2]].map(l=>l.trim().split(/\s+/).map(Number)),a=ends[m[3]],b=ends[m[4]];
  const axis=a[0]>b[0]?b.map((v,i)=>v-a[i]):a.map((v,i)=>v-b[i]);
  return Math.sign(axis[0]*direction[0]+axis[1]*direction[1]+axis[2]*direction[2]);
}
const axes={};
for(const {id} of CONTROLS){
  const part=manifest.parts.find(p=>p.name===id);
  if(!part)throw new Error("Control "+id+" is not in the model");
  const centre=part.min.map((v,i)=>(v+part.max[i])/2);
  const turn=animations.find(a=>(a.type==="rotate"||a.type==="knob")&&a.objects.includes(id)&&(a.axisObject||a.axis));
  const push=animations.find(a=>a.type==="translate"&&a.objects.includes(id)&&a.axis);
  let press;
  // Inline axes are written in FlightGear's frame: y to the right and z up.
  const worldDirection=([x,y,z])=>{const l=Math.hypot(x,y,z);return round([x/l,z/l,-y/l]);};
  if(push)press=worldDirection(push.axis);
  if(turn&&!turn.axisObject){
    // Knobs with an inline axis (wipers) turn about their own middle.
    axes[id]={kind:"rotate",pivot:round(centre),direction:worldDirection(turn.axis),factorDeg:turn.factor,offsetDeg:turn.offsetDeg||0};
  }else if(turn){
    const axis=manifest.axes[turn.axisObject];
    if(!axis)throw new Error("Missing axis "+turn.axisObject);
    const sign=upstreamSign(turn.axisObject,axis.direction);
    axes[id]={kind:"rotate",pivot:round(axis.pivot),direction:round(axis.direction),factorDeg:sign*turn.factor,offsetDeg:sign*turn.offsetDeg||0,...(press?{pressDirection:press}:{})};
  }else if(press)axes[id]={kind:"push",pivot:round(centre),direction:press,travel:0.00075};
  else throw new Error("No animation for "+id);
}

// ---------------------------------------------------------------- texture encoding

fs.mkdirSync(CACHE,{recursive:true});
async function encodeTexture(image){
  const opaque=image.minAlpha===255||![...materials.values()].some(m=>m.texture===image.name&&m.mode!=="OPAQUE"&&writtenMaterials.has(m.key));
  const {width,height}=image;
  let picture=sharp(image.data,{raw:{width,height,channels:4}});
  if(opaque)picture=picture.removeAlpha();
  const png=await picture.png({compressionLevel:1}).toBuffer(),rdo=TEXTURE_RDO[image.name];
  const cli=["create","--format",opaque?"R8G8B8_SRGB":"R8G8B8A8_SRGB","--assign-tf","srgb","--assign-primaries","bt709","--generate-mipmap","--testrun",
    "--encode","uastc","--uastc-quality",DRAFT?"0":"2",...(rdo&&!DRAFT?["--uastc-rdo","--uastc-rdo-m","--uastc-rdo-l",String(rdo)]:[]),"--zstd",DRAFT?"3":"19"];
  const id=sha256(JSON.stringify([sha256(png),cli])).slice(0,24),cached=path.join(CACHE,id+".ktx2");
  if(!fs.existsSync(cached)){
    const input=path.join(CACHE,id+".png"),temp=path.join(CACHE,id+".tmp.ktx2");
    fs.writeFileSync(input,png);
    await run(KTX,[...cli,input,temp],{env:{...process.env,LD_LIBRARY_PATH:[path.join(path.dirname(KTX),"../lib"),process.env.LD_LIBRARY_PATH||""].join(":")}});
    fs.rmSync(input);fs.renameSync(temp,cached);
  }
  // GPU size after transcoding to ASTC 4x4 (or BC7), 16 bytes a block, including mipmaps.
  let gpu=0;
  for(let w=width,h=height;;w=Math.max(1,w>>1),h=Math.max(1,h>>1)){gpu+=Math.ceil(w/4)*Math.ceil(h/4)*16;if(w===1&&h===1)break;}
  return {bytes:fs.readFileSync(cached),gpu,opaque,size:[width,height]};
}
let textureBytes=0;const textureReport=[];
for(const image of gltf.images){
  const t=await encodeTexture(images.find(i=>i.name===image.name));
  gltf.bufferViews.push({buffer:0,byteOffset:put(t.bytes),byteLength:t.bytes.length});
  image.bufferView=gltf.bufferViews.length-1;textureBytes+=t.gpu;
  textureReport.push([image.name,t.size.join("x"),t.opaque?"RGB":"RGBA",(t.bytes.length/1e6).toFixed(2)+" MB file",(t.gpu/1e6).toFixed(2)+" MB GPU"]);
}
gltf.buffers=[{byteLength:offset},{byteLength:rawOffset,extensions:{EXT_meshopt_compression:{fallback:true}}}];
const json=Buffer.from(JSON.stringify(gltf)),jsonPad=(4-json.length%4)%4,body=Buffer.concat(chunksOut);
const header=Buffer.alloc(20);
header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(20+json.length+jsonPad+8+body.length,8);
header.writeUInt32LE(json.length+jsonPad,12);header.writeUInt32LE(0x4e4f534a,16);
const binHeader=Buffer.alloc(8);binHeader.writeUInt32LE(body.length,0);binHeader.writeUInt32LE(0x004e4942,4);
const glb=Buffer.concat([header,json,Buffer.alloc(jsonPad,32),binHeader,body]);
const meta={sourceSha256:sha256(sourceBytes),sha256:sha256(glb),bytes:glb.length,axes,parts,statics,
  stats:{triangles,meshes:gltf.meshes.length,materials:gltf.materials.length,textures:gltf.textures.length,textureBytes,geometryBytes:gpuVertexBytes,sourceTriangles,sourceMeshes:src.nodes.length}};
fs.mkdirSync(OUT,{recursive:true});
for(const [name,data] of [["cockpit.opt.glb",glb],["cockpit.opt.json",JSON.stringify(meta)+"\n"]]){
  const target=path.join(OUT,name),temp=target+".tmp-"+process.pid;
  fs.writeFileSync(temp,data);fs.renameSync(temp,target);
}
console.table(report);console.table(textureReport);
console.log("Dropped variants/duplicates:",[...new Set(dropped)].join(" "));
console.log("Concave polygons triangulated again:",JSON.stringify(repair));
console.log("Discarded fully transparent triangles:",clearTriangles);
console.log(JSON.stringify(meta.stats),"glb MB",(glb.length/1e6).toFixed(2),"sha256",meta.sha256);
