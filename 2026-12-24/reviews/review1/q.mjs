import fs from "node:fs";import zlib from "node:zlib";
const R=process.env.A320_WORK+"/step4/";
const i=JSON.parse(fs.readFileSync(R+"public/scenery/taiwan/index.json"));let n=0;for(const p of i.packs)n+=p.tiles.length;
console.log("packs",i.packs.length,"tiles",n,"bytes",i.packs.reduce((s,p)=>s+p.bytes,0));
const {flashingLamps}=await import(R+"src/ambient-logic.mjs");const {VEHICLES}=await import(R+"src/traffic-logic.mjs");
const d=zlib.gunzipSync(fs.readFileSync(R+"public/assets/rcss/airport.bin.gz")),b=d.buffer.slice(d.byteOffset,d.byteOffset+d.length),size=new DataView(b).getUint32(4,true),json=JSON.parse(Buffer.from(b,8,size));
const T={Float32Array,Int8Array,Uint16Array,Uint32Array,Uint8Array},view=n=>{const q=json.buffers[n];return new T[q.type](b,8+size+q.offset,q.length);};
const l=flashingLamps(view("lights.position"),view("lights.info"));const k={};for(const x of l)k[x.kind]=(k[x.kind]||0)+1;console.log("flashing",l.length,k);
const p=view("movers.position"),ix=view("movers.index");for(const m of json.meshes.movers.parts){const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let j=m.start;j<m.start+m.count;j++)for(let c=0;c<3;c++){const v=p[ix[j]*3+c];lo[c]=Math.min(lo[c],v);hi[c]=Math.max(hi[c],v);}console.log(m.name,lo.map(x=>x.toFixed(2)),hi.map(x=>x.toFixed(2)));}
const t=performance.now();const {joinLamps}=await import(R+"src/pavement-place-logic.mjs");const j=joinLamps({position:[],color:[],info:[]});console.log("joinLamps ms",performance.now()-t,"lamps",j.position.length/3);
const {createTraffic}=await import(R+"src/traffic-logic.mjs");
