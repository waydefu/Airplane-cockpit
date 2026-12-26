// node audio.mjs TAG url : clips idle -> take-off, outside (nose, beside, tail) and inside; start clip
import {createRequire} from "node:module";const {chromium}=createRequire("/")("playwright");import fs from "node:fs";
const [tag,url]=process.argv.slice(2),b=await chromium.launch(),p=await b.newPage();p.on("console",m=>console.log(m.text()));
await p.goto(url+"public/assets/a320/LICENSE.txt");await p.evaluate(u=>{const b=document.createElement("base");b.href=u;document.head.append(b);},url);
for(const clip of process.argv.slice(4)){const r=await p.evaluate(async clip=>{
 const from=f=>import(new URL(f,document.baseURI).href),[bench,{createAudio},sim,views]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/sim.mjs","src/views-outside.mjs"].map(from));
 const ear=id=>{const e=[];views.writeOutsidePose(e,id,2);return e.slice(0,6);},vol={master:.8,cockpit:.9,ambient:.6,atc:.9},s=sim.initialState();s.externalConnected=false;
 const N1=t=>clip==="start"?Math.max(0,Math.min(20.1,(t-3)*1)):t<9?20.1:t<11?20.1+(t-9)*2:t<16?24.1+(t-11)*12:84,set=t=>{const n1=N1(t);for(const [i,e] of s.engines.entries()){
   if(clip==="start"){if(i)continue;const n2=Math.min(70.2,1+t*3);Object.assign(e,{n1:n2>=70.2?20.1:n2*.286,n2,phase:n2<28.5?"motoring":n2<70.2?"lit":"idle",starterTurning:n2<50,startValve:n2<50,running:n2>=70.2});}
   else Object.assign(e,{phase:"idle",n1,n2:70.2+(n1-20.1)*.5723,running:true});}
  if(clip!=="start"){const v=Math.max(0,Math.min(40,(t-13)*2.4));Object.assign(s.motion,{phase:v?"roll":s.motion.phase,groundSpeed:v,airspeed:v});}};
 const seconds=28;set(0);const start={outside:"outFront",start:"outEngine"}[clip];
 const {channels,peak}=await bench.record({createAudio,baseUrl:new URL("public/audio/",document.baseURI).href,seconds,random:(()=>{let x=7;return ()=>{x=Math.imul(x,1664525)+1013904223|0;return (x>>>8)/16777216;};})(),begin:a=>{for(const k in vol)a.setVolume(k,vol[k]);if(start)a.setPlace("outside",ear(start));a.sync(s);},
  step:(t,a)=>{set(t);if(clip==="outside"&&t===6)a.setEar(ear("outEngine"),true);if(clip==="outside"&&t===20)a.setEar(ear("outTail"),true);a.sync(s);}});
 const n=channels[0].length,out=new Int16Array(n*2);for(let i=0;i<n;i++)for(const c of [0,1])out[2*i+c]=Math.max(-1,Math.min(1,channels[c][i]))*32767;
 const u=new Uint8Array(out.buffer);let str="";for(let i=0;i<u.length;i+=32768)str+=String.fromCharCode(...u.subarray(i,i+32768));return {pcm:btoa(str),peak};},clip);
 fs.writeFileSync(`${tag}-${clip}.pcm`,Buffer.from(r.pcm,"base64"));console.log(tag,clip,"peak dBFS",(20*Math.log10(r.peak)).toFixed(2));}
await b.close();
