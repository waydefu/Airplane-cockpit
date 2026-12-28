// The sounds of the site itself, laid on the storyboard: its own recordings and synthesis, rendered in a page.
import {createRequire} from "node:module";import fs from "node:fs";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const plan=JSON.parse(fs.readFileSync("plan/sfx.json","utf8"));
const b=await chromium.launch(),p=await b.newPage();p.on("console",m=>console.log(m.text().slice(0,300)));p.on("pageerror",e=>console.log("ERR",e.message));
await p.route("**/film-empty",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><title>x</title>"}));await p.goto((process.env.REEL_URL||"http://127.0.0.1:8171/")+"film-empty");
const out=await p.evaluate(async plan=>{
  const at=n=>import("/src/"+n);const [{createPreparer},{CLICKS}]=await Promise.all([at("audio-prepare.mjs"),at("audio-samples.mjs")]);
  const SR=48000,render=async job=>{
    const ctx=new OfflineAudioContext(2,plan.end*SR,SR),prep=createPreparer({getContext:()=>ctx,Offline:OfflineAudioContext,isOver:()=>false,fetchFile:async f=>new Uint8Array(await(await fetch("/public/audio/a320/"+f)).arrayBuffer())});
    const have=new Map(),get=async n=>{if(!have.has(n))have.set(n,await prep.prepare(n));return have.get(n);};let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
    const hall=(s,k,low)=>{const c=ctx.createConvolver(),ir=ctx.createBuffer(2,s*SR,SR);for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);let y=0;for(let i=0;i<d.length;i++){y+=low*((rnd()*2-1)-y);d[i]=y*Math.exp(-k*i/SR);}}c.buffer=ir;return c;};
    const dry=ctx.createGain(),room=hall(1.2,7,.5),big=hall(3.2,1.8,.16);dry.connect(ctx.destination);const wet=(c,g)=>{const n=ctx.createGain();n.gain.value=g;c.connect(n).connect(ctx.destination);};wet(room,.8);wet(big,.9);
    const curve=(param,pts)=>{param.setValueAtTime(pts[0][1],0);for(const [t,v] of pts)param.linearRampToValueAtTime(v,Math.max(t,1e-4));};
    if(job==="clicks")for(const [kind,when,gain] of plan.clicks)for(const [name,g,r,d] of CLICKS[kind](rnd,1)){const s=await get(name),n=ctx.createBufferSource(),v=ctx.createGain();n.buffer=s.buffer;n.playbackRate.value=r;v.gain.value=g*gain;n.connect(v);v.connect(dry);v.connect(room);n.start(when+d);}
    else for(const [name,pts,o={}] of plan.loops){const s=await get(name),n=ctx.createBufferSource(),v=ctx.createGain();n.buffer=s.buffer;n.loop=true;n.loopStart=s.loopStart||0;n.loopEnd=s.loopEnd||s.buffer.duration;if(o.rates)curve(n.playbackRate,o.rates);curve(v.gain,pts);let e=n;if(o.low){const f=ctx.createBiquadFilter();f.type="lowpass";f.frequency.value=o.low;e=e.connect(f);}e.connect(v).connect(dry);if(o.wide){const w=ctx.createGain();w.gain.value=o.wide;v.connect(w).connect(big);}n.start(Math.max(0,pts[0][0]-.01),s.loopStart||0);}
    const r=await ctx.startRendering(),i16=new Int16Array(r.length*2);let peak=0;for(let c=0;c<2;c++){const d=r.getChannelData(c);for(let i=0;i<d.length;i++){peak=Math.max(peak,Math.abs(d[i]));i16[i*2+c]=Math.max(-1,Math.min(1,d[i]*.15))*32767;}}
    const u=new Uint8Array(i16.buffer);let t="";for(let i=0;i<u.length;i+=32766)t+=btoa(String.fromCharCode(...u.subarray(i,i+32766)));console.log(job,"peak",peak.toFixed(2));return t;};
  return [await render("clicks"),await render("loops")];
},plan);
fs.writeFileSync("plan/clicks.raw",Buffer.from(out[0],"base64"));fs.writeFileSync("plan/loops.raw",Buffer.from(out[1],"base64"));await b.close();
