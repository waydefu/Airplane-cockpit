// Renders every loop sample exactly as the site prepares it and saves it as float32.
import {writeFileSync} from "node:fs";
import {createRequire} from "node:module";
const {chromium}=createRequire(process.env.A320_WORK+"/step7/")("playwright");
const url="http://127.0.0.1:8126/",out=process.env.A320_WORK+"/sfx-space/ours/";
const b=await chromium.launch({headless:true}),p=await b.newPage();
await p.goto(url+"public/assets/a320/LICENSE.txt");
const names=await p.evaluate(async url=>{
  const {createPreparer}=await import(url+"src/audio-prepare.mjs"),{LOOPS,SAMPLES}=await import(url+"src/audio-samples.mjs");
  const ctx=new OfflineAudioContext(2,48000,48000);
  const prep=createPreparer({getContext:()=>ctx,Offline:OfflineAudioContext,isOver:()=>false,fetchFile:async f=>new Uint8Array(await(await fetch(url+"public/audio/a320/"+f)).arrayBuffer())});
  globalThis.store={};const names=[...new Set([...Object.values(LOOPS).map(l=>l.sample),...Object.keys(SAMPLES),"slide"])];
  for(const n of names)store[n]=await prep.prepare(n);return names;
},url);
const meta={};
for(const n of names){
  const r=await p.evaluate(n=>{const s=store[n],ch=[];for(let c=0;c<s.buffer.numberOfChannels;c++){const u=new Uint8Array(s.buffer.getChannelData(c).slice().buffer);let t="";for(let i=0;i<u.length;i+=32768)t+=String.fromCharCode(...u.subarray(i,i+32768));ch.push(btoa(t));}
    return {rate:s.buffer.sampleRate,loopStart:s.loopStart,loopEnd:s.loopEnd,ch};},n);
  r.ch.forEach((c,i)=>writeFileSync(out+"buf-"+n+"-"+i+".f32",Buffer.from(c,"base64")));
  meta[n]={rate:r.rate,loopStart:r.loopStart,loopEnd:r.loopEnd,channels:r.ch.length};
}
writeFileSync(out+"buf.json",JSON.stringify(meta));await b.close();console.log(Object.keys(meta).length);
