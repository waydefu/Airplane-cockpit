// node hold.mjs TAG url : 18 s of steady idle and take-off power, inside, at the nose and at the tail -> hold-TAG-state-place.pcm, s16le stereo 48 kHz
import {createRequire} from "node:module";const {chromium}=createRequire("/")("playwright");import fs from "node:fs";
const [tag,url]=process.argv.slice(2),b=await chromium.launch();
await Promise.all(["inside","outFront","outTail"].map(async place=>{const p=await b.newPage();p.on("pageerror",e=>console.log(String(e)));
await p.goto(url+"public/assets/a320/LICENSE.txt");await p.evaluate(u=>{const b=document.createElement("base");b.href=u;document.head.append(b);},url);
for(const [state,n1] of [["idle",20.1],["takeoff",84]]){const r=await p.evaluate(async({place,n1})=>{
 const from=f=>import(new URL(f,document.baseURI).href),[bench,{createAudio},sim,views]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/sim.mjs","src/views-outside.mjs"].map(from));
 const s=sim.initialState();s.externalConnected=false;for(const e of s.engines)Object.assign(e,{phase:"idle",n1,n2:70.2+(n1-20.1)*.5723,running:true});if(n1>30)Object.assign(s.motion,{phase:"roll",groundSpeed:40,airspeed:40});
 const ear=[];if(place!=="inside")views.writeOutsidePose(ear,place,2);
 const {channels}=await bench.record({createAudio,baseUrl:new URL("public/audio/",document.baseURI).href,seconds:23,begin:a=>{for(const [k,v] of Object.entries({master:.8,cockpit:.9,ambient:.6,atc:.9}))a.setVolume(k,v);if(ear.length)a.setPlace("outside",ear.slice(0,6));a.sync(s);}});
 const o=5*48000,n=channels[0].length-o,out=new Int16Array(n*2);for(let i=0;i<n;i++)for(const c of [0,1])out[2*i+c]=Math.max(-1,Math.min(1,channels[c][i+o]))*32767;
 const u=new Uint8Array(out.buffer);let str="";for(let i=0;i<u.length;i+=32768)str+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(str);},{place,n1});
 fs.writeFileSync(`hold-${tag}-${state}-${place}.pcm`,Buffer.from(r,"base64"));}}));await b.close();
