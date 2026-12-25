// dumps weights and raw samples of beds; argv: port outfile [bed...]
import {createRequire} from "node:module";import fs from "node:fs";const {chromium}=createRequire(process.cwd()+"/")("playwright");
const [,,port,out]=process.argv,b=await chromium.launch(),p=await b.newPage(),u=`http://127.0.0.1:${port}/`;await p.goto(u+"public/assets/a320/LICENSE.txt");
const r=await p.evaluate(async u=>{const {createPreparer}=await import(u+"src/audio-prepare.mjs"),S=await import(u+"src/audio-samples.mjs"),ctx=new OfflineAudioContext(1,1,48000);
 const pr=createPreparer({getContext:()=>ctx,Offline:OfflineAudioContext,isOver:()=>false,fetchFile:async f=>new Uint8Array(await(await fetch(u+"public/audio/a320/"+f)).arrayBuffer())}),o={};
 for(const n of new Set(["apu",...Object.values(S.LOOPS).map(l=>l.sample)])){const s=await pr.prepare(n),d=s.buffer.getChannelData(0);let pk=0,e=0;for(const v of d){pk=Math.max(pk,Math.abs(v));e+=v*v;}o[n]={weight:s.weight,peak:pk,rms:Math.sqrt(e/d.length)};if(n==="buzz"||n==="roar")o[n].data=[...d].map(v=>+v.toFixed(5));}
 return o;},u);fs.writeFileSync(out,JSON.stringify(r));await b.close();for(const n of ["roar","buzz","body","deep"])if(r[n])console.log(n,"rms",r[n].rms.toFixed(3),"peak",r[n].peak.toFixed(2),"crest dB",(20*Math.log10(r[n].peak/r[n].rms)).toFixed(1));
