// node film/ears10.mjs PART PARTS: what the website itself sounds like at the place of the camera, one recording per shot, from 2 s before it (the loops fade in) to .4 s after
import {createRequire} from "node:module";import fs from "node:fs";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const url=process.env.REEL_URL,[part,parts]=process.argv.slice(2).map(Number),all=JSON.parse(fs.readFileSync("plan/ears.json"));fs.mkdirSync("plan/ears",{recursive:true});
const b=await chromium.launch(),p=await b.newPage();p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>console.log(m.text().slice(0,200)));
await p.goto(url+"public/assets/a320/LICENSE.txt");await p.evaluate(u=>{const b=document.createElement("base");b.href=u;document.head.append(b);},url);
for(const [i,o] of all.entries()){if(i%parts!==part)continue;
 const r=await p.evaluate(async o=>{const from=f=>import(new URL(f,document.baseURI).href),[bench,{createAudio},sim]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/sim.mjs"].map(from));
  const s=sim.initialState();s.externalConnected=false;const put=t=>{const [n1,gs,h]=o.states[Math.min(o.states.length-1,Math.round(t*10))];for(const e of s.engines)Object.assign(e,{phase:"idle",n1,n2:70.2+(n1-20.1)*.5723,running:true});Object.assign(s.motion,{phase:gs>.5?"roll":s.motion.phase,groundSpeed:gs,airspeed:gs,height:h});};
  put(0);const {channels,peak,failures}=await bench.record({createAudio,baseUrl:new URL("public/audio/",document.baseURI).href,seconds:(o.states.length-1)/10,every:.1,direct:true,random:(()=>{let x=7+o.t0*100|0;return ()=>{x=Math.imul(x,1664525)+1013904223|0;return (x>>>8)/16777216;};})(),
   begin:a=>{for(const [k,v] of Object.entries({master:.8,cockpit:.9,ambient:.6,atc:.9}))a.setVolume(k,v);if(o.ear)a.setPlace("outside",o.ear);a.sync(s);},step:(t,a)=>{put(t);a.sync(s);}});
  const n=channels[0].length,out=new Float32Array(n*2);for(let i=0;i<n;i++)for(const c of [0,1])out[2*i+c]=channels[c][i];const u=new Uint8Array(out.buffer);let str="";for(let i=0;i<u.length;i+=32766)str+=btoa(String.fromCharCode(...u.subarray(i,i+32766)));return {str,peak,failures};},o);
 fs.writeFileSync(`plan/ears/${i}.f32`,Buffer.from(r.str,"base64"));console.log(i,o.shot,"peak dB",(20*Math.log10(r.peak)).toFixed(1),r.failures.join());}
await b.close();
