// Records the thrust pushed up in four steps (20 s). node stairs.mjs URL out.f32 inside|outEngine [only]   only: regular expression of loop names to be heard alone
// Raw 32-bit float, stereo, 48 kHz: ffmpeg -f f32le -ar 48000 -ac 2 -i out.f32 out.wav
import {createRequire} from "node:module";import fs from "node:fs";
const {chromium}=createRequire(process.cwd()+"/")("playwright"),[,,u,out,where,only="",steady=""]=process.argv,b=await chromium.launch(),p=await b.newPage();
await p.goto(u+"public/assets/a320/LICENSE.txt");await p.evaluate(u=>{const x=document.createElement("base");x.href=u;document.head.append(x);},u);
const r=await p.evaluate(async([u,where,only,steady])=>{
  const [bench,{createAudio},{writeOutsidePose},{aircraftAt,createFollower},{advancePower,thrustShare},{LOOPS}]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/views-outside.mjs","src/depart-script-logic.mjs","src/engine-power-logic.mjs","src/audio-samples.mjs"].map(f=>import(u+f)));
  const s=aircraftAt("lineUp",{user:createFollower()}),ear=[],log=[],alone=only&&new RegExp(only);if(where!=="inside")writeOutsidePose(ear,where,16/9);
  // On the wheels, brakes on: only the thrust changes. Seconds and N1 of the four positions of the lever.
  const steps=steady?[[-1,+steady]]:[[5,40],[11,55],[16,67],[21,76]],mute=a=>{if(alone)for(const n of Object.keys(LOOPS))if(!alone.test(n))a.setLoop(n,false,{fade:.01});};
  const power=t=>{const n1=steps.findLast(([at])=>t>at)?.[1];if(n1)for(const i of [0,1])if(steady)Object.assign(s.engines[i],{n1,n2:70.2+(n1-20.1)*.5723});else advancePower(s,i,thrustShare(n1),.25);};
  power(0);
  const {channels,peak}=await bench.record({createAudio,baseUrl:u+"public/audio/",seconds:steady?15:30,begin:a=>{for(const [bus,v] of Object.entries({master:.8,cockpit:.9,ambient:alone?0:.6,atc:.9}))a.setVolume(bus,v);if(where!=="inside")a.setPlace("outside",ear.slice(0,6));a.sync(s);mute(a);},
    step:(t,a)=>{power(t);log.push([t,s.engines[0].n1]);a.sync(s);mute(a);}});
  const pcm=new Float32Array(channels[0].length*2);for(let i=0;i<channels[0].length;i++){pcm[2*i]=channels[0][i];pcm[2*i+1]=channels[1][i];}
  const bytes=new Uint8Array(pcm.buffer);let t="";for(let i=0;i<bytes.length;i+=32768)t+=String.fromCharCode(...bytes.subarray(i,i+32768));return {pcm:btoa(t),log,peak};
},[u,where,only,steady]);
fs.writeFileSync(out,Buffer.from(r.pcm,"base64"));console.log(out.split("/").pop(),"peak dBFS",(20*Math.log10(r.peak)).toFixed(1),"N1 at 5,10.5,15.5,20.5,25,29 s:",[5,10.5,15.5,20.5,25,29].map(t=>r.log.findLast(l=>l[0]<=t)?.[1].toFixed(0)).join(" "));await b.close();
