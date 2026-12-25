// node grow.mjs url : growth from idle to full thrust and what the limiter takes, as browser-sound.mjs counts them, on held states
import {createRequire} from "node:module";const {chromium}=createRequire("/")("playwright");
const url=process.argv[2],b=await chromium.launch();
await Promise.all(["outFront","outEngine","outTail"].map(async where=>{const p=await b.newPage();p.on("pageerror",e=>console.log(e));
await p.goto(url+"public/assets/a320/LICENSE.txt");await p.evaluate(u=>{const b=document.createElement("base");b.href=u;document.head.append(b);},url);
const o=await p.evaluate(async where=>{
 const from=f=>import(new URL(f,document.baseURI).href),[bench,{createAudio},sim,loud,views]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/sim.mjs","src/loudness-logic.mjs","src/views-outside.mjs"].map(from));
 const baseUrl=new URL("public/audio/",document.baseURI).href,db=v=>20*Math.log10(v),ear=[];views.writeOutsidePose(ear,where,2);
 const run=async(n1,direct)=>{const s=sim.initialState();s.externalConnected=false;for(const e of s.engines)Object.assign(e,{phase:"idle",n1,n2:70.2+(n1-20.1)*.5723,running:true});if(n1>30)Object.assign(s.motion,{phase:"roll",groundSpeed:60,airspeed:60});
  return (await bench.record({createAudio,baseUrl,seconds:20,direct,begin:a=>{for(const [k,v] of Object.entries({master:.8,cockpit:.9,ambient:.6,atc:.9}))a.setVolume(k,v);a.setPlace("outside",ear.slice(0,6));a.sync(s);}})).channels;};
 const idle=await run(20.1),full=await run(84),plain=await run(84,true),{gain,loudest}=bench.difference(plain[0],full[0],{from:5*48000});
 const f=(hz,high,data)=>{const k=1-Math.exp(-2*Math.PI*hz/48000);let from=data;for(let n=0;n<4;n++){const to=new Float32Array(from.length);let y=0;for(let i=0;i<from.length;i++){y+=k*(from[i]-y);to[i]=high?from[i]-y:y;}from=to;}return from;};
 const rms=d=>{let s=0;for(let i=5*48000;i<d.length;i++)s+=d[i]*d[i];return Math.sqrt(s/(d.length-5*48000));},more=g=>db(rms(g(full[0]))/rms(g(idle[0])));
 const L=c=>loud.loudness([{weight:loud.weigh(c.map(x=>x.subarray(5*48000)),48000),gain:1}]);let pk=0;for(let i=5*48000;i<plain[0].length;i++)pk=Math.max(pk,Math.abs(plain[0][i]));
 return {idle:L(idle),full:L(full),lufs:L(full)-L(idle),bass:more(d=>f(120,false,d)),chest:more(d=>f(60,true,f(250,false,d))),phone:more(d=>f(300,true,d)),lim:db(gain),loudest:db(loudest),plainPeak:db(pk)};},where);
console.log(where.padEnd(10),Object.entries(o).map(([k,v])=>k+" "+v.toFixed(2)).join("  "));}));
await b.close();
