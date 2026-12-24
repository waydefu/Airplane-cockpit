// Weighs every sound of the copy with the project's own code, and once more above 300 Hz (what a phone speaker roughly plays).
import {createRequire} from "node:module";import {createServer} from "node:http";import {readFileSync,writeFileSync} from "node:fs";
const {chromium}=createRequire(process.env.A320_WORK+"/")("playwright"),root=process.argv[2],out=process.argv[3];
const server=createServer((q,r)=>{try{const f=q.url.split("?")[0],b=f==="/"?"<!doctype html>":readFileSync(root+f);r.setHeader("content-type",f.endsWith("mjs")?"text/javascript":f==="/"?"text/html":"application/octet-stream");r.end(b);}catch{r.statusCode=404;r.end();}}).listen(0,"127.0.0.1");
await new Promise(d=>server.once("listening",d));
const browser=await chromium.launch({channel:"chromium",headless:true}),page=await browser.newPage();page.on("pageerror",e=>console.log("ERR",e.message));
await page.goto("http://127.0.0.1:"+server.address().port+"/");
const weights=await page.evaluate(async()=>{
  const [{createPreparer},{LOOPS},{weigh}]=await Promise.all(["prepare","samples"].map(n=>import("/src/audio-"+n+".mjs")).concat(import("/src/loudness-logic.mjs")));
  const ctx=new OfflineAudioContext(1,1,48000),p=createPreparer({getContext:()=>ctx,Offline:OfflineAudioContext,isOver:()=>false,fetchFile:async f=>new Uint8Array(await(await fetch("/public/audio/a320/"+f)).arrayBuffer())});
  const high=async b=>{const o=new OfflineAudioContext(b.numberOfChannels,b.length,b.sampleRate),s=o.createBufferSource();s.buffer=b;let n=s;for(const q of [-5.33,2.32]){const f=o.createBiquadFilter();f.type="highpass";f.frequency.value=300;f.Q.value=q;n.connect(f);n=f;}n.connect(o.destination);s.start();return o.startRendering();};
  const weights={};
  for(const name of new Set(["apu",...Object.values(LOOPS).map(l=>l.sample)])){const {buffer,weight,loopStart=0}=await p.prepare(name),h=await high(buffer),from=Math.round(loopStart*buffer.sampleRate);
    weights[name]={all:weight,phone:weigh(Array.from({length:h.numberOfChannels},(_,i)=>h.getChannelData(i).subarray(from)),h.sampleRate)};}
  return weights;
});
writeFileSync(out,JSON.stringify(weights));console.log(Object.keys(weights).length,"sounds weighed");await browser.close();server.close();
