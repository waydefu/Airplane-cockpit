// records a take-off: argv port outprefix seconds place...  ; prints level each second, peaks direct/limited; writes f32 stereo
import {createRequire} from "node:module";import fs from "node:fs";const {chromium}=createRequire(process.cwd()+"/")("playwright");
const [,,port,out,secs,mode,...where]=process.argv,b=await chromium.launch();
await Promise.all(where.map(async w=>{const p=await b.newPage(),u=`http://127.0.0.1:${port}/`;await p.goto(u+"public/assets/a320/LICENSE.txt");await p.evaluate(u=>{const x=document.createElement("base");x.href=u;document.head.append(x);},u);
const r=await p.evaluate(async([u,w,secs,mode])=>{const I=f=>import(u+f),[bench,{createAudio},{writeOutsidePose},{aircraftAt,createFollower,pass},loud]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/views-outside.mjs","src/depart-script-logic.mjs","src/loudness-logic.mjs"].map(I));
 const run=async direct=>{const user=createFollower(),s=aircraftAt("lineUp",{user}),ear=[],log=[];if(w!=="inside")writeOutsidePose(ear,w,16/9);pass(s,({motion})=>motion.phase==="roll",{user});const e0=s.engines[0].n1;
 const off=mode==="demo"?6:5;
 const {channels,peak}=await bench.record({createAudio,baseUrl:u+"public/audio/",seconds:+secs,direct,begin:a=>{for(const [bus,v] of Object.entries({master:.8,cockpit:.9,ambient:.6,atc:.9}))a.setVolume(bus,v);if(w!=="inside")a.setPlace("outside",ear.slice(0,6));a.sync(s);},
  step:(t,a)=>{if(t>off)pass(s,()=>false,{user,most:.25});log.push([t,s.engines[0].n1,s.motion.airspeed,s.motion.height,s.motion.pitch]);a.sync(s);}});return {channels,peak,log,e0};};
 const L=await run(false),D=await run(true),lufs=(ch,a,b)=>loud.loudness([{weight:loud.weigh(ch.map(c=>c.subarray(a*48000|0,b*48000|0)),48000),gain:1}]);
 const rows=[];const pk=(c,a,b)=>{let m=0;for(const x of c)for(let i=a*48000|0;i<(b*48000|0)&&i<x.length;i++)m=Math.max(m,Math.abs(x[i]));return 20*Math.log10(m);};
 const rms=(c,a,b)=>{let e=0,n=0;for(const x of c)for(let i=a*48000|0;i<(b*48000|0);i++){e+=x[i]*x[i];n++;}return 10*Math.log10(e/n);};
 for(let t=3;t<+secs-1;t+=1){const g=L.log.findLast(l=>l[0]<=t+.5);rows.push([t,g[1].toFixed(0),(g[2]/.5144).toFixed(0),g[3].toFixed(0),lufs(L.channels,t,t+1).toFixed(1),rms(L.channels,t,t+1).toFixed(1),(rms(L.channels,t+.01,t+1)-rms(D.channels,t,t+.99)).toFixed(2),pk(D.channels,t,t+1).toFixed(1),pk(L.channels,t,t+1).toFixed(1)]);}
 const pcm=new Float32Array(L.channels[0].length*2);for(let i=0;i<L.channels[0].length;i++){pcm[2*i]=L.channels[0][i];pcm[2*i+1]=L.channels[1][i];}
 const bytes=new Uint8Array(pcm.buffer);let s="";for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return {rows,pcm:btoa(s),log:L.log};},[u,w,secs,mode]);
fs.writeFileSync(`${out}-${w}.f32`,Buffer.from(r.pcm,"base64"));console.log(w+"\n t N1 kt m LUFS rms limiter-dB peak-direct peak\n"+r.rows.filter((x,i)=>i%3===0||(x[0]>4&&x[0]<16)).map(x=>x.join(" ")).join("\n"));}));await b.close();
