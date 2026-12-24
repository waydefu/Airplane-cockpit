import fs from "node:fs";
const R=process.env.A320_WORK+"/step4/";
globalThis.document={baseURI:"http://x/",addEventListener(){},removeEventListener(){}};
globalThis.fetch=async u=>{const p=String(u).startsWith("file:")?new URL(u):null;return new Response(p?fs.readFileSync(p):new Uint8Array(10));};
const index=JSON.parse(fs.readFileSync(R+"public/scenery/taiwan/index.json"));let jobs=0,made=0;
const bySize=new Map(index.packs.map(p=>[p.bytes,p]));
globalThis.Worker=class{constructor(){setTimeout(()=>this.onmessage?.({data:{}}),1);}terminate(){}
  postMessage({id,bytes,detail}){if(!bytes)return;jobs++;const p=bySize.get(bytes.length);
    const result=p.tiles.map(([key])=>{made++;return {key,bytes:140000,data:new Uint8Array(140000).fill(1)};});setTimeout(()=>this.onmessage({data:{id,result}}),1);}};
URL.createObjectURL=()=>"blob:x";URL.revokeObjectURL=()=>{};
const S=await import("./store-copy.mjs"),{chooseTiles}=await import(R+"src/land-tiles-logic.mjs"),{placeStand}=await import(R+"src/stand-logic.mjs"),{LAND_TIERS,LAYERS}=await import(R+"src/land-mesh-logic.mjs");
const wait=ms=>new Promise(r=>setTimeout(r,ms)),mb=async()=>{for(let i=0;i<3;i++){gc();await wait(20);}return Math.round(process.memoryUsage().arrayBuffers/1e6);};
const land=await S.openLand({format:S.FORMATS[0],base:"file://"+R+"public/scenery/taiwan/"});
const at=placeStand(land.index),gpu=new Set();let split=null,shown=[];
async function stay(eye){for(let i=0;i<400;i++){
  const r=chooseTiles(land.catalogue,{eye,ready:k=>gpu.has(k),held:gpu.keys(),hold:shown,factor:LAND_TIERS.medium.split,limit:LAYERS,split});split=r.split;for(const k of r.drop)gpu.delete(k);if(!r.missing.length)shown=r.draw;land.want(r.want,r.files);
  let any=false;for(const k of r.want)if(land.tile(k)){gpu.add(k);land.release(k);any=true;}
  if(!r.want.length)break;await wait(4);}}
const report=async what=>{const m=await mb(),s=land.status;console.log(what,"jobs",jobs,"tiles made",made,"| store says it holds",(s.memory/1e6).toFixed(1),"MB, process holds",m,"MB");};
await report("start");
await stay({x:at.x,y:at.y,height:at.height+5});await report("parked at Songshan");
await stay({x:at.x+3000,y:at.y,height:900});await report("900 m up");
for(let i=0;i<4;i++){await stay({x:at.x-15000*i,y:at.y-15000*i,height:1500});await stay({x:at.x,y:at.y,height:300});}await report("four flights out and back");
land.close();await report("after close()");process.exit();
